import { hashPassword, normalizeEmail, startSession, verifyPassword } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { rateLimit } from "@/lib/server/guard";
import { json, route } from "@/lib/server/http";
import { loadWorkspace } from "@/lib/server/workspace";

export const POST = route({ auth: "none" }, async (req) => {
  const limit = rateLimit(req, "login", { perHour: 30, dailyCap: 5000 });
  if (!limit.ok) return json({ error: limit.reason }, 429);
  const body = (await req.json().catch(() => null)) as { email?: unknown; password?: unknown } | null;
  const email = typeof body?.email === "string" ? normalizeEmail(body.email) : "";
  const password = typeof body?.password === "string" ? body.password.slice(0, 200) : "";
  const rows = await (await getDb()).query<{ id: string; email: string; name: string; role: "user" | "admin"; password_hash: string }>(
    "select id, email, name, role, password_hash from app_users where email = $1", [email]);
  const row = rows[0];
  // Hash even when the account does not exist, so timing does not reveal which emails are registered.
  const ok = row ? await verifyPassword(password, row.password_hash) : (await hashPassword(password), false);
  if (!row || !ok) return json({ error: "invalid_credentials" }, 401);
  await startSession(row.id);
  return json({ user: { id: row.id, email: row.email, name: row.name, role: row.role }, workspace: await loadWorkspace(row.id) });
});
