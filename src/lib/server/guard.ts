import "server-only";

/**
 * INTERIM protection for cost-bearing endpoints while server-side auth
 * (Supabase) is not connected: same-origin only, per-IP rate limit and a
 * global daily cap. Once auth exists these endpoints must additionally
 * require a session and reserve credits in the server-side ledger.
 * In-memory counters are per server instance — good enough for a private
 * test deployment, not for production scale (see docs/AI_USAGE.md).
 */
const perIp = new Map<string, number[]>();
const daily = new Map<string, { day: string; count: number }>();

export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host) return false;
  try { return new URL(origin).host === host; } catch { return false; }
}

export function rateLimit(req: Request, bucket: string, opts: { perHour: number; dailyCap: number }): { ok: true } | { ok: false; reason: "rate_limited" | "daily_cap" } {
  const ip = (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim();
  const now = Date.now();
  const key = `${bucket}:${ip}`;
  const hits = (perIp.get(key) ?? []).filter((t) => now - t < 3_600_000);
  if (hits.length >= opts.perHour) return { ok: false, reason: "rate_limited" };
  const day = new Date(now).toISOString().slice(0, 10);
  const d = daily.get(bucket);
  const count = d && d.day === day ? d.count : 0;
  if (count >= opts.dailyCap) return { ok: false, reason: "daily_cap" };
  hits.push(now);
  perIp.set(key, hits);
  daily.set(bucket, { day, count: count + 1 });
  if (perIp.size > 5000) perIp.clear();
  return { ok: true };
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
