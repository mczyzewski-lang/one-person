import { json, rateLimit, sameOrigin } from "@/lib/server/guard";
import { captureScreenshot } from "@/lib/server/screenshot";
import { normalizeUrl } from "@/lib/server/site";

/**
 * Public screenshot of a website for the landing-page preview (no account yet).
 * No provider cost, but it uses server CPU, so it is tightly limited: same-origin
 * only, a few per IP per hour, a global daily cap, one capture at a time, and
 * results are cached for ten minutes (onboarding then reuses the same picture).
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  const body = (await req.json().catch(() => null)) as { url?: unknown } | null;
  const url = normalizeUrl(typeof body?.url === "string" ? body.url : "");
  if (!url || !url.hostname.includes(".")) return json({ error: "invalid_url" }, 400);
  url.hash = "";
  const limit = rateLimit(req, "public-screenshot", { perHour: 8, dailyCap: 1500 });
  if (!limit.ok) return json({ error: limit.reason }, 429);
  const shot = await captureScreenshot(url).catch(() => null);
  if (!shot) return json({ error: "unavailable" }, 422);
  return new Response(new Uint8Array(shot), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=600" } });
}
