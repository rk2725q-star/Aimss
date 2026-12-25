const MAX_MESSAGES = 30;
const MAX_TOKENS_CAP = 8192;

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    let authHeader = req.headers.authorization;
    const hasCustomKey =
      typeof authHeader === 'string' &&
      authHeader.startsWith('Bearer nvapi-') &&
      authHeader.length > 20 &&
      authHeader.length < 256;

    if (!hasCustomKey) {
      const serverKey = process.env.NVIDIA_API_KEY;
      if (!serverKey) {
        return res.status(503).json({ error: 'AI service key is not configured on the server' });
      }
      authHeader = `Bearer ${serverKey}`;
    }

    const body = req.body && typeof req.body === 'object' ? req.body : null;
    if (!body || !Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > MAX_MESSAGES) {
      return res.status(400).json({ error: 'Invalid messages payload' });
    }

    const sanitizedPayload = {
      model: typeof body.model === 'string' && body.model.trim() ? body.model.trim().slice(0, 120) : 'z-ai/glm-5.1',
      messages: body.messages.map((m) => ({
        role: m?.role === 'system' || m?.role === 'assistant' ? m.role : 'user',
        content: typeof m?.content === 'string' ? m.content.slice(0, 32000) : ''
      })),
      max_tokens: Math.min(Math.max(Number(body.max_tokens) || 1024, 1), MAX_TOKENS_CAP),
      stream: false
    };

    if (typeof body.temperature === 'number' && Number.isFinite(body.temperature)) {
      sanitizedPayload.temperature = Math.min(Math.max(body.temperature, 0), 2);
    }

    const response = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader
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
