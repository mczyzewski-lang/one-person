import { json, rateLimit, sameOrigin } from "@/lib/server/guard";

/**
 * Issues a single-use ElevenLabs token for Scribe v2 Realtime.
 * The API key stays on the server. Tokens expire after 15 minutes and are
 * consumed on first use (per the ElevenLabs SDK type docs).
 */
export async function POST(req: Request) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) return json({ error: "not_configured" }, 503);
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  const limit = rateLimit(req, "stt-token", { perHour: Number(process.env.STT_TOKENS_PER_HOUR ?? 40), dailyCap: Number(process.env.STT_TOKENS_DAILY_CAP ?? 300) });
  if (!limit.ok) return json({ error: limit.reason }, 429);
  try {
    const res = await fetch("https://api.elevenlabs.io/v1/single-use-token/realtime_scribe", {
      method: "POST", headers: { "xi-api-key": apiKey }, signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return json({ error: "provider_error", status: res.status }, 502);
    const data = (await res.json()) as { token?: string };
    if (!data.token) return json({ error: "provider_error" }, 502);
    return json({ token: data.token });
  } catch {
    return json({ error: "provider_unreachable" }, 502);
  }
}
