
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "Gemini API Key belum dipasang di server."
    });
  }

  try {
    const { model, parts, systemText } = req.body || {};

    if (
      typeof model !== "string" ||
      !/^gemini-[a-zA-Z0-9.-]+$/.test(model) ||
      !Array.isArray(parts)
    ) {
      return res.status(400).json({
        error: "Request tidak valid."
      });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemText || "" }]
          },
          contents: [{
            role: "user",
            parts
          }]
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "Gemini API error"
      });
    }

    return res.status(200).json({
      text: data.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("") || "Tidak ada respons."
    });

  } catch (error) {
    return res.status(500).json({
      error: "Internal server error."
    });
  }
}
