
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: "draft-7",
    legacyHeaders: false
  })
);

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.OPENAI_API_KEY;
const MODEL = process.env.OPENAI_MODEL || "gpt-5.5";

app.get("/", (req, res) => {
  res.json({
    name: "Nova AI Backend",
    status: "running"
  });
});

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.post("/api/chat", async (req, res) => {
  try {
    const {
      message,
      conversationId,
      personality,
      language,
      notes
    } = req.body || {};

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        error: "پیام خالی است."
      });
    }

    if (message.length > 12000) {
      return res.status(400).json({
        error: "پیام بیش از حد طولانی است."
      });
    }

    if (!API_KEY) {
      return res.status(503).json({
        error: "کلید هوش مصنوعی روی سرور تنظیم نشده است."
      });
    }

    const safePersonality =
      typeof personality === "string"
        ? personality.slice(0, 300)
        : "friendly";

    const safeLanguage =
      typeof language === "string"
        ? language.slice(0, 80)
        : "Persian";

    const safeNotes = Array.isArray(notes)
      ? notes
          .filter(item => typeof item === "string")
          .slice(0, 20)
          .join("\n")
          .slice(0, 3000)
      : "";

    const instructions = `
You are Nova, a helpful personal AI assistant.
Personality: ${safePersonality}
Preferred language: ${safeLanguage}

Be friendly, clear, and honest.
Never claim to have performed an action you did not perform.
If you do not know something, say so.

User notes for context:
${safeNotes || "No notes provided."}
`;

    const response = await fetch(
      "https://api.openai.com/v1/responses",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${API_KEY}`
        },
        body: JSON.stringify({
          model: MODEL,
          instructions,
          input: message.trim(),
          max_output_tokens: 1200
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("AI provider error:", data);
      return res.status(502).json({
        error: "ارتباط با سرویس هوش مصنوعی ناموفق بود."
      });
    }

    let reply = data.output_text || "";

    if (!reply && Array.isArray(data.output)) {
      reply = data.output
        .flatMap(item => item.content || [])
        .filter(item => item.type === "output_text")
        .map(item => item.text)
        .join("\n");
    }

    if (!reply) {
      return res.status(502).json({
        error: "پاسخ معتبری از هوش مصنوعی دریافت نشد."
      });
    }

    return res.json({
      reply,
      conversationId: conversationId || null
    });

  } catch (error) {
    console.error("Server error:", error.message);

    return res.status(500).json({
      error: "خطای داخلی سرور Nova رخ داد."
    });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Nova backend running on port ${PORT}`);
});
