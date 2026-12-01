import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import "dotenv/config";

const app = express();
const PORT = process.env.PORT || 3000;

if (!process.env.GEMINI_API_KEY) {
  console.error("Falta GEMINI_API_KEY en las variables de entorno.");
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "30kb" }));
app.use(express.static("public"));

app.use("/api/", rateLimit({
  windowMs: 60 * 1000,
  limit: 15,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Has enviado muchos mensajes. Espera un minuto e inténtalo de nuevo." }
}));

app.post("/api/chat", async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({ error: "El administrador aún no ha configurado la API." });
    }

    const messages = req.body?.messages;
    if (!Array.isArray(messages) || messages.length === 0 || messages.length > 20) {
      return res.status(400).json({ error: "Conversación no válida." });
    }

    const contents = [];
    for (const item of messages) {
      if (!item || !["user", "model"].includes(item.role) || typeof item.text !== "string") continue;
      const text = item.text.trim().slice(0, 4000);
      if (text) contents.push({ role: item.role, parts: [{ text }] });
    }
    if (!contents.length || contents[contents.length - 1].role !== "user") {
      return res.status(400).json({ error: "Escribe un mensaje para continuar." });
    }

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY
        },
        body: JSON.stringify({
          system_instruction: {
            parts: [{
              text: "Tu nombre es Trochez AI. Hablas español de forma amigable, divertida, respetuosa y cariñosa, sin fingir ser humano. Ayudas con claridad y honestidad. Si no sabes algo, lo dices. No afirmes que estás conectado a WhatsApp si no lo estás."
            }]
          },
          contents,
          generationConfig: { temperature: 0.8, maxOutputTokens: 700 }
        })
      }
    );

    const data = await response.json();
    if (!response.ok) {
      console.error("Gemini API error:", response.status, data?.error?.message || "sin detalle");
      return res.status(502).json({ error: "No pude comunicarme con la IA. Revisa la configuración de la API." });
    }

    const answer = data?.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!answer) return res.status(502).json({ error: "La IA no devolvió una respuesta. Inténtalo otra vez." });
    res.json({ reply: answer });
  } catch (error) {
    console.error("Error del servidor:", error.message);
    res.status(500).json({ error: "Ocurrió un problema. Inténtalo de nuevo." });
  }
});

app.listen(PORT, () => console.log(`Trochez AI activo en el puerto ${PORT}`));
