"use client";
/**
 * Fallback: the browser's own SpeechRecognition (Chrome, Safari).
 * Used only when ElevenLabs is not configured, and labelled as a fallback in
 * the UI. Less accurate, no word timestamps, behaviour varies by browser.
 */
import type { SttCallbacks, SttSession } from "./types";

const LANG: Record<string, string> = { en: "en-US", es: "es-ES", de: "de-DE", pl: "pl-PL", fr: "fr-FR" };

interface Recognition extends EventTarget {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
}

export function browserSttAvailable(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as Record<string, unknown>;
  return !!(w.SpeechRecognition ?? w.webkitSpeechRecognition);
}

export function startBrowserStt(languageCode: string, cb: SttCallbacks): SttSession | null {
  const w = window as unknown as Record<string, new () => Recognition>;
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Ctor) return null;
  let stopped = false;
  let muted = false;
  let restarts = 0;
  let partials = 0;
  let commits = 0;
  const rec = new Ctor();
  rec.lang = LANG[languageCode] ?? languageCode;
  rec.continuous = true;
  rec.interimResults = true;
  rec.onresult = (e) => {
    if (muted) return;
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) { commits++; cb.onCommitted(r[0].transcript); }
      else interim += r[0].transcript;
    }
    if (interim) { partials++; cb.onPartial(interim); }
  };
  rec.onerror = (e) => {
    if (e.error === "not-allowed" || e.error === "service-not-allowed") { stopped = true; cb.onState("failed"); }
  };
  rec.onend = () => {
    // Browsers end recognition after silence; restart while recording continues.
    if (stopped) return;
    if (++restarts > 30) return cb.onState("failed");
    try { rec.start(); } catch { cb.onState("failed"); }
  };
  try { rec.start(); } catch { return null; }
  cb.onState("listening");
  return {
    provider: "browser",
    setMuted(m) { muted = m; },
    stop() { stopped = true; try { rec.abort(); } catch {} },
    stats: () => ({ reconnects: restarts, partials, commits }),
  };
}
