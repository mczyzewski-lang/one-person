import "server-only";
import { createHash, randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import { getDb, type Db } from "./db";
import { newWorkspaceDoc } from "./workspace";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
export const SESSION_COOKIE = "op_session";
const SESSION_DAYS = 30;

export interface SessionUser { id: string; email: string; name: string; role: "user" | "admin" }

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltHex, keyHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !keyHex) return false;
  const key = await scrypt(password, Buffer.from(saltHex, "hex"), 64);
  const expected = Buffer.from(keyHex, "hex");
  return key.length === expected.length && timingSafeEqual(key, expected);
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export const normalizeEmail = (e: string) => e.trim().toLowerCase();
export const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 200;

/** Creates a session row and sets the httpOnly cookie. Only the hash of the token is stored. */
export async function startSession(userId: string) {
  const db = await getDb();
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.query("insert into app_sessions (token_hash, user_id, expires_at) values ($1, $2, $3)", [sha(token), userId, expires.toISOString()]);
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && !process.env.INSECURE_COOKIES, path: "/", expires });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await (await getDb()).query("delete from app_sessions where token_hash = $1", [sha(token)]);
  jar.delete(SESSION_COOKIE);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await (await getDb()).query<SessionUser>(
    "select u.id, u.email, u.name, u.role from app_sessions s join app_users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()",
    [sha(token)],
  );
  return rows[0] ?? null;
}

export async function createUser(db: Db, input: { email: string; name: string; password: string; role?: "user" | "admin"; attribution?: unknown }): Promise<SessionUser | null> {
  const id = randomUUID();
  const email = normalizeEmail(input.email);
  const hash = await hashPassword(input.password);
  return db.tx(async (q) => {
    const existing = await q("select 1 from app_users where email = $1", [email]);
    if (existing.length) return null;
    await q("insert into app_users (id, email, name, password_hash, role) values ($1, $2, $3, $4, $5)", [id, email, input.name, hash, input.role ?? "user"]);
    await q("insert into app_workspaces (user_id, doc) values ($1, $2)", [id, JSON.stringify(newWorkspaceDoc({ id, name: input.name, email }, input.attribution))]);
    return { id, email, name: input.name, role: input.role ?? "user" };
  });
}

/**
 * Makes sure an administrator exists.
 *  - ADMIN_EMAIL + ADMIN_PASSWORD set → that account is created (or promoted) as admin.
 *  - Not set, local development database → a random password is generated once
 *    and written to `.data/admin-credentials.txt` (git-ignored).
 *  - Not set on a hosted database → no admin is created; set the variables.
 */
export async function ensureAdmin(db: Db) {
  const email = process.env.ADMIN_EMAIL ? normalizeEmail(process.env.ADMIN_EMAIL) : null;
  const password = process.env.ADMIN_PASSWORD;
  if (email && password) {
    const rows = await db.query<{ id: string }>("select id from app_users where email = $1", [email]);
    if (rows.length) await db.query("update app_users set role = 'admin', password_hash = $2 where id = $1", [rows[0].id, await hashPassword(password)]);
    else await createUser(db, { email, name: "Admin", password, role: "admin" });
    return;
  }
  if (process.env.DATABASE_URL) return;
  const admins = await db.query("select 1 from app_users where role = 'admin' limit 1");
  if (admins.length) return;
  const generated = randomBytes(9).toString("base64url");
  const localEmail = "admin@one-person.ai";
  await createUser(db, { email: localEmail, name: "Admin", password: generated, role: "admin" });
  const file = path.resolve(/* turbopackIgnore: true */ process.cwd(), ".data/admin-credentials.txt");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `Local admin account (generated once)\nemail: ${localEmail}\npassword: ${generated}\n`, { mode: 0o600 });
  console.log(`[one-person] Local admin created. Credentials: ${file}`);
}
