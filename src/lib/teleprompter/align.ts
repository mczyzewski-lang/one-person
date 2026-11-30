/**
 * Smart Script Alignment Engine.
 *
 * Maps a live, changing speech transcript onto a known script and reports
 * which script word the speaker has reached. Runs entirely in the browser;
 * no network or LLM call is made per word.
 *
 * Design (see docs/SMART_TELEPROMPTER.md):
 *  - The script is tokenized into display words; each word owns one or more
 *    normalized "match units".
 *  - On every transcript update the last few spoken units are locally aligned
 *    (Smith-Waterman style) against a bounded window of script units around
 *    the current position.
 *  - Partial transcripts only move the *predicted* position. Committed
 *    transcripts move the *confirmed* position. Partials are re-evaluated from
 *    scratch on each update, so a revised partial corrects itself.
 *  - Acceptance thresholds grow with jump distance, so common words cannot
 *    pull the prompter to a far-away sentence.
 */
import { isNumeric, similarity, toUnits } from "./normalize";

export interface ScriptWord {
  index: number;
  text: string;
  sentence: number;
  /** First match unit owned by this word (inclusive). -1 when the word has none. */
  unitStart: number;
  /** Last match unit owned by this word (inclusive). */
  unitEnd: number;
}

interface Unit {
  norm: string;
  word: number;
  wildcard: boolean;
}

export type AlignKind = "partial" | "committed" | "seek" | "reset";

export interface AlignmentEvent {
  /** Milliseconds on the caller's clock (the recording timeline). */
  tMs: number;
  kind: AlignKind;
  wordIndex: number;
  confidence: number;
  /** Units jumped relative to the previous position (negative = backwards). */
  delta: number;
}

export interface AlignerState {
  /** Word the speaker has most likely reached (drives the prompter). */
  wordIndex: number;
  /** Last word confirmed by a committed transcript. */
  confirmedWordIndex: number;
  /** 0..1 confidence of the latest accepted match. */
  confidence: number;
  /** True when recent speech could not be matched to the script. */
  lost: boolean;
  /** 0..1 progress through the script. */
  progress: number;
  finished: boolean;
}

export interface AlignerOptions {
  tailUnits?: number;
  lookBehind?: number;
  lookAhead?: number;
  recoveryAhead?: number;
  recoveryBehind?: number;
  /** Unmatched spoken units after which the engine widens its search. */
  lostAfterUnits?: number;
}

const DEFAULTS: Required<AlignerOptions> = {
  tailUnits: 10,
  lookBehind: 12,
  lookAhead: 30,
  recoveryAhead: 110,
  recoveryBehind: 40,
  lostAfterUnits: 8,
};

const MATCH = 2;
const MISMATCH = -1;
const GAP_SPOKEN = -0.6; // spoken word that is not in the script (filler, aside)
const GAP_SCRIPT = -0.5; // script word the speaker skipped

