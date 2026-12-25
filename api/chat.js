export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { message } = body;
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'Message is required' });
    }
    if (message.length > 4000) {
      return res.status(400).json({ error: 'Message exceeds maximum length' });
    }

    const apiKey = process.env.NVIDIA_API_KEY;
    if (!apiKey) {
      return res.status(503).json({ error: 'AI service key is not configured on the server' });
    }

    const systemPrompt = `You are Dr.AIMSS Educational Academy's AI assistant.
Answer clearly for NEET, Stateboard, and CBSE students.
Be concise, accurate, and motivating.
If asked about admissions/fees, ask for class and target year before specific recommendations.`;

    const response = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'meta/llama-3.1-8b-instruct',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: message.trim() }
        ],
        max_tokens: 280
      })
    });

    if (!response.ok) {
      return res.status(502).json({ error: `Upstream AI service returned HTTP ${response.status}` });
    }

    const data = await response.json();
    const text = data.choices?.[0]?.message?.content || 'I am here to help. Please ask your question again.';
    return res.status(200).json({ reply: text });
  } catch (err) {
    console.error('[api/chat] Error:', err?.message || err);
    return res.status(500).json({ error: 'Unexpected AI chat error' });
  }
}
