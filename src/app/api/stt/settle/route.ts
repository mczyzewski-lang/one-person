import { authed, json } from "@/lib/server/http";
import { settleCredits } from "@/lib/server/workspace";

/** Closes a realtime speech-to-text reservation with the minutes actually used (0 = release). */
export const POST = authed(async (req, user) => {
  const body = (await req.json().catch(() => null)) as { key?: unknown; minutes?: unknown } | null;
  const key = typeof body?.key === "string" ? body.key.slice(0, 100) : "";
  const minutes = Math.min(120, Math.max(0, Number(body?.minutes) || 0));
  const out = await settleCredits(user.id, key, minutes);
  if (!out.ok) return json({ error: out.error }, out.error === "not_found" ? 404 : 409);
  return json({ ledger: out.ledger });
});
