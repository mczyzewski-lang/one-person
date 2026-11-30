import { authed, json } from "@/lib/server/http";
import { getSocialProvider } from "@/lib/social/upload-post";

/** Connected social accounts of the signed-in user. `configured: false` when publishing is not set up. */
export const GET = authed(async (_req, user) => {
  const provider = await getSocialProvider();
  if (!provider) return json({ configured: false, accounts: [] });
  try {
    return json({ configured: true, accounts: await provider.listAccounts(user.id) });
  } catch {
    return json({ configured: true, accounts: [], error: "provider_error" }, 502);
  }
});
