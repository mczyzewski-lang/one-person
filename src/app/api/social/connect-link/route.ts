import { rateLimit } from "@/lib/server/guard";
import { authed, json } from "@/lib/server/http";
import { locales } from "@/i18n/routing";
import { UploadPostError, getSocialProvider } from "@/lib/social/upload-post";

/**
 * Creates the user's publishing profile (once) and returns the hosted page
 * where they connect their social accounts. The link belongs to this user only.
 */
export const POST = authed(async (req, user) => {
  const provider = await getSocialProvider();
  if (!provider) return json({ error: "not_configured" }, 503);
  const limit = rateLimit(req, "connect-link", { perHour: 20, dailyCap: 2000 });
  if (!limit.ok) return json({ error: limit.reason }, 429);
  const body = (await req.json().catch(() => null)) as { locale?: unknown; title?: unknown; buttonText?: unknown } | null;
  const locale = locales.find((l) => l === body?.locale) ?? "en";
  const origin = req.headers.get("origin") ?? "";
  try {
    const link = await provider.createConnectLink(user.id, {
      redirectUrl: `${origin}/${locale}/social-connected`,
      platforms: ["youtube", "instagram", "tiktok", "facebook", "linkedin"],
      language: locale, displayName: user.name, logoUrl: `${origin}/logo.png`,
      title: typeof body?.title === "string" ? body.title.slice(0, 80) : undefined,
      buttonText: typeof body?.buttonText === "string" ? body.buttonText.slice(0, 40) : undefined,
    });
    return json({ url: link.url });
  } catch (e) {
    if (e instanceof UploadPostError) {
      console.error("[upload-post]", e.status, e.message);
      // The provider answers 403 for several reasons (profile limit of the plan, a feature the plan lacks). Admins see its own words.
      return json({ error: e.status === 403 ? "profile_limit" : e.status === 401 ? "invalid_key" : "provider_error", ...(user.role === "admin" ? { detail: `${e.status}: ${e.message}`.slice(0, 300) } : {}) }, 502);
    }
    throw e;
  }
});
