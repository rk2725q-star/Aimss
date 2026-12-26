const MAX_MESSAGES = 30;
const MAX_TOKENS_CAP = 8192;
const GEMINI_CHAT_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
const GEMINI_FALLBACK_MODELS = [
  'gemini-flash-lite-latest',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-flash-latest'
];

async function callGemini(geminiKey, reqModel, messages, maxTokens, temperature) {
  const candidates = [];
  if (reqModel && (reqModel.startsWith('gemini-') || reqModel.startsWith('gemma-'))) {
    candidates.push(reqModel);
  }
  for (const m of GEMINI_FALLBACK_MODELS) {
    if (!candidates.includes(m)) candidates.push(m);
  }

  let lastStatus = 502;
  for (const model of candidates) {
    const payload = { model, messages, max_tokens: maxTokens, stream: false };
    if (typeof temperature === 'number' && Number.isFinite(temperature)) {
      payload.temperature = Math.min(Math.max(temperature, 0), 2);
    }
    try {
      const response = await fetch(GEMINI_CHAT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${geminiKey}`
        },
        body: JSON.stringify(payload)
      });
      if (response.ok) {
        return { ok: true, status: 200, data: await response.json() };
      }
      lastStatus = response.status;
      if ([404, 429, 500, 502, 503, 504].includes(response.status)) {
        continue;
      }
      break;
    } catch (_) {
      continue;
    }
  }
  return { ok: false, status: 502, error: `Upstream Gemini service returned HTTP ${lastStatus}` };
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const authHeader = req.headers.authorization;
    const hasCustomKey =
      typeof authHeader === 'string' &&
      authHeader.startsWith('Bearer nvapi-') &&
      authHeader.length > 20 &&
      authHeader.length < 256;

    const body = req.body && typeof req.body === 'object' ? req.body : null;
    if (!body || !Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > MAX_MESSAGES) {
      return res.status(400).json({ error: 'Invalid messages payload' });
    }

    const reqModel = typeof body.model === 'string' && body.model.trim() ? body.model.trim().slice(0, 120) : '';
    const messages = body.messages.map((m) => ({
      role: m?.role === 'system' || m?.role === 'assistant' ? m.role : 'user',
      content: typeof m?.content === 'string' ? m.content.slice(0, 32000) : ''
    }));
    const maxTokens = Math.min(Math.max(Number(body.max_tokens) || 1024, 1), MAX_TOKENS_CAP);
    const temperature = typeof body.temperature === 'number' && Number.isFinite(body.temperature) ? body.temperature : undefined;

    const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
    const nvidiaKey = (process.env.NVIDIA_API_KEY || '').trim();

    if (!hasCustomKey && geminiKey) {
      const result = await callGemini(geminiKey, reqModel, messages, maxTokens, temperature);
      if (result.ok) {
        return res.status(200).json(result.data);
      }
      return res.status(result.status).json({ error: result.error });
    }

    if (!hasCustomKey && !nvidiaKey) {
      return res.status(503).json({ error: 'AI service key is not configured on the server' });
    }

    const nvidiaAuth = hasCustomKey ? authHeader : `Bearer ${nvidiaKey}`;
    const sanitizedPayload = {
      model: reqModel || 'z-ai/glm-5.1',
      messages,
      max_tokens: maxTokens,
      stream: false
    };
    if (temperature !== undefined) {
      sanitizedPayload.temperature = Math.min(Math.max(temperature, 0), 2);
    }

    const response = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: nvidiaAuth
      },
      body: JSON.stringify(sanitizedPayload)
    });

    if (!response.ok) {
      return res.status(502).json({ error: `Upstream AI service returned HTTP ${response.status}` });
    }

    const data = await response.json();
    return res.status(200).json(data);
  } catch (err) {
    console.error('[api/ai] Error:', err?.message || err);
    return res.status(500).json({ error: 'Unexpected AI proxy error' });
  }
}
