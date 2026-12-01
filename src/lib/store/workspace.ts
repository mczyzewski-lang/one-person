"use client";
import { useCallback, useSyncExternalStore } from "react";
import type { LedgerEntry } from "@/lib/credits/ledger";
import type { Attribution } from "@/lib/analytics/events";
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
  /** [ms on the recording clock, word index] pairs from Voice Follow; used to time captions. */
  timeline?: [number, number][];
  /** True for a video rendered by the editor (the original take is kept). */
  edited?: boolean;
}

/** `auto`: reply with `message` without asking, once the video is published and comments can be read. */
export interface ContentCta { kind: "comment" | "dm"; keyword: string; message: string; auto: boolean }
/** A comment that triggered an automation. `manual`: we could not send the reply ourselves. */
export interface AutomationEvent { id: string; itemId: string; platform: string; author: string | null; text: string; at: string; message: string; status: "sent" | "manual" | "failed" }

export interface ContentItem {
  id: string;
  title: string;
  /** Headline shown on the first seconds of the video; falls back to the title. */
  videoTitle?: string;
  /** What the viewer is asked to do at the end. A keyword turns into a comment automation in Community. */
  cta?: ContentCta;
  format: ContentFormat;
  question?: string;
  script: string;
  language: Locale;
  status: ContentStatus;
  source: "sample" | "own" | "comment" | "thoughts" | "ai";
  createdAt: string;
  takes: TakeMeta[];
  edit?: EditSettings;
}

export interface EditSettings {
  trimStart: number;
  trimEnd: number;
  hookOn: boolean;
  hookText: string;
  captionsOn: boolean;
  captionStyle: BrandKit["captionStyle"];
  captions: string[];
  /** Text overlays on the timeline. When present, the legacy hook fields are not drawn. */
  texts?: TextOverlay[];
  zooms?: ZoomClip[];
  /** Generated or uploaded pictures placed on the timeline. */
  images?: ImageClip[];
  /** Gentle picture correction (brightness, contrast, colour). */
  enhance?: boolean;
  /** Voice clean-up on export and in the preview: rumble filter, compressor, level. */
  audioEnhance?: boolean;
  /** What is behind the person: untouched, blurred, a colour, or a picture. */
  background?: "none" | "blur" | "color" | "image";
  bgColor?: string;
  bgImageId?: string;
}
/** `mediaId` is the key of the picture in the device's media store. */
export interface ImageClip { id: string; mediaId: string; start: number; end: number; mode: "full" | "card"; prompt?: string }
export interface TextOverlay { id: string; kind: "headline" | "text" | "label" | "number"; text: string; start: number; end: number; /** Vertical centre, 0 (top) to 1 (bottom). */ y: number }
/** A slow push-in or pull-out on the video between two scale factors. */
export interface ZoomClip { id: string; start: number; end: number; from: number; to: number }

export interface BusinessProfile {
  icp: string; services: string; usp: string; problems: string[]; tone: string; pillars: string[];
}

export interface BrandKit { primary: string; accent: string; font: "sans" | "serif" | "mono"; captionStyle: "clean" | "bold" | "highlight" }

export interface ResearchInsight { topic: string; problem: string; angle: string; kind: "fact" | "hypothesis"; evidence: string; sourceUrl: string; sourceDate: string; format: "hook" | "qa" }
export interface Research { runAt: string; webSearch: boolean; insights: ResearchInsight[]; competitors: { name: string; url: string; why: string }[]; questions: string[] }
export interface Publication { id: string; itemId: string; title: string; description: string; platforms: string[]; scheduledAt: string | null; createdAt: string; status: "pending" | "scheduled" | "published" | "failed"; requestId: string | null; jobId: string | null; results: { platform: string; success: boolean; message: string; postId?: string }[] }
/** `usedAt` is set once the note has been turned into scripts; it stays in the log as context. */
export interface ThoughtNote { id: string; text: string; createdAt: string; usedAt?: string }
export type CommentLabel = "question" | "lead" | "objection" | "positive" | "negative" | "idea" | "spam" | "human";
export interface InboxComment { id: string; text: string; createdAt: string; label: CommentLabel; reply: string; video: { title: string; question: string; script: string } | null; usedForVideo?: boolean }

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
  research?: Research;
  publications?: Publication[];
  /** Server-owned: comments matched by automations. */
  automationLog?: AutomationEvent[];
  comments?: InboxComment[];
  /** Thoughts log: dictated or typed notes. All of them are extra context for the AI team. */
  thoughts?: ThoughtNote[];
  prompter: { fontSize: number; width: number; opacity: number; top: number; speed: number; mode: PrompterMode };
}

