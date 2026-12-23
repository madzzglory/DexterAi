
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

  const { parts, systemText } = req.body || {};

  if (!Array.isArray(parts) || parts.length === 0) {
    return res.status(400).json({
      error: "Request tidak valid."
    });
  }

  // Model utama dan cadangan.
  // Pastikan model cadangan tersedia di Google AI Studio.
  const MODELS = [
    {
      name: "gemini-3.6-flash",
      timeout: 10000
    },
    {
      name: "gemini-3.8-flash",
      timeout: 15000
    }
  ];

  let lastError = "Semua model gagal memberikan respons.";

  for (const model of MODELS) {
    const controller = new AbortController();

    const timeout = setTimeout(() => {
      controller.abort();
    }, model.timeout);

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model.name)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: {
              parts: [
                {
                  text: systemText || ""
                }
              ]
            },
            contents: [
              {
                role: "user",
                parts
              }
            ]
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        lastError =
          data.error?.message || `Gemini API error: ${response.status}`;

        // Coba model berikutnya jika server Gemini bermasalah.
        if (
          response.status === 429 ||
          response.status === 500 ||
          response.status === 502 ||
          response.status === 503 ||
          response.status === 504
        ) {
          continue;
        }

        return res.status(response.status).json({
          error: lastError
        });
      }

      const text = data.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("");

      if (!text) {
        lastError = "Gemini tidak memberikan respons teks.";
        continue;
      }

      return res.status(200).json({
        text,
        model: model.name
      });

    } catch (error) {
      lastError = error.name === "AbortError"
        ? `${model.name} timeout.`
        : "Gagal menghubungi server Gemini.";

    } finally {
      clearTimeout(timeout);
    }
  }

  return res.status(503).json({
    error: lastError
  });
}
