
const MODELS = [
  "gemini-3.6-flash",
  "gemini-3.8-flash"
];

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

  if (!Array.isArray(parts) || !parts.length) {
    return res.status(400).json({
      error: "Request tidak valid."
    });
  }

  let lastError = null;

  for (const model of MODELS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const controller = new AbortController();
      const timeout = setTimeout(
        () => controller.abort(),
        45000
      );

      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey
            },
            signal: controller.signal,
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

        const data = await response.json().catch(() => ({}));

        if (response.ok) {
          const answer = data.candidates?.[0]?.content?.parts
            ?.map(p => p.text || "")
            .join("");

          if (answer) {
            return res.status(200).json({
              text: answer,
              model
            });
          }

          lastError = "Gemini tidak memberikan jawaban.";
          break;
        }

        lastError = data.error?.message || "Gemini API error";

        const retryable = [429, 500, 502, 503, 504]
          .includes(response.status);

        if (!retryable) {
          return res.status(response.status).json({
            error: lastError,
            model
          });
        }

        if (attempt < 2) {
          await sleep(1500);
        }

      } catch (error) {
        lastError = error.name === "AbortError"
          ? "Request timeout"
          : error.message;

        if (attempt < 2) {
          await sleep(1500);
        }
      } finally {
        clearTimeout(timeout);
      }
    }
  }

  return res.status(503).json({
    error: "Semua model Gemini sedang tidak tersedia.",
    detail: lastError,
    retryable: true
  });
}
