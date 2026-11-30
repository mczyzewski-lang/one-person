import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDb } from "./db";

/**
 * Integration settings an administrator can enter in the admin panel.
 * Lookup order: environment variable first, then the value saved in the database.
 * Saved values are encrypted (AES-256-GCM). The encryption key never lives in
 * the database: it is derived from APP_SECRET, or from DATABASE_URL, or — for a
 * local database — from a random file in `.data/`. A copy of the database alone
 * therefore does not reveal the keys.
 */
export const SETTING_NAMES = ["ELEVENLABS_API_KEY", "OPENAI_API_KEY", "UPLOAD_POST_API_KEY", "OPENAI_MODEL", "ELEVENLABS_TTS_VOICE_ID"] as const;
export type SettingName = (typeof SETTING_NAMES)[number];
const SECRET_NAMES: SettingName[] = ["ELEVENLABS_API_KEY", "OPENAI_API_KEY", "UPLOAD_POST_API_KEY"];

function encryptionKey(): Buffer {
  let secret = process.env.APP_SECRET ?? process.env.DATABASE_URL;
  if (!secret) {
    const file = path.resolve(/* turbopackIgnore: true */ process.cwd(), ".data/settings.key");
    if (!fs.existsSync(file)) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, randomBytes(32).toString("hex"), { mode: 0o600 });
    }
    secret = fs.readFileSync(file, "utf8");
  }
  return createHash("sha256").update(`one-person:settings:${secret}`).digest();
}

function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `v1.${iv.toString("base64url")}.${c.getAuthTag().toString("base64url")}.${data.toString("base64url")}`;
}

function open(sealed: string): string | null {
  try {
    const [v, iv, tag, data] = sealed.split(".");
    if (v !== "v1") return null;
    const d = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(data, "base64url")), d.final()]).toString("utf8");
  } catch {
    return null; // encryption secret changed: the value must be entered again
  }
}

// Route handlers and pages are bundled separately, so the cache lives on globalThis.
const g = globalThis as unknown as { __opSettings?: { at: number; values: Map<string, string> } | null };

async function stored(fresh = false): Promise<Map<string, string>> {
  const cache = g.__opSettings;
  if (!fresh && cache && Date.now() - cache.at < 15_000) return cache.values;
  const rows = await (await getDb()).query<{ key: string; value: string }>("select key, value from app_settings");
  const values = new Map<string, string>();
  for (const r of rows) { const v = open(r.value); if (v) values.set(r.key, v); }
  g.__opSettings = { at: Date.now(), values };
  return values;
}

/** Returns the effective value of a setting, or undefined. */
export async function getSetting(name: SettingName): Promise<string | undefined> {
  const env = process.env[name];
  if (env) return env;
  try { return (await stored()).get(name); } catch { return undefined; }
}

export async function saveSetting(name: SettingName, value: string | null) {
  const db = await getDb();
  if (value) {
    await db.query("insert into app_settings (key, value, updated_at) values ($1, $2, now()) on conflict (key) do update set value = excluded.value, updated_at = now()", [name, seal(value)]);
  } else {
    await db.query("delete from app_settings where key = $1", [name]);
  }
  g.__opSettings = null;
}

export interface SettingStatus { name: SettingName; source: "env" | "panel" | "none"; hint: string | null; secret: boolean }

/** Status for the admin panel. Secret values are never returned — only where they come from and their last 4 characters. */
export async function settingStatuses(): Promise<SettingStatus[]> {
  const db = await stored(true).catch(() => new Map<string, string>());
  return SETTING_NAMES.map((name) => {
    const secret = SECRET_NAMES.includes(name);
    const env = process.env[name];
    const value = env || db.get(name);
    return { name, secret, source: env ? "env" : value ? "panel" : "none", hint: value ? (secret ? `••••${value.slice(-4)}` : value) : null };
  });
}
