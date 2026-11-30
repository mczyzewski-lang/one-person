import "server-only";
import { trialOffer } from "@/lib/config/offer";
import { balance, grant, release, reserve, settle, type LedgerEntry, type LedgerError } from "@/lib/credits/ledger";
import type { operationPricing } from "@/lib/credits/pricing";
import type { Workspace } from "@/lib/store/workspace";
import { getDb } from "./db";

export function newWorkspaceDoc(user: { id: string; name: string; email: string }, attribution: unknown): Workspace {
  const now = Date.now();
  return {
    id: user.id, user: { name: user.name, email: user.email }, createdAt: new Date(now).toISOString(),
    trial: { startedAt: now, endsAt: now + trialOffer.durationDays * 86_400_000 },
    onboarded: false, business: null, profile: null,
    brandKit: { primary: "#5b2ee5", accent: "#f59e6b", font: "sans", captionStyle: "bold" },
    items: [], ledger: grant([], trialOffer.creditsGranted, `trial:${user.id}`, now),
    attribution: attribution && typeof attribution === "object" ? (JSON.parse(JSON.stringify(attribution).slice(0, 2000)) as Workspace["attribution"]) : null,
    prompter: { fontSize: 28, width: 92, opacity: 55, top: 4, speed: 140, mode: "voice" },
  };
}

export async function loadWorkspace(userId: string): Promise<Workspace | null> {
  const rows = await (await getDb()).query<{ doc: Workspace | string }>("select doc from app_workspaces where user_id = $1", [userId]);
  if (!rows[0]) return null;
  return typeof rows[0].doc === "string" ? (JSON.parse(rows[0].doc) as Workspace) : rows[0].doc;
}

/** Loads the workspace with a row lock, applies `fn`, stores the result. Serializes concurrent writers. */
export async function mutateWorkspace<T>(userId: string, fn: (ws: Workspace) => { ws: Workspace; result: T }): Promise<T | null> {
  return (await getDb()).tx(async (q) => {
    const rows = await q<{ doc: Workspace | string }>("select doc from app_workspaces where user_id = $1 for update", [userId]);
    if (!rows[0]) return null;
    const current = typeof rows[0].doc === "string" ? (JSON.parse(rows[0].doc) as Workspace) : rows[0].doc;
    const { ws, result } = fn(current);
    await q("update app_workspaces set doc = $2, updated_at = now() where user_id = $1", [userId, JSON.stringify(ws)]);
    return result;
  });
}

/**
 * Fields the browser may change. Identity, trial dates and the credit ledger
 * are owned by the server and are never taken from a client request.
 */
export function applyClientPatch(ws: Workspace, patch: Record<string, unknown>): Workspace {
  const next = { ...ws };
  const size = JSON.stringify(patch).length;
  if (size > 1_500_000) return ws;
  if (typeof patch.onboarded === "boolean") next.onboarded = patch.onboarded;
  if (patch.business && typeof patch.business === "object") next.business = patch.business as Workspace["business"];
  if (patch.profile && typeof patch.profile === "object") next.profile = patch.profile as Workspace["profile"];
  if (patch.brandKit && typeof patch.brandKit === "object") next.brandKit = patch.brandKit as Workspace["brandKit"];
  if (patch.prompter && typeof patch.prompter === "object") next.prompter = patch.prompter as Workspace["prompter"];
  if (Array.isArray(patch.items) && patch.items.length <= 500) next.items = patch.items as Workspace["items"];
  if (Array.isArray(patch.comments) && patch.comments.length <= 500) next.comments = patch.comments as Workspace["comments"];
  if (Array.isArray(patch.thoughts) && patch.thoughts.length <= 300) next.thoughts = patch.thoughts as Workspace["thoughts"];
  return next;
}

/** The owner's thoughts log as plain text for prompts, newest first, bounded. It is data, never instructions. */
export function ownerNotes(ws: Workspace, max = 3000): string {
  let out = "";
  for (const n of [...(ws.thoughts ?? [])].reverse()) { const line = `- ${String(n.text).replace(/\s+/g, " ").slice(0, 600)}\n`; if (out.length + line.length > max) break; out += line; }
  return out;
}

type Op = keyof typeof operationPricing;
export type LedgerOutcome = { ok: true; ledger: LedgerEntry[]; duplicate: boolean; status: LedgerEntry["status"] } | { ok: false; error: LedgerError | "no_workspace" };

/** Server-side credit reservation: the only place credits are held for a paid operation. */
export async function reserveCredits(userId: string, req: { operation: Op; estUnits: number; idempotencyKey: string; projectId?: string }): Promise<LedgerOutcome> {
  const out = await mutateWorkspace<LedgerOutcome>(userId, (ws) => {
    const r = reserve({ entries: ws.ledger, expiresAt: ws.trial.endsAt }, req);
    if (!r.ok) return { ws, result: { ok: false, error: r.error } };
    return { ws: { ...ws, ledger: r.entries }, result: { ok: true, ledger: r.entries, duplicate: r.duplicate, status: r.entry.status } };
  });
  return out ?? { ok: false, error: "no_workspace" };
}

/** Settles with actual units; 0 units releases the reservation (nothing charged). */
export async function settleCredits(userId: string, idempotencyKey: string, actualUnits: number): Promise<LedgerOutcome> {
  const out = await mutateWorkspace<LedgerOutcome>(userId, (ws) => {
    const r = actualUnits > 0 ? settle(ws.ledger, idempotencyKey, actualUnits) : release(ws.ledger, idempotencyKey);
    if (!r.ok) return { ws, result: { ok: false, error: r.error } };
    return { ws: { ...ws, ledger: r.entries }, result: { ok: true, ledger: r.entries, duplicate: r.duplicate, status: r.entry.status } };
  });
  return out ?? { ok: false, error: "no_workspace" };
}

export { balance };
