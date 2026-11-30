/**
 * Central Usage Ledger — pure logic.
 *
 * The same reserve → settle / release protocol is implemented in SQL
 * (supabase/migrations) for production. This module backs the demo workspace
 * and documents the invariants with tests:
 *  - credits are reserved BEFORE a costly operation starts;
 *  - settlement charges actual usage (never more than reserved + tolerance);
 *  - every entry has an idempotency key, so retries never double-charge;
 *  - an expired trial or an empty balance blocks new operations.
 */
import { operationPricing, type OperationType } from "./pricing";

export type LedgerStatus = "granted" | "reserved" | "settled" | "released";

export interface LedgerEntry {
  id: string;
  idempotencyKey: string;
  operation: OperationType;
  provider: string;
  model: string;
  units: number;
  estProviderCostUsd: number;
  actualProviderCostUsd: number | null;
  /** Positive = credits added, negative = credits consumed/held. */
  credits: number;
  status: LedgerStatus;
  projectId: string | null;
  ts: number;
}

export interface LedgerContext {
  entries: LedgerEntry[];
  /** Epoch ms when trial credits expire; null for paid balances. */
  expiresAt: number | null;
  now?: number;
}

export type LedgerError = "insufficient_credits" | "trial_expired" | "not_found" | "already_final";

export type LedgerResult =
  | { ok: true; entries: LedgerEntry[]; entry: LedgerEntry; duplicate: boolean }
  | { ok: false; error: LedgerError };

const round = (n: number) => Math.round(n * 1000) / 1000;

export function balance(entries: LedgerEntry[]) {
  let granted = 0, used = 0, reserved = 0;
  for (const e of entries) {
    if (e.status === "granted") granted += e.credits;
    else if (e.status === "settled") used += -e.credits;
    else if (e.status === "reserved") reserved += -e.credits;
  }
  return { granted: round(granted), used: round(used), reserved: round(reserved), available: round(granted - used - reserved) };
}

export function grant(entries: LedgerEntry[], credits: number, idempotencyKey: string, now = Date.now()): LedgerEntry[] {
  if (entries.some((e) => e.idempotencyKey === idempotencyKey)) return entries;
  return [...entries, {
    id: idempotencyKey, idempotencyKey, operation: "trial_grant", provider: "oneperson", model: "-", units: 1,
    estProviderCostUsd: 0, actualProviderCostUsd: 0, credits, status: "granted", projectId: null, ts: now,
  }];
}

export function reserve(
  ctx: LedgerContext,
  req: { operation: keyof typeof operationPricing; estUnits: number; idempotencyKey: string; projectId?: string },
): LedgerResult {
  const now = ctx.now ?? Date.now();
  const existing = ctx.entries.find((e) => e.idempotencyKey === req.idempotencyKey);
  if (existing) return { ok: true, entries: ctx.entries, entry: existing, duplicate: true };
  if (ctx.expiresAt !== null && now >= ctx.expiresAt) return { ok: false, error: "trial_expired" };
  const price = operationPricing[req.operation];
  const credits = round(price.creditsPerUnit * req.estUnits);
  if (balance(ctx.entries).available < credits) return { ok: false, error: "insufficient_credits" };
  const entry: LedgerEntry = {
    id: req.idempotencyKey, idempotencyKey: req.idempotencyKey, operation: req.operation,
    provider: price.provider, model: price.model, units: req.estUnits,
    estProviderCostUsd: round(price.estProviderCostUsdPerUnit * req.estUnits), actualProviderCostUsd: null,
    credits: -credits, status: "reserved", projectId: req.projectId ?? null, ts: now,
  };
  return { ok: true, entries: [...ctx.entries, entry], entry, duplicate: false };
}

/** Settles a reservation with actual usage. Charges at most the reserved amount. */
export function settle(entries: LedgerEntry[], idempotencyKey: string, actualUnits: number, actualProviderCostUsd: number | null = null): LedgerResult {
  const entry = entries.find((e) => e.idempotencyKey === idempotencyKey);
  if (!entry) return { ok: false, error: "not_found" };
  if (entry.status === "settled") return { ok: true, entries, entry, duplicate: true };
  if (entry.status !== "reserved") return { ok: false, error: "already_final" };
  const price = operationPricing[entry.operation as keyof typeof operationPricing];
  const credits = Math.min(-entry.credits, round(price.creditsPerUnit * actualUnits));
  const settled: LedgerEntry = {
    ...entry, units: actualUnits, credits: -credits, status: "settled",
    estProviderCostUsd: round(price.estProviderCostUsdPerUnit * actualUnits), actualProviderCostUsd,
  };
  return { ok: true, entries: entries.map((e) => (e === entry ? settled : e)), entry: settled, duplicate: false };
}

/** Releases a reservation after a failed operation: nothing is charged. */
export function release(entries: LedgerEntry[], idempotencyKey: string): LedgerResult {
  const entry = entries.find((e) => e.idempotencyKey === idempotencyKey);
  if (!entry) return { ok: false, error: "not_found" };
  if (entry.status === "released") return { ok: true, entries, entry, duplicate: true };
  if (entry.status !== "reserved") return { ok: false, error: "already_final" };
  const released: LedgerEntry = { ...entry, credits: 0, status: "released" };
  return { ok: true, entries: entries.map((e) => (e === entry ? released : e)), entry: released, duplicate: false };
}
