
const MODEL = "gemini-3.5-flash";

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "Gemini API Key belum dipasang."
    });
  }

  const { parts, systemText } = req.body || {};

  if (!Array.isArray(parts) || parts.length === 0) {
    return res.status(400).json({
      error: "Request tidak valid."
    });
  }

  const endpoint =
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

  for (let attempt = 1; attempt <= 3; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      45000
    );

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: systemText || ""
            }]
          },
          contents: [{
            role: "user",
            parts
          }]
        })
      });

      const data = await response.json().catch(() => ({}));

      if (response.ok) {
        const answer = data.candidates?.[0]?.content?.parts
          ?.map(p => p.text || "")
          .join("");

        return res.status(200).json({
          text: answer || "Tidak ada respons.",
          model: MODEL
        });
      }

      const retryable = [429, 500, 502, 503, 504]
        .includes(response.status);

      if (!retryable || attempt === 3) {
        return res.status(response.status).json({
          error: data.error?.message || "Gemini API error",
          model: MODEL,
          retryable
        });
      }

      await sleep(attempt * 1500);

    } catch (error) {
      if (attempt === 3) {
        return res.status(503).json({
          error: "Gemini sedang tidak dapat dihubungi. Coba lagi nanti.",
          detail: error.name === "AbortError"
            ? "Request timeout"
            : error.message,
          model: MODEL
        });
      }

      await sleep(attempt * 1500);

    } finally {
      clearTimeout(timeout);
    }
  }
}
