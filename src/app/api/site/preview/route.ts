import { rateLimit } from "@/lib/server/guard";
import { authed, json } from "@/lib/server/http";
import { brandFor, captureScreenshot } from "@/lib/server/screenshot";
import { SiteFetchError, fetchSite, normalizeUrl } from "@/lib/server/site";

/**
 * Reads the user's website for the onboarding preview: page facts (title,
 * description, share image) and a real screenshot taken by a headless browser.
 * Both run in parallel; the screenshot is optional and never blocks the result
 * for more than its own time limit.
 */
export const POST = authed(async (req) => {
  const limit = rateLimit(req, "site-preview", { perHour: 20, dailyCap: 2000 });
  if (!limit.ok) return json({ error: limit.reason }, 429);
  const body = (await req.json().catch(() => null)) as { url?: unknown; language?: unknown } | null;
  const input = typeof body?.url === "string" ? body.url : "";
  const url = normalizeUrl(input);
  try {
    const [s, shot] = await Promise.all([
      fetchSite(input),
      url ? captureScreenshot(url, { acceptLanguage: typeof body?.language === "string" ? body.language.slice(0, 5) : undefined }).catch(() => null) : null,
    ]);
    return json({
      url: s.url, host: s.host, title: s.title, description: s.description, image: s.image, themeColor: s.themeColor,
      screenshot: shot ? `data:image/jpeg;base64,${shot.toString("base64")}` : null,
      brand: url ? brandFor(url) : null,
    });
  } catch (e) {
    if (e instanceof SiteFetchError) return json({ error: "site_unavailable", reason: e.message }, 422);
    throw e;
  }
});