export interface SessionUser { id: string; email: string; name: string; role: "user" | "admin" }

/**
 * Session store. The workspace lives on the server; this module keeps an
 * in-memory copy for rendering, applies edits optimistically and saves the
 * user-editable fields back (debounced). Credits and trial dates come only
 * from server responses.
 */
let current: Workspace | null | undefined; // undefined = not loaded yet
let sessionUser: SessionUser | null = null;
let loading: Promise<void> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function setSession(user: SessionUser | null, ws: Workspace | null) {
  sessionUser = user;
  current = ws;
  emit();
}

export function loadSession(force = false): Promise<void> {
  if (loading && !force) return loading;
  loading = fetch("/api/me", { cache: "no-store" })
    .then(async (r) => (r.ok ? ((await r.json()) as { user: SessionUser; workspace: Workspace | null }) : null))
    .then((d) => setSession(d?.user ?? null, d?.workspace ?? null))
    .catch(() => setSession(null, null));
  return loading;
}

export function getWorkspace(): Workspace | null {
  return current ?? null;
}
export const getSessionUser = () => sessionUser;

async function push() {
  saveTimer = null;
  const w = current;
  if (!w) return;
  const { onboarded, business, profile, brandKit, items, prompter, comments, thoughts } = w;
  await fetch("/api/workspace", { method: "PUT", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ onboarded, business, profile, brandKit, items, prompter, comments, thoughts }) }).catch(() => {});
}

/** Saves pending edits immediately (call before leaving a flow whose result must persist). */
export function flushWorkspace(): Promise<void> {
  if (saveTimer) { clearTimeout(saveTimer); return push(); }
  return Promise.resolve();
}

export function updateWorkspace(fn: (ws: Workspace) => Workspace) {
  if (!current) return;
  current = fn(current);
  emit();
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void push(), 500);
}

/** Merges fields the server owns (research, publications, ledger) into the local copy without saving them back. */
export function applyServerFields(fields: Partial<Pick<Workspace, "research" | "publications" | "ledger" | "automationLog">>) {
  if (!current) return;
  const clean = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined));
  current = { ...current, ...clean };
  emit();
}

/** Replaces the credit ledger with the authoritative copy returned by the server. */
export function applyServerLedger(ledger: LedgerEntry[] | undefined) {
  if (!current || !ledger) return;
  current = { ...current, ledger };
  emit();
}

export async function logout() {
  await flushWorkspace();
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
  loading = null;
  setSession(null, null);
}

export async function deleteAccount() {
  await fetch("/api/me", { method: "DELETE" }).catch(() => {});
  loading = null;
  setSession(null, null);
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (current === undefined) void loadSession();
  const onHide = () => void flushWorkspace();
  window.addEventListener("pagehide", onHide);
  return () => { listeners.delete(cb); window.removeEventListener("pagehide", onHide); };
}

/** `ws` is `undefined` while the session loads and `null` when nobody is signed in. */
export function useWorkspace(): { ws: Workspace | null | undefined; user: SessionUser | null; update: (fn: (ws: Workspace) => Workspace) => void } {
  const ws = useSyncExternalStore<Workspace | null | undefined>(subscribe, () => current, () => undefined);
  const update = useCallback((fn: (ws: Workspace) => Workspace) => updateWorkspace(fn), []);
  return { ws, user: ws ? sessionUser : null, update };
}

export const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export function trialDaysLeft(ws: Workspace, now = Date.now()) {
  return Math.max(0, Math.ceil((ws.trial.endsAt - now) / 86_400_000));
}
export const trialExpired = (ws: Workspace, now = Date.now()) => now >= ws.trial.endsAt;

export function wordCount(text: string) { return text.trim().split(/\s+/).filter(Boolean).length; }
/** Rough speaking time at ~150 words per minute. */
export function estSeconds(text: string) { return Math.max(5, Math.round((wordCount(text) / 150) * 60)); }
