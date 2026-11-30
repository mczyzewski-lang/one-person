import { authed, json } from "@/lib/server/http";
import { getSocialProvider } from "@/lib/social/upload-post";

/** Platform numbers for the user's connected accounts, as the provider reports them (not normalized). */
export const GET = authed(async (_req, user) => {
  const provider = await getSocialProvider();
  if (!provider) return json({ available: false, platforms: {} });
  try {
    const accounts = (await provider.listAccounts(user.id)).filter((a) => a.connected).map((a) => a.platform);
    if (!accounts.length) return json({ available: true, platforms: {} });
    const raw = await provider.analytics(user.id, accounts);
    // Keep only flat numeric metrics per platform: enough to display, nothing sensitive.
    const platforms: Record<string, Record<string, number>> = {};
    for (const [name, value] of Object.entries(raw)) {
      if (!accounts.includes(name as never) || !value || typeof value !== "object") continue;
      const nums = Object.entries(value as Record<string, unknown>).filter(([, v]) => typeof v === "number").slice(0, 8) as [string, number][];
      if (nums.length) platforms[name] = Object.fromEntries(nums);
    }
    return json({ available: true, platforms });
  } catch {
    return json({ available: true, platforms: {}, error: "provider_error" });
  }
});
