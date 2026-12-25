export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'GET') {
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

    const response = await fetch('https://integrate.api.nvidia.com/v1/models', {
      method: 'GET',
      headers: {
        Authorization: authHeader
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
