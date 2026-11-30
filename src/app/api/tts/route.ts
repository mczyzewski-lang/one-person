import { randomUUID } from "node:crypto";
import { rateLimit } from "@/lib/server/guard";
import { authed, json } from "@/lib/server/http";
import { getSetting } from "@/lib/server/settings";
import { reserveCredits, settleCredits } from "@/lib/server/workspace";

/**
 * AI interviewer voice for Question + Answer videos (ElevenLabs Text-to-Speech).
 * Separate from speech-to-text on purpose: different model, voice library and cost line.
 * STATUS: request shape written from the public API reference as remembered;
 * NOT verified against the live API (no key in the build environment).
 */
export const POST = authed(async (req, user) => {
  const apiKey = await getSetting("ELEVENLABS_API_KEY");
  const voiceId = await getSetting("ELEVENLABS_TTS_VOICE_ID");
  if (!apiKey || !voiceId) return json({ error: "not_configured" }, 503);
  const limit = rateLimit(req, "tts", { perHour: 30, dailyCap: 300 });
  if (!limit.ok) return json({ error: limit.reason }, 429);
  const body = (await req.json().catch(() => null)) as { text?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text || text.length > 300) return json({ error: "invalid_text" }, 400);
  const key = `tts:${randomUUID()}`;
  const held = await reserveCredits(user.id, { operation: "tts_question", estUnits: 1, idempotencyKey: key });
  if (!held.ok) return json({ error: held.error }, 402);
  try {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ text, model_id: process.env.ELEVENLABS_TTS_MODEL_ID ?? "eleven_multilingual_v2" }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok || !res.body) { await settleCredits(user.id, key, 0); return json({ error: "provider_error", status: res.status }, 502); }
    await settleCredits(user.id, key, 1);
    return new Response(res.body, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
  } catch {
    await settleCredits(user.id, key, 0);
    return json({ error: "provider_unreachable" }, 502);
  }
});
