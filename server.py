import http.server
import socketserver
import urllib.request
import urllib.error
import json
import os
import posixpath
import sys
from urllib.parse import unquote, urlparse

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


class AIMSSRequestHandler(http.server.SimpleHTTPRequestHandler):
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

    def do_GET(self):
        path = urlparse(self.path).path
        if path == '/api/models':
            try:
                client_auth = self.headers.get('Authorization', '').strip()
                has_custom_key = client_auth.startswith('Bearer nvapi-') and 20 < len(client_auth) < 256
                if has_custom_key:
                    api_key = client_auth
                else:
                    env_key = os.environ.get('NVIDIA_API_KEY', '').strip()
                    if not env_key:
                        self.send_response(503)
                        self.send_header('Content-Type', 'application/json')
                        self._send_security_headers(is_api=True)
                        self.end_headers()
                        self.wfile.write(json.dumps({'error': 'AI service key not configured on server'}).encode('utf-8'))
                        return
                    api_key = f'Bearer {env_key}'

                req = urllib.request.Request(
                    'https://integrate.api.nvidia.com/v1/models',
                    headers={'Authorization': api_key},
                    method='GET'
                )
                with urllib.request.urlopen(req, timeout=15) as response:
                    res_data = response.read()
                    self.send_response(response.status)
                    self.send_header('Content-Type', 'application/json')
                    self._send_security_headers(is_api=True)
                    self.end_headers()
                    self.wfile.write(res_data)
            except urllib.error.HTTPError as e:
                self.send_response(502)
                self.send_header('Content-Type', 'application/json')
                self._send_security_headers(is_api=True)
                self.end_headers()
                self.wfile.write(json.dumps({'error': f'Upstream models service returned HTTP {e.code}'}).encode('utf-8'))
            except Exception:
                self.send_response(500)
                self.send_header('Content-Type', 'application/json')
                self._send_security_headers(is_api=True)
                self.end_headers()
                self.wfile.write(json.dumps({'error': 'Unexpected models proxy error'}).encode('utf-8'))
            return

        if self._is_blocked_static_path(self.path):
            self.send_error(403, 'Access denied')
            return
        super().do_GET()

    def end_headers(self):
        # SimpleHTTPRequestHandler calls end_headers() for static responses
        if not urlparse(self.path).path.startswith('/api/'):
            self._send_security_headers(is_api=False)
        super().end_headers()

    def do_POST(self):
        path = urlparse(self.path).path
        if path == '/api/ai':
            try:
                content_length = int(self.headers.get('Content-Length', 0))
                if content_length <= 0 or content_length > MAX_POST_BYTES:
                    self.send_response(413 if content_length > MAX_POST_BYTES else 400)
                    self.send_header('Content-Type', 'application/json')
                    self._send_security_headers(is_api=True)
                    self.end_headers()
                    self.wfile.write(json.dumps({'error': 'Invalid or oversized request payload'}).encode('utf-8'))
                    return

                post_data = self.rfile.read(content_length)
                payload = json.loads(post_data.decode('utf-8'))
                if not isinstance(payload, dict) or not isinstance(payload.get('messages'), list) or not payload['messages']:
                    self.send_response(400)
                    self.send_header('Content-Type', 'application/json')
                    self._send_security_headers(is_api=True)
                    self.end_headers()
                    self.wfile.write(json.dumps({'error': 'Invalid messages payload'}).encode('utf-8'))
                    return

                client_auth = self.headers.get('Authorization', '').strip()
                has_custom_key = client_auth.startswith('Bearer nvapi-') and 20 < len(client_auth) < 256
                if has_custom_key:
                    api_key = client_auth
                else:
                    env_key = os.environ.get('NVIDIA_API_KEY', '').strip()
                    if not env_key:
                        self.send_response(503)
                        self.send_header('Content-Type', 'application/json')
                        self._send_security_headers(is_api=True)
                        self.end_headers()
                        self.wfile.write(json.dumps({'error': 'AI service key not configured on server'}).encode('utf-8'))
                        return
                    api_key = f'Bearer {env_key}'

                req = urllib.request.Request(
                    'https://integrate.api.nvidia.com/v1/chat/completions',
                    data=json.dumps(payload).encode('utf-8'),
                    headers={
                        'Content-Type': 'application/json',
                        'Authorization': api_key
                    },
                    method='POST'
                )
                with urllib.request.urlopen(req, timeout=120) as response:
                    res_data = response.read()
                    self.send_response(response.status)
                    self.send_header('Content-Type', 'application/json')
                    self._send_security_headers(is_api=True)
                    self.end_headers()
                    self.wfile.write(res_data)
            except urllib.error.HTTPError as e:
                self.send_response(502)
                self.send_header('Content-Type', 'application/json')
                self._send_security_headers(is_api=True)
                self.end_headers()
                self.wfile.write(json.dumps({'error': f'Upstream AI service returned HTTP {e.code}'}).encode('utf-8'))
            except Exception:
                self.send_response(500)
                self.send_header('Content-Type', 'application/json')
                self._send_security_headers(is_api=True)
                self.end_headers()
                self.wfile.write(json.dumps({'error': 'Unexpected AI proxy error'}).encode('utf-8'))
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
    with ThreadedTCPServer(('127.0.0.1', PORT), Handler) as httpd:
        print(f"AIMSS Safe Proxy Server running at http://localhost:{PORT}", flush=True)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nShutting down server.")
