"use client";
import { applyServerLedger } from "@/lib/store/workspace";

/** Tells the server how many minutes a realtime session used (0 releases the reservation). */
export async function settleStt(key: string, minutes: number) {
  try {
    const res = await fetch("/api/stt/settle", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key, minutes }) });
    if (res.ok) applyServerLedger(((await res.json()) as { ledger?: never }).ledger);
  } catch {}
}
