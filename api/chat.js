// POST /api/chat: the site assistant. Answers only from the site and her LinkedIn notes.
import Anthropic from "@anthropic-ai/sdk";
import { loadKnowledge } from "./_lib/knowledge.js";
import { INSTRUCTIONS, BOOKING_TOOL, SERVICES } from "./_lib/prompt.js";

const MODEL = "claude-opus-5-5";
const MAX_TURNS = 20;            // messages of history kept per request
const MAX_CHARS = 1500;          // per message
const RATE = { windowMs: 10 * 60 * 1000, max: 30 }; // per IP, best effort per instance
const ALLOWED_ORIGINS = [/^https:\/\/(www\.)?taiyealuko\.com$/, /^https:\/\/[a-z0-9-]+\.vercel\.app$/, /^http:\/\/localhost(:\d+)?$/];

const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < RATE.windowMs);
  list.push(now);
  hits.set(ip, list);
  return list.length > RATE.max;
}

function cleanHistory(raw) {
  if (!Array.isArray(raw)) return null;
  const msgs = raw
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-MAX_TURNS)
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }));
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") return null;
  // merge accidental repeats so roles alternate
  const out = [];
  for (const m of msgs) {
    if (out.length && out[out.length - 1].role === m.role) out[out.length - 1].content += "\n\n" + m.content;
    else out.push({ ...m });
  }
  return out;
}

const FALLBACK_TEXT =
  "Sorry, I can't help with that here. You can reach Coach T's team directly at raregemscc@gmail.com or 0905 925 0546, or through https://www.taiyealuko.com/contact.";

let client;
export function setClient(c) { client = c; } // for tests

export default async function handler(req, res) {
  const origin = req.headers.origin || "";
  if (origin && !ALLOWED_ORIGINS.some((re) => re.test(origin))) return res.status(403).json({ error: "forbidden" });
  if (req.method !== "POST") return res.status(405).json({ error: "method not allowed" });

  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (rateLimited(ip)) return res.status(429).json({ error: "Too many messages. Please wait a few minutes and try again." });

  const messages = cleanHistory(req.body?.messages);
  if (!messages) return res.status(400).json({ error: "bad request" });

  client ??= new Anthropic(); // reads ANTHROPIC_API_KEY from the environment

  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4096, // replies are a few sentences by design
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [
        { type: "text", text: INSTRUCTIONS },
        { type: "text", text: `<knowledge>\n${loadKnowledge()}\n</knowledge>`, cache_control: { type: "ephemeral" } },
      ],
      tools: [BOOKING_TOOL],
      tool_choice: { type: "auto" },
      messages,
    });

    if (response.stop_reason === "refusal") return res.status(200).json({ reply: FALLBACK_TEXT });

    let reply = response.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
    let booking = null;
    const call = response.content.find((b) => b.type === "tool_use" && b.name === BOOKING_TOOL.name);
    if (call) {
      const i = call.input || {};
      const ok = ["name", "email", "message"].every((k) => typeof i[k] === "string" && i[k].trim()) && SERVICES.includes(i.service);
      if (ok) {
        booking = {
          name: i.name.trim().slice(0, 120),
          email: i.email.trim().slice(0, 200),
          phone: (i.phone || "").trim().slice(0, 40),
          service: i.service,
          message: i.message.trim().slice(0, 1200),
        };
        reply ||= "Here's your request. Check the details, then tap Send. Coach T's team will reply to confirm a time.";
      }
    }
    if (!reply) reply = FALLBACK_TEXT;
    return res.status(200).json({ reply, booking });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) {
      console.error("chat: rate limited", err.message);
      return res.status(503).json({ error: "The assistant is busy right now. Please try again in a moment." });
    }
    if (err instanceof Anthropic.AuthenticationError) {
      console.error("chat: API key missing or invalid");
    } else if (err instanceof Anthropic.APIError) {
      console.error(`chat: API error ${err.status}`, err.message);
    } else {
      console.error("chat: unexpected error", err);
    }
    return res.status(500).json({ error: "The assistant isn't available right now. Please use the contact page." });
  }
}
