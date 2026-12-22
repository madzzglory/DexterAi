
const sleep = (ms) =>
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
      error: "Gemini API Key belum dipasang di server."
    });
  }

  try {
    const { model, parts, systemText } = req.body || {};

    if (
      typeof model !== "string" ||
      !/^gemini-[a-zA-Z0-9.-]+$/.test(model) ||
      !Array.isArray(parts) ||
      parts.length === 0
    ) {
      return res.status(400).json({
        error: "Request tidak valid."
      });
    }

    // Maksimal 2 percobaan untuk model yang sama.
    let lastError = null;

    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const controller = new AbortController();

        const timeout = setTimeout(() => {
          controller.abort();
        }, 45000);

        let response;

        try {
          response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json"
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
                }],
                generationConfig: {
                  temperature: 0.7
                }
              })
            }
          );
        } finally {
          clearTimeout(timeout);
        }

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          const error = new Error(
            data.error?.message || "Gemini API error"
          );

          error.status = response.status;
          throw error;
        }

        const answer = data.candidates?.[0]?.content?.parts
          ?.map(part => part.text || "")
          .join("");

        if (!answer) {
          return res.status(502).json({
            error: "Gemini tidak memberikan jawaban teks."
          });
        }

        return res.status(200).json({
          text: answer,
          model
        });

      } catch (error) {
        lastError = error;

        const status = error.status || 0;

        // Jangan mengulang error API key atau model tidak ditemukan.
        if (
          status &&
          ![429, 500, 502, 503, 504].includes(status)
        ) {
          return res.status(status).json({
            error: error.message
          });
        }

        // Retry hanya untuk gangguan sementara.
        if (attempt < 2) {
          await sleep(1000);
        }
      }
    }

    return res.status(503).json({
      error: "Gemini sedang sibuk. Silakan coba beberapa saat lagi.",
      detail: lastError?.message || "Service unavailable",
      retryable: true
    });

  } catch (error) {
    return res.status(500).json({
      error: error.message || "Internal server error."
    });
  }
}
