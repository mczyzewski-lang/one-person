import "server-only";
import path from "node:path";
import fs from "node:fs";

/**
 * Database access. One small interface, two drivers:
 *  - DATABASE_URL set  → PostgreSQL through `pg` (Supabase, Neon, any Postgres).
 *  - otherwise         → PGlite (PostgreSQL compiled to WASM) stored in `.data/pglite`,
 *                        so the app works locally with zero setup.
 * The same SQL runs on both. Serverless hosts have no persistent disk, so a
 * hosted deployment MUST set DATABASE_URL.
 */
export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Runs `fn` inside one transaction on one connection. */
  tx<T>(fn: (q: Db["query"]) => Promise<T>): Promise<T>;
}

export class DatabaseNotConfigured extends Error {}

const SCHEMA = `
create table if not exists app_users (
  id text primary key,
  email text not null unique,
  name text not null,
  password_hash text not null,
  role text not null default 'user' check (role in ('user','admin')),
  created_at timestamptz not null default now()
);
create table if not exists app_sessions (
  token_hash text primary key,
  user_id text not null references app_users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table if not exists app_workspaces (
  user_id text primary key references app_users(id) on delete cascade,
  doc jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists app_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
create table if not exists app_waitlist (
  email text not null,
  product text not null,
  locale text,
  attribution jsonb,
  created_at timestamptz not null default now(),
  primary key (email, product)
);
`;

async function create(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  let db: Db;
  if (url) {
    const { Pool } = await import("pg");
    // TLS: on by default for remote hosts; off for local and private-network hosts
    // (e.g. Railway's *.railway.internal). DATABASE_SSL=0/1 or ?sslmode= in the URL override it.
    const host = (() => { try { return new URL(url).hostname; } catch { return ""; } })();
    const explicit = process.env.DATABASE_SSL ?? (/sslmode=disable/.test(url) ? "0" : /sslmode=(require|verify)/.test(url) ? "1" : undefined);
    const wantSsl = explicit !== undefined ? explicit === "1" : !/^(localhost|127\.0\.0\.1)$|\.internal$/.test(host);
    const make = (ssl: boolean) => new Pool({ connectionString: url, max: 5, ssl: ssl ? { rejectUnauthorized: false } : undefined });
    let pool = make(wantSsl);
    try {
      await pool.query("select 1");
    } catch (e) {
      // Wrong guess about TLS is the most common first-connection failure: try the other mode once.
      if (explicit !== undefined || !/SSL|ssl|TLS|ECONNRESET|self.signed/.test(String((e as Error).message))) throw e;
      await pool.end().catch(() => {});
      pool = make(!wantSsl);
      await pool.query("select 1");
    }
    db = {
      async query(sql, params) { return (await pool.query(sql, params as unknown[])).rows; },
      async tx(fn) {
        const client = await pool.connect();
        try {
          await client.query("begin");
          const out = await fn(async (sql, params) => (await client.query(sql, params as unknown[])).rows);
          await client.query("commit");
          return out;
        } catch (e) { await client.query("rollback").catch(() => {}); throw e; }
        finally { client.release(); }
      },
    };
  } else {
    if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) throw new DatabaseNotConfigured("DATABASE_URL is required on serverless hosting");
    if (process.env.NODE_ENV === "production") {
      console.warn("[one-person] DATABASE_URL is not set: accounts are stored on this machine's disk and will be LOST on redeploy or restart unless that disk is a persistent volume. Set DATABASE_URL (PostgreSQL), ADMIN_EMAIL and ADMIN_PASSWORD.");
    }
    const dir = path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.LOCAL_DB_DIR ?? ".data/pglite");
    fs.mkdirSync(dir, { recursive: true });
    const { PGlite } = await import("@electric-sql/pglite");
    const pg = new PGlite(dir);
    await pg.waitReady;
    // PGlite has a single connection: serialize transactions so they cannot interleave.
    let chain: Promise<unknown> = Promise.resolve();
    db = {
      async query(sql, params) { return (await pg.query(sql, params as unknown[])).rows as never; },
      tx(fn) {
        const run = chain.then(() => pg.transaction(async (t) => fn(async (sql, params) => (await t.query(sql, params as unknown[])).rows as never)));
        chain = run.catch(() => {});
        return run as never;
      },
    };
  }
  for (const stmt of SCHEMA.split(";").map((s) => s.trim()).filter(Boolean)) await db.query(stmt);
  return db;
}

const g = globalThis as unknown as { __opDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  if (!g.__opDb) {
    g.__opDb = create().then(async (db) => {
      const { ensureAdmin } = await import("./auth");
      await ensureAdmin(db);
      return db;
    });
    g.__opDb.catch(() => { g.__opDb = undefined; });
  }
  return g.__opDb;
}
