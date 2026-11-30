import { describe, expect, it } from "vitest";
import { balance, grant, release, reserve, settle } from "./ledger";

const base = () => grant([], 100, "trial:ws1", 1000);
const future = 10_000_000;

describe("usage ledger", () => {
  it("grants trial credits exactly once", () => {
    const e = grant(base(), 100, "trial:ws1");
    expect(balance(e).available).toBe(100);
  });

  it("reserves, then settles actual usage and returns the difference", () => {
    const r = reserve({ entries: base(), expiresAt: future, now: 2000 }, { operation: "realtime_stt", estUnits: 10, idempotencyKey: "take:1" });
    if (!r.ok) throw new Error(r.error);
    expect(balance(r.entries)).toMatchObject({ reserved: 1.5, available: 98.5 });
    const s = settle(r.entries, "take:1", 2);
    if (!s.ok) throw new Error(s.error);
    expect(balance(s.entries)).toMatchObject({ reserved: 0, used: 0.3, available: 99.7 });
  });

  it("never charges more than was reserved", () => {
    const r = reserve({ entries: base(), expiresAt: future, now: 2000 }, { operation: "realtime_stt", estUnits: 1, idempotencyKey: "take:2" });
    if (!r.ok) throw new Error(r.error);
    const s = settle(r.entries, "take:2", 500);
    if (!s.ok) throw new Error(s.error);
    expect(balance(s.entries).used).toBe(0.15);
  });

  it("is idempotent on retries (no double reservation or settlement)", () => {
    const ctx = { entries: base(), expiresAt: future, now: 2000 };
    const a = reserve(ctx, { operation: "script_generation", estUnits: 1, idempotencyKey: "script:1" });
    if (!a.ok) throw new Error(a.error);
    const b = reserve({ ...ctx, entries: a.entries }, { operation: "script_generation", estUnits: 1, idempotencyKey: "script:1" });
    if (!b.ok) throw new Error(b.error);
    expect(b.duplicate).toBe(true);
    expect(b.entries).toHaveLength(2);
    const s1 = settle(b.entries, "script:1", 1);
    if (!s1.ok) throw new Error(s1.error);
    const s2 = settle(s1.entries, "script:1", 1);
    if (!s2.ok) throw new Error(s2.error);
    expect(balance(s2.entries).used).toBe(0.5);
  });

  it("blocks parallel operations that together exceed the balance", () => {
    let entries = grant([], 4, "trial:small");
    const first = reserve({ entries, expiresAt: future, now: 1 }, { operation: "research", estUnits: 1, idempotencyKey: "r:1" });
    if (!first.ok) throw new Error(first.error);
    entries = first.entries;
    const second = reserve({ entries, expiresAt: future, now: 1 }, { operation: "research", estUnits: 1, idempotencyKey: "r:2" });
    expect(second).toEqual({ ok: false, error: "insufficient_credits" });
  });

  it("releases a reservation when the operation fails", () => {
    const r = reserve({ entries: base(), expiresAt: future, now: 2000 }, { operation: "research", estUnits: 1, idempotencyKey: "r:fail" });
    if (!r.ok) throw new Error(r.error);
    const rel = release(r.entries, "r:fail");
    if (!rel.ok) throw new Error(rel.error);
    expect(balance(rel.entries).available).toBe(100);
    expect(settle(rel.entries, "r:fail", 1)).toEqual({ ok: false, error: "already_final" });
  });

  it("blocks new operations after the trial expires", () => {
    const r = reserve({ entries: base(), expiresAt: 5000, now: 5000 }, { operation: "realtime_stt", estUnits: 1, idempotencyKey: "late" });
    expect(r).toEqual({ ok: false, error: "trial_expired" });
  });
});
