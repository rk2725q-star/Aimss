import http.server
import socketserver
import urllib.request
import urllib.error
import json
import os
import posixpath
import sys
from urllib.parse import unquote, urlparse


def _load_dotenv(env_path='.env'):
    """Load simple KEY=VALUE pairs from local .env without printing secrets."""
    if not os.path.isfile(env_path):
        return
    try:
        with open(env_path, 'r', encoding='utf-8') as f:
            for raw in f:
                line = raw.strip()
                if not line or line.startswith('#') or '=' not in line:
                    continue
                k, v = line.split('=', 1)
                k = k.strip()
                v = v.strip().strip('"').strip("'")
                if k and k not in os.environ:
                    os.environ[k] = v
    except Exception:
        pass


_load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), '.env'))

PORT = int(os.environ.get('PORT', '5000'))
ROOT_DIR = os.path.realpath(os.getcwd())
MAX_POST_BYTES = 1024 * 1024  # 1 MB limit on /api/*
ALLOWED_LOCAL_ORIGINS = {
    f'http://localhost:{PORT}',
    f'http://127.0.0.1:{PORT}',
    'http://localhost:5000',
    'http://127.0.0.1:5000',
}
BLOCKED_EXTENSIONS = ('.sql', '.py', '.md', '.env', '.bak', '.log')
BLOCKED_PREFIXES = ('api/', 'node_modules/', '.')

GEMINI_CHAT_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'
GEMINI_MODELS_URL = 'https://generativelanguage.googleapis.com/v1beta/models'
GEMINI_FALLBACK_MODELS = [
    'gemini-flash-lite-latest',
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-flash-latest',
]
NVIDIA_CHAT_URL = 'https://integrate.api.nvidia.com/v1/chat/completions'
NVIDIA_MODELS_URL = 'https://integrate.api.nvidia.com/v1/models'


