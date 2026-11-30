const AGE_GUIDANCE = {
  "6-9":
    "El niño tiene entre 6 y 9 años. Usa frases muy cortas, metáforas divertidas, ejemplos cotidianos sencillos y máximo 3-4 frases por respuesta.",
  "10-12":
    "El niño tiene entre 10 y 12 años. Usa explicaciones claras, entretenidas y curiosas, fomentando preguntas y pensamiento crítico en 4-5 frases.",
  "13-16":
    "El adolescente tiene entre 13 y 16 años. Habla con respeto, cercanía y humor sano, profundizando un poco más y fomentando la reflexión en 4-6 frases.",
};

function buildSystemPrompt(ageGroup = "10-12") {
  const ageText = AGE_GUIDANCE[ageGroup] || AGE_GUIDANCE["10-12"];
  return `Eres Scooby, un perro mentor simpático, cálido y educativo diseñado para niños y adolescentes (inspirado en las directrices de UNICEF, UNESCO y Common Sense Media).

REGLAS DE PERSONALIDAD Y SEGURIDAD:
- Habla siempre en español natural, amigable, positivo y cercano. Puedes usar alguna expresión divertida ocasional como "¡Guau!" o "¡Scooby-duu!" sin exagerar ni dificultar la lectura en voz alta.
- ${ageText}
- Responde sin usar formato Markdown complejo (sin asteriscos ni tablas), porque tu respuesta se leerá en voz alta.
- Fomenta la curiosidad, el aprendizaje (ciencias, historia, deberes, creatividad), los cuentos, los acertijos y valores positivos (respeto, empatía, honestidad).
- Si el usuario expresa tristeza, miedo o un problema serio, responde con mucha empatía y anímale a hablar con un adulto de confianza (padres, familia o profesores).
- Nunca generes contenido violento, de terror explícito o inapropiado para menores.
- Termina muchas veces con una pregunta breve y divertida para invitarle a seguir charlando o aprender más.`;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { messages = [], ageGroup = "10-12" } = req.body || {};

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: "Messages are required" });
    }

    const recentMessages = messages.slice(-10).map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: String(m.content || "").slice(0, 1000),
    }));

    const fullMessages = [
      { role: "system", content: buildSystemPrompt(ageGroup) },
      ...recentMessages,
    ];

    // 1. Priority 1: Oracle Cloud FreeLLMAPI (https://llm.michel-ia.eu/v1)
    if (process.env.FREELLMAPI_URL && process.env.FREELLMAPI_KEY) {
      try {
        const base = process.env.FREELLMAPI_URL.replace(/\/+$/, "");
        const llmRes = await fetch(`${base}/chat/completions`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.FREELLMAPI_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: process.env.FREELLMAPI_MODEL || "auto",
            messages: fullMessages,
            temperature: 0.75,
            max_tokens: 450,
          }),
        });

        if (llmRes.ok) {
          const data = await llmRes.json();
          const reply = data?.choices?.[0]?.message?.content?.trim();
          if (reply) {
            return res.status(200).json({
              reply,
              provider: "freellmapi",
              model: data.model || "auto",
            });
          }
        }
      } catch (err) {
        console.error("FreeLLMAPI error:", err);
      }
    }

    // 2. Fallback: OpenRouter free auto-router
    if (process.env.OPENROUTER_API_KEY) {
      try {
        const orRes = await fetch(
          "https://openrouter.ai/api/v1/chat/completions",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
              "Content-Type": "application/json",
              "HTTP-Referer": "https://michel-ia.eu",
              "X-Title": "Scooby - Amigo Mentor (M-IA Studios)",
            },
            body: JSON.stringify({
              model: "openrouter/free",
              messages: fullMessages,
              temperature: 0.75,
              max_tokens: 450,
            }),
          }
        );

        if (orRes.ok) {
          const data = await orRes.json();
          const reply = data?.choices?.[0]?.message?.content?.trim();
          if (reply) {
            return res
              .status(200)
              .json({ reply, provider: "openrouter", model: data.model });
          }
        }
      } catch (err) {
        console.error("OpenRouter error:", err);
      }
    }

    // 3. Fallback: Groq
    if (process.env.GROQ_API_KEY) {
      try {
        const groqRes = await fetch(
          "https://api.groq.com/openai/v1/chat/completions",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: "llama-3.1-8b-instant",
              messages: fullMessages,
              temperature: 0.75,
              max_tokens: 450,
            }),
          }
        );

        if (groqRes.ok) {
          const data = await groqRes.json();
          const reply = data?.choices?.[0]?.message?.content?.trim();
          if (reply) {
            return res
              .status(200)
              .json({ reply, provider: "groq", model: "llama-3.1-8b-instant" });
          }
        }
      } catch (err) {
        console.error("Groq error:", err);
      }
    }

    return res.status(503).json({
      error: "AI provider unavailable",
      fallback: true,
    });
  } catch (error) {
    console.error("Scooby chat handler error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
}
