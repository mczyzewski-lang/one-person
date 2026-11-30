import { rateLimit } from "@/lib/server/guard";
import { authed, json } from "@/lib/server/http";
import { getSetting } from "@/lib/server/settings";
import { reserveCredits, settleCredits } from "@/lib/server/workspace";

/**
 * Issues a single-use ElevenLabs token for Scribe v2 Realtime.
 * Requires a signed-in user and reserves credits for the session first; the
 * client settles the actual minutes via /api/stt/settle when the session ends.
 * A reconnect sends the same key: the reservation is reused, not doubled.
 */
export const POST = authed(async (req, user) => {
  const apiKey = await getSetting("ELEVENLABS_API_KEY");
  if (!apiKey) return json({ error: "not_configured" }, 503);
  const limit = rateLimit(req, "stt-token", { perHour: Number(process.env.STT_TOKENS_PER_HOUR ?? 40), dailyCap: Number(process.env.STT_TOKENS_DAILY_CAP ?? 300) });
  if (!limit.ok) return json({ error: limit.reason }, 429);
  const body = (await req.json().catch(() => null)) as { key?: unknown; estMinutes?: unknown; projectId?: unknown } | null;
  const key = typeof body?.key === "string" && /^stt:[\w:-]{8,80}$/.test(body.key) ? body.key : null;
  if (!key) return json({ error: "invalid_key" }, 400);
  const estUnits = Math.min(30, Math.max(1, Number(body?.estMinutes) || 2));
  const held = await reserveCredits(user.id, { operation: "realtime_stt", estUnits, idempotencyKey: key, projectId: typeof body?.projectId === "string" ? body.projectId.slice(0, 80) : undefined });
  if (!held.ok) return json({ error: held.error }, 402);
  if (held.status !== "reserved") return json({ error: "session_closed" }, 409);
  try {
    const res = await fetch("https://api.elevenlabs.io/v1/single-use-token/realtime_scribe", { method: "POST", headers: { "xi-api-key": apiKey }, signal: AbortSignal.timeout(10_000) });
    const data = res.ok ? ((await res.json()) as { token?: string }) : null;
    if (!data?.token) {
      if (!held.duplicate) await settleCredits(user.id, key, 0);
      return json({ error: "provider_error", status: res.status }, 502);
    }
    return json({ token: data.token, ledger: held.ledger });
  } catch {
    if (!held.duplicate) await settleCredits(user.id, key, 0);
    return json({ error: "provider_unreachable" }, 502);
  }
});
