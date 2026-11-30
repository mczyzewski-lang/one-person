import { endSession } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { authed, json } from "@/lib/server/http";
import { loadWorkspace } from "@/lib/server/workspace";

export const GET = authed(async (_req, user) => json({ user, workspace: await loadWorkspace(user.id) }));

/** Deletes the account with its workspace and sessions (cascade). */
export const DELETE = authed(async (_req, user) => {
  await endSession();
  await (await getDb()).query("delete from app_users where id = $1", [user.id]);
  return json({ ok: true });
});
