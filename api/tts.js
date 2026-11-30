export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const rawText = req.method === "POST" ? req.body?.text : req.query?.text;
    const text = String(rawText || "")
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
      .replace(/[*_#`]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 600);

    if (!text) {
      return res.status(400).json({ error: "Text is required" });
    }

    // 1. Priority 1: Oracle Cloud Kokoro-82M FastAPI (e.g. https://tts.michel-ia.eu)
    if (process.env.KOKORO_TTS_URL) {
      try {
        const base = process.env.KOKORO_TTS_URL.replace(/\/+$/, "");
        const kokoroRes = await fetch(`${base}/v1/audio/speech`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(process.env.KOKORO_API_KEY
              ? { Authorization: `Bearer ${process.env.KOKORO_API_KEY}` }
              : {}),
          },
          body: JSON.stringify({
            model: "kokoro",
            input: text,
            voice: process.env.KOKORO_VOICE || "em_alex",
            response_format: "mp3",
            speed: 1.0,
          }),
        });

        if (kokoroRes.ok) {
          const arrayBuffer = await kokoroRes.arrayBuffer();
          res.setHeader("Content-Type", "audio/mpeg");
          res.setHeader("Cache-Control", "public, max-age=3600");
          return res.status(200).send(Buffer.from(arrayBuffer));
        }
      } catch (kokoroErr) {
        console.error("Kokoro TTS error, falling back:", kokoroErr);
      }
    }

    // 2. Fallback: public Spanish TTS stream (max 200 chars)
    const fallbackUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=es&q=${encodeURIComponent(
      text.slice(0, 200)
    )}`;

    const ttsRes = await fetch(fallbackUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
    });

    if (!ttsRes.ok) {
      return res.status(502).json({ error: "TTS upstream failed" });
    }

    const arrayBuffer = await ttsRes.arrayBuffer();
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "public, max-age=86400");
    return res.status(200).send(Buffer.from(arrayBuffer));
  } catch (err) {
    console.error("TTS handler error:", err);
    return res.status(500).json({ error: "TTS error" });
  }
}
