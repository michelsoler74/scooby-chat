const messagesList = document.getElementById("messages-list");
const chatForm = document.getElementById("chat-form");
const messageInput = document.getElementById("message-input");
const sendBtn = document.getElementById("send-btn");
const micBtn = document.getElementById("mic-btn");
const voiceToggleBtn = document.getElementById("voice-toggle-btn");
const voiceToggleIcon = document.getElementById("voice-toggle-icon");
const voiceToggleLabel = document.getElementById("voice-toggle-label");
const clearChatBtn = document.getElementById("clear-chat-btn");
const stopSpeakingBtn = document.getElementById("stop-speaking-btn");
const statusDot = document.getElementById("status-dot");
const statusText = document.getElementById("status-text");
const videoFrame = document.getElementById("video-frame");
const idleVideo = document.getElementById("scooby-idle");
const talkingVideo = document.getElementById("scooby-talking");
const ageButtons = document.querySelectorAll(".age-btn");
const quickChips = document.querySelectorAll(".chip");

const state = {
  ageGroup: "10-12",
  voiceEnabled: true,
  isThinking: false,
  isRecording: false,
  history: [],
  voices: [],
  currentUtterance: null,
  currentAudio: null,
  speakTimer: null,
  speakSessionId: 0,
};

// Built-in offline/fallback responses so Scooby ALWAYS responds warmly
const LOCAL_BRAIN = {
  cuento:
    "¡Guau, me encantan las aventuras! Había una vez un pequeño zorro llamado Bruno que encontró una brújula mágica que no señalaba al norte, sino al lugar donde alguien necesitaba ayuda. Ese día ayudó a una tortuga a cruzar un puente de troncos y descubrió que la verdadera magia es ayudar a los demás. ¿Quieres que inventemos la segunda parte juntos?",
  acertijo:
    "¡Scooby-duu, prepárate para pensar! Tengo ciudades, pero no casas. Tengo montañas, pero no árboles. Tengo agua, pero no peces. ¿Qué soy? ¡Pista: me usas para no perderte en un viaje! Dime tu respuesta.",
  cielo:
    "¡Gran pregunta! La luz del sol parece blanca, pero en realidad tiene todos los colores del arcoíris mezclados. Cuando choca con el aire de nuestra atmósfera, el color azul rebota por todas partes como si fueran chispitas de luz, y por eso vemos el cielo azul. ¿Sabías por qué al atardecer se vuelve naranja?",
  estudiar:
    "¡Buen truco de detective! Prueba la técnica de los 20 minutos: guarda distracciones, estudia concentrado 20 minutos y luego descansa 5 minutos estirando las piernas o bebiendo agua. También ayuda explicar en voz alta lo que acabas de leer, ¡como si me lo enseñaras a mí! ¿Qué asignatura estás estudiando hoy?",
  default: [
    "¡Guau, qué interesante lo que me cuentas! Me encanta aprender cosas nuevas contigo. ¿Quieres que investiguemos un poco más sobre eso o prefieres que hagamos un acertijo divertido?",
    "¡Scooby-duu! Gracias por compartir eso conmigo. Si tienes alguna pregunta de ciencias, historia, deberes o quieres un cuento corto, aquí estoy para ayudarte.",
    "¡Qué buena idea! A veces pensar juntos hace todo mucho más divertido. Cuéntame un poquito más y vemos cómo lo resolvemos paso a paso.",
  ],
};

function getLocalFallbackReply(userText) {
  const lower = userText.toLowerCase();
  if (lower.includes("cuento") || lower.includes("historia")) {
    return LOCAL_BRAIN.cuento;
  }
  if (lower.includes("acertijo") || lower.includes("adivinanza")) {
    return LOCAL_BRAIN.acertijo;
  }
  if (lower.includes("mapa")) {
    return "¡EXACTO, eres un auténtico detective! Un mapa tiene ciudades, montañas y agua, pero todo dibujado. ¡Choca esa pata! ¿Quieres otro acertijo?";
  }
  if (lower.includes("cielo") && lower.includes("azul")) {
    return LOCAL_BRAIN.cielo;
  }
  if (
    lower.includes("estudi") ||
    lower.includes("concentr") ||
    lower.includes("deberes")
  ) {
    return LOCAL_BRAIN.estudiar;
  }
  if (lower.includes("hola") || lower.includes("buenas")) {
    return "¡Hola, amigo! ¡Guau, qué alegría verte por aquí! Soy Scooby, tu compañero de aventuras y aprendizaje. ¿Sobre qué te apetece charlar hoy?";
  }
  const idx = Math.floor(Math.random() * LOCAL_BRAIN.default.length);
  return LOCAL_BRAIN.default[idx];
}

function setStatus(mode, text) {
  statusText.textContent = text;
  statusDot.className = "status-dot";
  if (mode === "thinking") statusDot.classList.add("thinking");
  if (mode === "recording") statusDot.classList.add("recording");
}

