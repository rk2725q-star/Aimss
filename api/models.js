export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const authHeader = req.headers.authorization;
    const hasCustomKey =
      typeof authHeader === 'string' &&
      authHeader.startsWith('Bearer nvapi-') &&
      authHeader.length > 20 &&
      authHeader.length < 256;

    const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
    const nvidiaKey = (process.env.NVIDIA_API_KEY || '').trim();

    if (!hasCustomKey && geminiKey) {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(geminiKey)}`, {
        method: 'GET'
      });
      if (!response.ok) {
        return res.status(502).json({ error: `Upstream Gemini models endpoint returned HTTP ${response.status}` });
      }
      const raw = await response.json();
      const models = (raw.models || [])
        .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
        .map((m) => ({
          id: String(m.name || '').replace(/^models\//, ''),
          object: 'model',
          owned_by: 'google'
        }));
      return res.status(200).json({ object: 'list', data: models });
    }

    if (!hasCustomKey && !nvidiaKey) {
      return res.status(503).json({ error: 'AI service key is not configured on the server' });
    }

    const nvidiaAuth = hasCustomKey ? authHeader : `Bearer ${nvidiaKey}`;
    const response = await fetch('https://integrate.api.nvidia.com/v1/models', {
      method: 'GET',
      headers: {
        Authorization: nvidiaAuth
      }
    });

    if (!response.ok) {
      return res.status(502).json({ error: `Upstream models endpoint returned HTTP ${response.status}` });
    }

    const data = await response.json();
    return res.status(200).json(data);
  } catch (err) {
    console.error('[api/models] Error:', err?.message || err);
    return res.status(500).json({ error: 'Unexpected models proxy error' });
  }
}
