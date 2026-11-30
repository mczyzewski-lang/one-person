import { validEmail, normalizeEmail } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { rateLimit } from "@/lib/server/guard";
import { json, route } from "@/lib/server/http";

export const POST = route({ auth: "none" }, async (req) => {
  const limit = rateLimit(req, "waitlist", { perHour: 10, dailyCap: 5000 });
  if (!limit.ok) return json({ error: limit.reason }, 429);
  const body = (await req.json().catch(() => null)) as { email?: unknown; product?: unknown; locale?: unknown; attribution?: unknown } | null;
  const email = typeof body?.email === "string" ? normalizeEmail(body.email) : "";
  const product = typeof body?.product === "string" && /^[a-z]{2,20}$/.test(body.product) ? body.product : "";
  if (!validEmail(email) || !product) return json({ error: "invalid" }, 400);
  await (await getDb()).query(
    "insert into app_waitlist (email, product, locale, attribution) values ($1, $2, $3, $4) on conflict (email, product) do nothing",
    [email, product, typeof body?.locale === "string" ? body.locale.slice(0, 5) : null, JSON.stringify(body?.attribution ?? null).slice(0, 2000)],
  );
  return json({ ok: true });
});