function setAvatarTalking(isTalking) {
  if (isTalking) {
    videoFrame.classList.add("speaking");
    talkingVideo.classList.add("visible");
    idleVideo.classList.remove("visible");
    stopSpeakingBtn.classList.remove("hidden");
    talkingVideo.play().catch(() => {});
  } else {
    videoFrame.classList.remove("speaking");
    talkingVideo.classList.remove("visible");
    idleVideo.classList.add("visible");
    stopSpeakingBtn.classList.add("hidden");
    talkingVideo.pause();
    idleVideo.play().catch(() => {});
  }
}

function stopSpeaking() {
  state.speakSessionId += 1;
  if (state.speakTimer) {
    clearTimeout(state.speakTimer);
    state.speakTimer = null;
  }
  if (state.currentAudio) {
    state.currentAudio.pause();
    state.currentAudio.src = "";
    state.currentAudio = null;
  }
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  state.currentUtterance = null;
  setAvatarTalking(false);
  if (!state.isThinking && !state.isRecording) {
    setStatus("idle", "Scooby está listo para charlar");
  }
}

function cleanTextForSpeech(text) {
  return String(text || "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(/[*_#`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function splitIntoChunks(text, maxLen = 180) {
  const sentences = text.match(/[^.!?]+[.!?]*/g) || [text];
  const chunks = [];
  let current = "";
  for (const s of sentences) {
    if ((current + " " + s).trim().length <= maxLen) {
      current = (current + " " + s).trim();
    } else {
      if (current) chunks.push(current);
      current = s.trim().slice(0, maxLen);
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

async function fetchTtsBlobUrl(textChunk) {
  const res = await fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: textChunk }),
  });
  if (!res.ok) return null;
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

async function speakViaServerTts(cleanText) {
  const sessionId = state.speakSessionId;
  const chunks = splitIntoChunks(cleanText, 140);
  if (chunks.length === 0) return false;

  try {
    // Prefetch first sentence immediately; prefetch next sentence while current plays
    let nextUrlPromise = fetchTtsBlobUrl(chunks[0]);

    for (let i = 0; i < chunks.length; i++) {
      if (!state.voiceEnabled || sessionId !== state.speakSessionId) break;

      const url = await nextUrlPromise;
      if (!url) return false;

      if (i + 1 < chunks.length) {
        nextUrlPromise = fetchTtsBlobUrl(chunks[i + 1]);
      }

      if (!state.voiceEnabled || sessionId !== state.speakSessionId) {
        URL.revokeObjectURL(url);
        break;
      }

      setAvatarTalking(true);
      setStatus("idle", "Scooby está hablando...");

      await new Promise((resolve, reject) => {
        const audio = new Audio(url);
        state.currentAudio = audio;
        audio.onended = () => {
          URL.revokeObjectURL(url);
          resolve();
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          reject(new Error("Audio playback failed"));
        };
        audio.play().catch(reject);
      });
    }

    if (sessionId === state.speakSessionId) {
      state.currentAudio = null;
      setAvatarTalking(false);
      setStatus("idle", "Scooby está listo para charlar");
    }
    return true;
  } catch (_) {
    state.currentAudio = null;
    return false;
  }
}

function loadVoices() {
  if (!("speechSynthesis" in window)) return [];
  const list = window.speechSynthesis.getVoices();
  if (list && list.length > 0) {
    state.voices = list;
  }
  return state.voices;
}

function speakWithBrowserFallback(clean) {
  const voices = loadVoices();
  const spanishVoice =
    voices.find(
      (v) =>
        v.lang.toLowerCase().startsWith("es") &&
        /google|monica|jorge|helena|paulina|diego/i.test(v.name)
    ) || voices.find((v) => v.lang.toLowerCase().startsWith("es"));

  if (!("speechSynthesis" in window) || voices.length === 0) {
    setAvatarTalking(false);
    setStatus("idle", "Scooby respondió en texto");
    return;
  }

  state.speakTimer = setTimeout(() => {
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = spanishVoice?.lang || "es-ES";
    utterance.rate = state.ageGroup === "6-9" ? 0.94 : 1.02;
    utterance.pitch = 1.05;
    if (spanishVoice) utterance.voice = spanishVoice;

    state.currentUtterance = utterance;

    utterance.onstart = () => {
      setAvatarTalking(true);
      setStatus("idle", "Scooby está hablando...");
    };
    utterance.onend = () => {
      state.currentUtterance = null;
      setAvatarTalking(false);
      setStatus("idle", "Scooby está listo para charlar");
    };
    utterance.onerror = () => {
      state.currentUtterance = null;
      setAvatarTalking(false);
      setStatus("idle", "Scooby respondió en texto");
    };

    window.speechSynthesis.speak(utterance);
  }, 60);
}

async function speakText(text) {
  if (!state.voiceEnabled) return;
  const clean = cleanTextForSpeech(text);
  if (!clean) return;

  stopSpeaking();

  // Priority 1: Server TTS (Kokoro-82M neural Spanish voice on Oracle Cloud via Vercel /api/tts)
  const serverOk = await speakViaServerTts(clean);
  if (serverOk) return;

  // Priority 2: Browser Web Speech fallback
  speakWithBrowserFallback(clean);
}

function appendMessage(role, text, { speak = false } = {}) {
  const row = document.createElement("div");
  row.className = `msg-row ${role === "user" ? "user" : "scooby"}`;

  const bubble = document.createElement("div");
  bubble.className = "msg-bubble";
  bubble.textContent = text;
  row.appendChild(bubble);

  const meta = document.createElement("div");
  meta.className = "msg-meta";
  const label = document.createElement("span");
  label.textContent = role === "user" ? "Tú" : "Scooby";
  meta.appendChild(label);

  if (role !== "user" && "speechSynthesis" in window) {
    const replay = document.createElement("button");
    replay.type = "button";
    replay.className = "replay-btn";
    replay.textContent = "🔊 Escuchar";
    replay.addEventListener("click", () => speakText(text));
    meta.appendChild(replay);
  }

  row.appendChild(meta);
  messagesList.appendChild(row);
  messagesList.scrollTop = messagesList.scrollHeight;

  if (speak && role !== "user") {
    speakText(text);
  }
}

async function sendMessage(rawText) {
  const text = rawText.trim();
  if (!text || state.isThinking) return;

  stopSpeaking();
  messageInput.value = "";
  appendMessage("user", text);
  state.history.push({ role: "user", content: text });

  state.isThinking = true;
  sendBtn.disabled = true;
  setStatus("thinking", "Scooby está pensando...");

  let reply = "";
  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: state.history,
        ageGroup: state.ageGroup,
      }),
    });

    if (response.ok) {
      const data = await response.json();
      if (data?.reply) {
        reply = data.reply;
      }
    }
  } catch (_) {
    // Fall back gracefully below
  }

  if (!reply) {
    reply = getLocalFallbackReply(text);
  }

  state.history.push({ role: "assistant", content: reply });
  state.isThinking = false;
  sendBtn.disabled = false;
  setStatus("idle", "Scooby está listo para charlar");

  appendMessage("assistant", reply, { speak: true });
}

