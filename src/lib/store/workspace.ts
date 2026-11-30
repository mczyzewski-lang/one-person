"use client";
/**
 * DEMO workspace store.
 *
 * Until Supabase (auth + Postgres + RLS) is connected, a workspace lives in
 * this browser only: metadata in localStorage, recordings in IndexedDB.
 * The shapes mirror the production tables (supabase/migrations) so the
 * components can move to server data without redesign.
 */
import { useCallback, useSyncExternalStore } from "react";
import { trialOffer } from "@/lib/config/offer";
import { grant, type LedgerEntry } from "@/lib/credits/ledger";
import { getAttribution, type Attribution } from "@/lib/analytics/events";
import type { Locale } from "@/i18n/routing";

export type ContentStatus =
  | "idea" | "scriptReady" | "readyToRecord" | "recorded" | "aiEditing" | "readyForReview" | "approved"
  | "readyToPublish" | "scheduled" | "published" | "processing" | "failed" | "retryRequired" | "partiallyPublished";

export type ContentFormat = "hook" | "qa";
export type PrompterMode = "voice" | "constant" | "manual";

export interface TakeMeta {
  id: string;
  createdAt: string;
  durationMs: number;
  mimeType: string;
  sizeBytes: number;
  mode: PrompterMode;
  sttProvider: "elevenlabs" | "browser" | null;
  /** Script alignment metadata for the future editing pipeline. */
  alignment: { events: number; reachedWord: number; totalWords: number; reconnects: number } | null;
  stored: boolean;
}

export interface ContentItem {
  id: string;
  title: string;
  format: ContentFormat;
  question?: string;
  script: string;
  language: Locale;
  status: ContentStatus;
  source: "sample" | "own" | "comment" | "thoughts";
  createdAt: string;
  takes: TakeMeta[];
}

export interface BusinessProfile {
  icp: string; services: string; usp: string; problems: string[]; tone: string; pillars: string[];
}

export interface BrandKit { primary: string; accent: string; font: "sans" | "serif" | "mono"; captionStyle: "clean" | "bold" | "highlight" }

export interface Workspace {
  id: string;
  user: { name: string; email: string };
  createdAt: string;
  trial: { startedAt: number; endsAt: number };
  onboarded: boolean;
  business: { name: string; website: string; industry: string; contentLanguage: Locale; targetMarket: string; description: string } | null;
  profile: BusinessProfile | null;
  brandKit: BrandKit;
  items: ContentItem[];
  ledger: LedgerEntry[];
  attribution: Attribution | null;
  prompter: { fontSize: number; width: number; opacity: number; top: number; speed: number; mode: PrompterMode };
}

const KEY = "op.workspace.v1";
const EVT = "op:workspace";
let cacheRaw: string | null | undefined;
let cacheVal: Workspace | null = null;

function read(): Workspace | null {
  let raw: string | null = null;
  try { raw = window.localStorage.getItem(KEY); } catch { return null; }
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    try { cacheVal = raw ? (JSON.parse(raw) as Workspace) : null; } catch { cacheVal = null; }
  }
  return cacheVal;
}

export function getWorkspace(): Workspace | null {
  return typeof window === "undefined" ? null : read();
}

export function saveWorkspace(ws: Workspace | null) {
  try {
    if (ws) window.localStorage.setItem(KEY, JSON.stringify(ws));
    else window.localStorage.removeItem(KEY);
  } catch {}
  window.dispatchEvent(new Event(EVT));
}

export function updateWorkspace(fn: (ws: Workspace) => Workspace) {
  const ws = getWorkspace();
  if (ws) saveWorkspace(fn(ws));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", cb);
  return () => { window.removeEventListener(EVT, cb); window.removeEventListener("storage", cb); };
}

/** `undefined` while hydrating, `null` when there is no workspace on this device. */
export function useWorkspace(): { ws: Workspace | null | undefined; update: (fn: (ws: Workspace) => Workspace) => void } {
  const ws = useSyncExternalStore<Workspace | null | undefined>(subscribe, read, () => undefined);
  const update = useCallback((fn: (ws: Workspace) => Workspace) => updateWorkspace(fn), []);
  return { ws, update };
}

export const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export function createWorkspace(user: { name: string; email: string }): Workspace {
  const now = Date.now();
  const id = uid();
  const ws: Workspace = {
    id, user, createdAt: new Date(now).toISOString(),
    trial: { startedAt: now, endsAt: now + trialOffer.durationDays * 86_400_000 },
    onboarded: false, business: null, profile: null,
    brandKit: { primary: "#5b2ee5", accent: "#f59e6b", font: "sans", captionStyle: "bold" },
    items: [], ledger: grant([], trialOffer.creditsGranted, `trial:${id}`, now),
    attribution: getAttribution(),
    prompter: { fontSize: 28, width: 92, opacity: 55, top: 4, speed: 140, mode: "voice" },
  };
  saveWorkspace(ws);
  return ws;
}

export function trialDaysLeft(ws: Workspace, now = Date.now()) {
  return Math.max(0, Math.ceil((ws.trial.endsAt - now) / 86_400_000));
}
export const trialExpired = (ws: Workspace, now = Date.now()) => now >= ws.trial.endsAt;

export function wordCount(text: string) { return text.trim().split(/\s+/).filter(Boolean).length; }
/** Rough speaking time at ~150 words per minute. */
export function estSeconds(text: string) { return Math.max(5, Math.round((wordCount(text) / 150) * 60)); }
