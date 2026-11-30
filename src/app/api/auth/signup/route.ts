import { createUser, startSession, validEmail } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { rateLimit } from "@/lib/server/guard";
import { json, route } from "@/lib/server/http";
import { loadWorkspace } from "@/lib/server/workspace";

export const POST = route({ auth: "none" }, async (req) => {
  const limit = rateLimit(req, "signup", { perHour: 10, dailyCap: 2000 });
  if (!limit.ok) return json({ error: limit.reason }, 429);
  const body = (await req.json().catch(() => null)) as { name?: unknown; email?: unknown; password?: unknown; attribution?: unknown } | null;
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 120) : "";
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!name) return json({ error: "invalid_name" }, 400);
  if (!validEmail(email)) return json({ error: "invalid_email" }, 400);
  if (password.length < 8 || password.length > 200) return json({ error: "invalid_password" }, 400);
  const user = await createUser(await getDb(), { name, email, password, attribution: body?.attribution });
  if (!user) return json({ error: "email_taken" }, 409);
  await startSession(user.id);
  return json({ user, workspace: await loadWorkspace(user.id) });
});
