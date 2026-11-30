export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const rawText =
      req.method === "POST" ? req.body?.text : req.query?.text;
    const text = String(rawText || "")
      .replace(/[\u{1F300}-\u{1FAFF}]/gu, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 200);

    if (!text) {
      return res.status(400).json({ error: "Text is required" });
    }

    const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=es&q=${encodeURIComponent(
      text
    )}`;

    const ttsRes = await fetch(url, {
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