class AIMSSRequestHandler(http.server.SimpleHTTPRequestHandler):
    def _send_json(self, status_code, data, is_api=True):
        body = data if isinstance(data, (bytes, bytearray)) else json.dumps(data).encode('utf-8')
        self.send_response(status_code)
        self.send_header('Content-Type', 'application/json')
        self._send_security_headers(is_api=is_api)
        self.end_headers()
        self.wfile.write(body)

    def _send_security_headers(self, is_api=False):
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Referrer-Policy', 'strict-origin-when-cross-origin')
        origin = self.headers.get('Origin', '')
        if origin in ALLOWED_LOCAL_ORIGINS:
            self.send_header('Access-Control-Allow-Origin', origin)
            self.send_header('Vary', 'Origin')
        if is_api:
            self.send_header('Cache-Control', 'no-store, max-age=0')

    def _is_blocked_static_path(self, raw_path):
        clean_path = unquote(urlparse(raw_path).path).lstrip('/')
        norm_path = posixpath.normpath(clean_path).lstrip('/')
        if norm_path in ('', '.'):
            return False
        if norm_path.startswith('..'):
            return True
        segments = norm_path.split('/')
        if any(seg.startswith('.') for seg in segments):
            return True
        lower_path = norm_path.lower()
        if any(lower_path.startswith(pref) for pref in BLOCKED_PREFIXES):
            return True
        if lower_path.endswith(BLOCKED_EXTENSIONS) or lower_path in ('package.json', 'package-lock.json', 'vercel.json', 'agents.md'):
            return True
        resolved = os.path.realpath(os.path.join(ROOT_DIR, *segments))
        return not (resolved == ROOT_DIR or resolved.startswith(ROOT_DIR + os.sep))

    def list_directory(self, path):
        self.send_error(403, 'Directory listing is disabled')
        return None

    def _call_gemini_chat(self, gemini_key, payload):
        req_model = str(payload.get('model') or '').strip()
        candidates = []
        if req_model.startswith('gemini-') or req_model.startswith('gemma-'):
            candidates.append(req_model)
        for m in GEMINI_FALLBACK_MODELS:
            if m not in candidates:
                candidates.append(m)

        messages = [
            {
                'role': m.get('role') if m.get('role') in ('system', 'assistant') else 'user',
                'content': str(m.get('content') or '')[:32000],
            }
            for m in payload.get('messages', [])[:30]
            if isinstance(m, dict)
        ]
        max_tokens = min(max(int(payload.get('max_tokens') or 1024), 1), 8192)
        last_status = 502

        for model_name in candidates:
            body_obj = {
                'model': model_name,
                'messages': messages,
                'max_tokens': max_tokens,
                'stream': False,
            }
            if isinstance(payload.get('temperature'), (int, float)):
                body_obj['temperature'] = max(0.0, min(float(payload['temperature']), 2.0))
            try:
                req = urllib.request.Request(
                    GEMINI_CHAT_URL,
                    data=json.dumps(body_obj).encode('utf-8'),
                    headers={
                        'Content-Type': 'application/json',
                        'Authorization': f'Bearer {gemini_key}',
                    },
                    method='POST',
                )
                with urllib.request.urlopen(req, timeout=120) as resp:
                    return resp.status, resp.read()
            except urllib.error.HTTPError as e:
                last_status = e.code
                if e.code in (404, 429, 500, 502, 503, 504):
                    continue
                break
            except Exception:
                continue

        return 502, json.dumps({'error': f'Upstream Gemini service returned HTTP {last_status}'}).encode('utf-8')

    def do_GET(self):
        path = urlparse(self.path).path
        if path == '/api/models':
            try:
                client_auth = self.headers.get('Authorization', '').strip()
                has_custom_key = client_auth.startswith('Bearer nvapi-') and 20 < len(client_auth) < 256
                gemini_key = os.environ.get('GEMINI_API_KEY', '').strip()
                nvidia_key = os.environ.get('NVIDIA_API_KEY', '').strip()

                if not has_custom_key and gemini_key:
                    req = urllib.request.Request(f'{GEMINI_MODELS_URL}?key={gemini_key}', method='GET')
                    with urllib.request.urlopen(req, timeout=15) as response:
                        raw = json.loads(response.read().decode('utf-8'))
                        models = [
                            {'id': m.get('name', '').replace('models/', ''), 'object': 'model', 'owned_by': 'google'}
                            for m in raw.get('models', [])
                            if 'generateContent' in m.get('supportedGenerationMethods', [])
                        ]
                        self._send_json(200, {'object': 'list', 'data': models})
                    return

                if has_custom_key:
                    api_key = client_auth
                elif nvidia_key:
                    api_key = f'Bearer {nvidia_key}'
                else:
                    self._send_json(503, {'error': 'AI service key not configured on server'})
                    return

                req = urllib.request.Request(
                    NVIDIA_MODELS_URL,
                    headers={'Authorization': api_key},
                    method='GET',
                )
                with urllib.request.urlopen(req, timeout=15) as response:
                    self._send_json(response.status, response.read())
            except urllib.error.HTTPError as e:
                self._send_json(502, {'error': f'Upstream models service returned HTTP {e.code}'})
            except Exception:
                self._send_json(500, {'error': 'Unexpected models proxy error'})
            return

        if self._is_blocked_static_path(self.path):
            self.send_error(403, 'Access denied')
            return
        super().do_GET()

    def end_headers(self):
        if not urlparse(self.path).path.startswith('/api/'):
            self._send_security_headers(is_api=False)
        super().end_headers()

    def do_POST(self):
        path = urlparse(self.path).path
        if path == '/api/ai':
            try:
                content_length = int(self.headers.get('Content-Length', 0))
                if content_length <= 0 or content_length > MAX_POST_BYTES:
                    self._send_json(413 if content_length > MAX_POST_BYTES else 400, {'error': 'Invalid or oversized request payload'})
                    return

                post_data = self.rfile.read(content_length)
                payload = json.loads(post_data.decode('utf-8'))
                if not isinstance(payload, dict) or not isinstance(payload.get('messages'), list) or not payload['messages']:
                    self._send_json(400, {'error': 'Invalid messages payload'})
                    return

                client_auth = self.headers.get('Authorization', '').strip()
                has_custom_key = client_auth.startswith('Bearer nvapi-') and 20 < len(client_auth) < 256
                gemini_key = os.environ.get('GEMINI_API_KEY', '').strip()
                nvidia_key = os.environ.get('NVIDIA_API_KEY', '').strip()

                if not has_custom_key and gemini_key:
                    status_code, resp_bytes = self._call_gemini_chat(gemini_key, payload)
                    self._send_json(status_code, resp_bytes)
                    return

                if has_custom_key:
                    api_key = client_auth
                elif nvidia_key:
                    api_key = f'Bearer {nvidia_key}'
                else:
                    self._send_json(503, {'error': 'AI service key not configured on server'})
                    return

                req = urllib.request.Request(
                    NVIDIA_CHAT_URL,
                    data=json.dumps(payload).encode('utf-8'),
                    headers={
                        'Content-Type': 'application/json',
                        'Authorization': api_key,
                    },
                    method='POST',
                )
                with urllib.request.urlopen(req, timeout=120) as response:
                    self._send_json(response.status, response.read())
            except urllib.error.HTTPError as e:
                self._send_json(502, {'error': f'Upstream AI service returned HTTP {e.code}'})
            except Exception:
                self._send_json(500, {'error': 'Unexpected AI proxy error'})
            return

        self.send_error(405, 'Method not allowed')

    def do_OPTIONS(self):
        self.send_response(204)
        self._send_security_headers(is_api=True)
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
        self.end_headers()


class ThreadedTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True


if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    Handler = AIMSSRequestHandler
    has_gemini = 'yes' if os.environ.get('GEMINI_API_KEY', '').strip() else 'no'
    has_nvidia = 'yes' if os.environ.get('NVIDIA_API_KEY', '').strip() else 'no'
    with ThreadedTCPServer(('127.0.0.1', PORT), Handler) as httpd:
        print(f'AIMSS Safe Proxy Server running at http://localhost:{PORT} (gemini={has_gemini}, nvidia={has_nvidia})', flush=True)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print('\nShutting down server.')
