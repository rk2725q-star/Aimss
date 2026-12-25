export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const { topic, grade } = body;
    if (!topic || typeof topic !== "string" || !topic.trim()) {
      return res.status(400).json({ error: "Topic is required" });
    }

    const apiKey = process.env.NVIDIA_API_KEY;
    if (!apiKey) {
      return res.status(503).json({ error: "AI service key is not configured on the server" });
    }

    const safeTopic = topic.trim().slice(0, 200);
    const safeGrade = typeof grade === "string" && grade.trim() ? grade.trim().slice(0, 40) : "General";

    const prompt = `Create clean study notes for students.
Topic: ${safeTopic}
Class/Grade: ${safeGrade}
Format:
1) Overview
2) Core concepts
3) Important formulas/facts
4) 5 quick revision points
5) 3 short practice questions
Keep it concise and exam oriented.`;

    const response = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: "meta/llama-3.1-8b-instruct",
        messages: [
          { role: "user", content: prompt }
        ],
        max_tokens: 900
      })
    });

    if (!response.ok) {
      return res.status(502).json({ error: `Upstream AI generation failed with HTTP ${response.status}` });
    }

    const data = await response.json();
    return res.status(200).json({ content: data.choices?.[0]?.message?.content || "" });
  } catch (error) {
    console.error("[api/pdf-generator] Error:", error?.message || error);
    return res.status(500).json({ error: "Unexpected PDF generation error" });
  }
}
