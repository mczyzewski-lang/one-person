import { authed, json } from "@/lib/server/http";
import { applyClientPatch, mutateWorkspace } from "@/lib/server/workspace";

/** Saves the user-editable parts of the workspace. Ledger, trial and identity are ignored if sent. */
export const PUT = authed(async (req, user) => {
  const patch = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!patch || typeof patch !== "object") return json({ error: "invalid_body" }, 400);
  const ok = await mutateWorkspace(user.id, (ws) => ({ ws: applyClientPatch(ws, patch), result: true }));
  return ok ? json({ ok: true }) : json({ error: "no_workspace" }, 404);
});