// Voice Recognition (Web Speech API)
const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;

if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = "es-ES";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => {
    state.isRecording = true;
    micBtn.classList.add("recording");
    setStatus("recording", "Te estoy escuchando... habla claro");
  };

  recognition.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript;
    if (transcript) {
      messageInput.value = transcript;
      sendMessage(transcript);
    }
  };

  recognition.onerror = () => {
    setStatus("idle", "No pude oírte bien, prueba otra vez o escribe");
  };

  recognition.onend = () => {
    state.isRecording = false;
    micBtn.classList.remove("recording");
    if (!state.isThinking) {
      setStatus("idle", "Scooby está listo para charlar");
    }
  };

  micBtn.addEventListener("click", () => {
    stopSpeaking();
    if (state.isRecording) {
      recognition.stop();
    } else {
      try {
        recognition.start();
      } catch (_) {
        // Ignore if already started
      }
    }
  });
} else {
  micBtn.disabled = true;
  micBtn.title = "Tu navegador no soporta micrófono; usa el chat de texto";
}

// Event listeners
chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  sendMessage(messageInput.value);
});

quickChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    const prompt = chip.getAttribute("data-prompt");
    if (prompt) sendMessage(prompt);
  });
});

ageButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    ageButtons.forEach((b) => {
      b.classList.remove("active");
      b.setAttribute("aria-pressed", "false");
    });
    btn.classList.add("active");
    btn.setAttribute("aria-pressed", "true");
    state.ageGroup = btn.getAttribute("data-age") || "10-12";
  });
});

voiceToggleBtn.addEventListener("click", () => {
  state.voiceEnabled = !state.voiceEnabled;
  voiceToggleBtn.classList.toggle("active", state.voiceEnabled);
  voiceToggleBtn.setAttribute("aria-pressed", String(state.voiceEnabled));
  voiceToggleIcon.textContent = state.voiceEnabled ? "🔊" : "🔇";
  voiceToggleLabel.textContent = state.voiceEnabled ? "Voz ON" : "Voz OFF";
  if (!state.voiceEnabled) stopSpeaking();
});

stopSpeakingBtn.addEventListener("click", stopSpeaking);

clearChatBtn.addEventListener("click", () => {
  stopSpeaking();
  state.history = [];
  messagesList.innerHTML = "";
  showWelcome();
});

function showWelcome() {
  appendMessage(
    "assistant",
    "¡Hola! ¡Guau, qué alegría verte! Soy Scooby, tu Amigo Mentor. Puedes preguntarme dudas de clase, pedirme cuentos, acertijos o simplemente charlar. ¿Por dónde empezamos hoy?"
  );
}

// Preload speech voices & start
if ("speechSynthesis" in window) {
  loadVoices();
  window.speechSynthesis.onvoiceschanged = loadVoices;
}
idleVideo.play().catch(() => {});
showWelcome();
