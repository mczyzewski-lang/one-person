export type SttState = "connecting" | "listening" | "reconnecting" | "failed";
export type SttProviderName = "elevenlabs" | "browser";

export interface SttWord { text: string; start: number | null; end: number | null }

export interface SttCallbacks {
  onPartial(text: string): void;
  onCommitted(text: string): void;
  /** Word-level timestamps of a committed segment, relative to the STT session start (seconds). */
  onWords?(words: SttWord[]): void;
  onState(state: SttState): void;
}

export interface SttSession {
  provider: SttProviderName;
  /** While muted, no audio is sent and transcripts are ignored (pause, AI question playback). */
  setMuted(muted: boolean): void;
  stop(): void;
  stats(): { reconnects: number; partials: number; commits: number };
}

/** Thrown when the server has no speech-to-text credentials configured. */
export class SttNotConfigured extends Error {}
/** Thrown when the account has no credits left (or the trial ended). */
export class SttNoCredits extends Error {}

/** Identifies the billing reservation of one realtime session; reused on reconnect. */
export interface SttBilling { key: string; estMinutes: number; projectId?: string }
