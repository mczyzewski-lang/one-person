"use client";
/**
 * ElevenLabs Scribe v2 Realtime session.
 *
 * - The API key never reaches the browser: the client asks our server for a
 *   single-use token (POST /api/stt/token) for every (re)connection.
 * - Audio comes from the SAME MediaStream that is being recorded, through a
 *   read-only PCM tap. Recording and transcription are independent: if this
 *   session fails, the recording continues.
 * - Reconnects automatically (new token each time); gives up after 3 attempts
 *   and reports "failed" so the UI can fall back to Constant Speed / Manual.
 *
 * Verified against @elevenlabs/client 1.38.0 (types + connection builder).
 * NOT yet verified with a live key and microphone. See docs/SMART_TELEPROMPTER.md.
 */
import { createPcmTap, type PcmTap } from "./pcm";
import { applyServerLedger } from "@/lib/store/workspace";
import { SttNoCredits, SttNotConfigured, type SttBilling, type SttCallbacks, type SttSession } from "./types";

export const SCRIBE_MODEL_ID = "scribe_v2_realtime";
const MAX_RECONNECTS = 3;

async function fetchToken(billing: SttBilling): Promise<string> {
  const res = await fetch("/api/stt/token", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(billing) });
  if (res.status === 503) throw new SttNotConfigured();
  if (res.status === 402) throw new SttNoCredits();
  if (!res.ok) throw new Error(`token ${res.status}`);
  const data = (await res.json()) as { token?: string; ledger?: never };
  applyServerLedger(data.ledger);
  if (!data.token) throw new Error("token missing");
  return data.token;
}

export async function startScribe(stream: MediaStream, languageCode: string, cb: SttCallbacks, billing: SttBilling): Promise<SttSession> {
  // Fetch the first token before anything else so "not configured" fails fast.
  let token = await fetchToken(billing);
  const { Scribe, RealtimeEvents, AudioFormat, CommitStrategy } = await import("@elevenlabs/client");
  type Connection = ReturnType<typeof Scribe.connect>;

  let conn: Connection | null = null;
  let ready = false;
  let stopped = false;
  let muted = false;
  let reconnects = 0; // attempts in the current outage
  let totalReconnects = 0;
  let partials = 0;
  let commits = 0;
  let lastCommit = { text: "", at: 0 };
  let tap: PcmTap | null = null;

  const connect = () => {
    ready = false;
    const c = Scribe.connect({
      token,
      modelId: SCRIBE_MODEL_ID,
      audioFormat: AudioFormat.PCM_16000,
      sampleRate: 16000,
      commitStrategy: CommitStrategy.VAD,
      vadSilenceThresholdSecs: 0.5,
      languageCode,
      includeTimestamps: true,
    });
    conn = c;
    c.on(RealtimeEvents.SESSION_STARTED, () => { ready = true; reconnects = 0; cb.onState("listening"); });
    c.on(RealtimeEvents.PARTIAL_TRANSCRIPT, (m) => { if (!muted) { partials++; cb.onPartial(m.text); } });
    const commit = (text: string) => {
      if (muted || !text) return;
      const now = performance.now();
      // The plain and the timestamped commit can both arrive for one segment.
      if (text === lastCommit.text && now - lastCommit.at < 1500) return;
      lastCommit = { text, at: now };
      commits++;
      cb.onCommitted(text);
    };
    c.on(RealtimeEvents.COMMITTED_TRANSCRIPT, (m) => commit(m.text));
    c.on(RealtimeEvents.COMMITTED_TRANSCRIPT_WITH_TIMESTAMPS, (m) => {
      commit(m.text);
      if (!muted && m.words && cb.onWords) {
        cb.onWords(m.words.filter((w) => w.type === "word").map((w) => ({ text: w.text, start: w.start ?? null, end: w.end ?? null })));
      }
    });
    const lost = () => { if (conn === c && !stopped) void reconnect(); };
    c.on(RealtimeEvents.ERROR, lost);
    c.on(RealtimeEvents.CLOSE, lost);
  };

  let reconnecting = false;
  const reconnect = async () => {
    if (reconnecting || stopped) return;
    reconnecting = true;
    ready = false;
    try { conn?.close(); } catch {}
    conn = null;
    while (!stopped && reconnects < MAX_RECONNECTS) {
      reconnects++;
      totalReconnects++;
      cb.onState("reconnecting");
      await new Promise((r) => setTimeout(r, 500 * 3 ** (reconnects - 1)));
      if (stopped) break;
      try {
        token = await fetchToken(billing);
        connect();
        reconnecting = false;
        return;
      } catch { /* try again */ }
    }
    reconnecting = false;
    if (!stopped) cb.onState("failed");
  };

  cb.onState("connecting");
  connect();
  tap = await createPcmTap(stream, (audioBase64) => {
    if (!ready || muted || stopped || !conn) return;
    try { conn.send({ audioBase64 }); } catch { /* socket closing; the CLOSE handler reconnects */ }
  });

  return {
    provider: "elevenlabs",
    setMuted(m) { muted = m; },
    stop() {
      stopped = true;
      tap?.stop();
      try { conn?.close(); } catch {}
      conn = null;
    },
    stats: () => ({ reconnects: totalReconnects, partials, commits }),
  };
}