export function tokenizeScript(text: string): { words: ScriptWord[]; units: Unit[] } {
  const words: ScriptWord[] = [];
  const units: Unit[] = [];
  let sentence = 0;
  for (const raw of text.split(/\s+/u).filter(Boolean)) {
    const parts = toUnits(raw);
    const index = words.length;
    const unitStart = parts.length ? units.length : -1;
    for (const norm of parts) units.push({ norm, word: index, wildcard: isNumeric(norm) });
    words.push({ index, text: raw, sentence, unitStart, unitEnd: parts.length ? units.length - 1 : -1 });
    if (/[.!?…]["»”’)]*$/u.test(raw)) sentence++;
  }
  return { words, units };
}

interface Candidate {
  unit: number;
  score: number;
  matches: number;
}

export class ScriptAligner {
  readonly words: ScriptWord[];
  private readonly units: Unit[];
  private readonly opts: Required<AlignerOptions>;
  /** Unit index of the last matched spoken unit; -1 before the first word. */
  private predicted = -1;
  private confirmed = -1;
  private confidence = 0;
  private committedTail: string[] = [];
  private spokenTotal = 0;
  private spokenAtLastAccept = 0;
  private partialLen = 0;
  readonly events: AlignmentEvent[] = [];

  constructor(script: string, options: AlignerOptions = {}) {
    const { words, units } = tokenizeScript(script);
    this.words = words;
    this.units = units;
    this.opts = { ...DEFAULTS, ...options };
  }

  get state(): AlignerState {
    const last = this.units.length - 1;
    return {
      wordIndex: this.predicted < 0 ? 0 : this.units[this.predicted].word,
      confirmedWordIndex: this.confirmed < 0 ? 0 : this.units[this.confirmed].word,
      confidence: this.confidence,
      lost: this.isLost(),
      progress: last <= 0 ? 0 : Math.max(0, this.predicted) / last,
      finished: last >= 0 && this.predicted >= last - 1,
    };
  }

  private isLost(): boolean {
    return this.spokenTotal - this.spokenAtLastAccept >= this.opts.lostAfterUnits;
  }

  /** A partial transcript: the full text of the current, uncommitted segment. */
  onPartial(text: string, tMs = 0): AlignerState {
    const partial = toUnits(text);
    // Count only growth, so a revised partial is not counted as new speech.
    if (partial.length > this.partialLen) this.spokenTotal += partial.length - this.partialLen;
    this.partialLen = partial.length;
    if (!partial.length) return this.state;
    const tail = [...this.committedTail, ...partial].slice(-this.opts.tailUnits);
    const best = this.locate(tail, this.predicted);
    if (best) this.accept(best, "partial", tMs, false);
    return this.state;
  }

  /** A committed (final) transcript for a segment. */
  onCommitted(text: string, tMs = 0): AlignerState {
    const committed = toUnits(text);
    if (committed.length > this.partialLen) this.spokenTotal += committed.length - this.partialLen;
    this.partialLen = 0;
    if (!committed.length) return this.state;
    const tail = [...this.committedTail, ...committed].slice(-this.opts.tailUnits);
    const best = this.locate(tail, this.predicted);
    if (best) {
      this.accept(best, "committed", tMs, true);
      this.confirmed = this.predicted;
      // Always log the confirmation: it anchors the transcript to the timeline.
      const lastEvent = this.events[this.events.length - 1];
      if (!lastEvent || lastEvent.kind !== "committed" || lastEvent.tMs !== tMs) {
        this.events.push({ tMs, kind: "committed", wordIndex: this.units[this.predicted].word, confidence: this.confidence, delta: 0 });
      }
    }
    this.committedTail = [...this.committedTail, ...committed].slice(-6);
    return this.state;
  }

  /** Manual positioning (drag, tap or Manual mode). */
  seek(wordIndex: number, tMs = 0): AlignerState {
    const w = this.words[Math.max(0, Math.min(wordIndex, this.words.length - 1))];
    let unit = -1;
    if (w) {
      // Position just before this word so that it is the next one expected.
      for (let i = w.index; i >= 0 && unit < 0; i--) {
        if (this.words[i].unitStart >= 0) unit = i === w.index ? this.words[i].unitStart - 1 : this.words[i].unitEnd;
      }
    }
    const delta = unit - this.predicted;
    this.predicted = unit;
    this.confirmed = unit;
    this.committedTail = [];
    this.partialLen = 0;
    this.spokenAtLastAccept = this.spokenTotal;
    this.confidence = 1;
    this.events.push({ tMs, kind: "seek", wordIndex: this.state.wordIndex, confidence: 1, delta });
    return this.state;
  }

  reset(tMs = 0): AlignerState {
    this.predicted = -1;
    this.confirmed = -1;
    this.confidence = 0;
    this.committedTail = [];
    this.spokenTotal = 0;
    this.spokenAtLastAccept = 0;
    this.partialLen = 0;
    this.events.push({ tMs, kind: "reset", wordIndex: 0, confidence: 0, delta: 0 });
    return this.state;
  }

  private accept(c: Candidate, kind: AlignKind, tMs: number, allowSmallBack: boolean) {
    const delta = c.unit - this.predicted;
    if (delta === 0) {
      this.spokenAtLastAccept = this.spokenTotal;
      return;
    }
    // Hysteresis: a partial never pulls the prompter back by a word or two;
    // only a committed transcript or strong evidence may correct backwards.
    if (delta < 0 && !allowSmallBack && (c.matches < 3 || delta > -3)) return;
    this.predicted = c.unit;
    this.confidence = Math.min(1, c.score / (2 * Math.max(3, c.matches + 1)) + c.matches * 0.12);
    this.spokenAtLastAccept = this.spokenTotal;
    this.events.push({ tMs, kind, wordIndex: this.units[c.unit].word, confidence: this.confidence, delta });
  }

  /** Finds where the spoken tail ends inside the script, or null. */
  private locate(tail: string[], cur: number): Candidate | null {
    const lost = this.isLost();
    const from = Math.max(0, cur - (lost ? this.opts.recoveryBehind : this.opts.lookBehind));
    const to = Math.min(this.units.length - 1, cur + (lost ? this.opts.recoveryAhead : this.opts.lookAhead));
    if (to < from) return null;
    const n = tail.length;
    const m = to - from + 1;
    // H: best local alignment score ending at (i, j); C: matches on that path.
    let prevH = new Float32Array(m + 1);
    let prevC = new Uint8Array(m + 1);
    let best: Candidate | null = null;
    let bestRank = -Infinity;
    for (let i = 1; i <= n; i++) {
      const curH = new Float32Array(m + 1);
      const curC = new Uint8Array(m + 1);
      for (let j = 1; j <= m; j++) {
        const u = this.units[from + j - 1];
        const sim = u.wildcard ? 0.5 : similarity(tail[i - 1], u.norm);
        const diag = prevH[j - 1] + (sim > 0 ? MATCH * sim : MISMATCH);
        const up = prevH[j] + GAP_SPOKEN;
        const left = curH[j - 1] + (u.wildcard ? 0 : GAP_SCRIPT);
        let h = 0;
        let c = 0;
        if (diag > h) { h = diag; c = prevC[j - 1] + (sim > 0 && !u.wildcard ? 1 : 0); }
        if (up > h) { h = up; c = prevC[j]; }
        if (left > h) { h = left; c = curC[j - 1]; }
        curH[j] = h;
        curC[j] = c;
        // Candidates must end on a real match of one of the two latest spoken units.
        if (i >= n - 1 && sim > 0 && !u.wildcard && h === diag && h > 0) {
          const unit = from + j - 1;
          const score = h - (i === n ? 0 : 0.5);
          const matches = c;
          if (!this.acceptable(unit - cur, score, matches, sim, tail[i - 1], lost)) continue;
          const rank = score - this.distancePenalty(unit - cur, n);
          if (rank > bestRank) { bestRank = rank; best = { unit, score, matches }; }
        }
      }
      prevH = curH;
      prevC = curC;
    }
    return best;
  }

  private distancePenalty(d: number, tailLen: number): number {
    if (d <= 0) return 0.5 + 0.4 * -d;
    const free = tailLen + 2;
    return d <= free ? 0 : 0.12 * (d - free);
  }

  private acceptable(d: number, score: number, matches: number, sim: number, spoken: string, lost: boolean): boolean {
    if (d === 0) return matches >= 2 && score >= 3;
    if (d < 0) return matches >= 3 && score >= 4.5;
    if (d <= 3) return matches >= 2 || (sim >= 0.85 && (d === 1 ? spoken.length >= 3 : spoken.length >= 5));
    if (d <= 12) return matches >= 2 && score >= 3;
    if (d <= this.opts.lookAhead) return matches >= 3 && score >= 5;
    return lost && matches >= 4 && score >= 7;
  }
}
