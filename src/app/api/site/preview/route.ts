import { rateLimit } from "@/lib/server/guard";
import { authed, json } from "@/lib/server/http";
import { SiteFetchError, fetchSite } from "@/lib/server/site";

/** Fetches the user's website and returns what is needed for the preview card (no page text). */
export const POST = authed(async (req) => {
  const limit = rateLimit(req, "site-preview", { perHour: 30, dailyCap: 3000 });
  if (!limit.ok) return json({ error: limit.reason }, 429);
  const body = (await req.json().catch(() => null)) as { url?: unknown } | null;
  try {
    const s = await fetchSite(typeof body?.url === "string" ? body.url : "");
    return json({ url: s.url, host: s.host, title: s.title, description: s.description, image: s.image, themeColor: s.themeColor, words: s.text.split(/\s+/).length });
  } catch (e) {
    if (e instanceof SiteFetchError) return json({ error: "site_unavailable", reason: e.message }, 422);
    throw e;
  }
});
