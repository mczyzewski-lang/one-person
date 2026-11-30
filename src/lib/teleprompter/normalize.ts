/**
 * Text normalization shared by the script tokenizer and the live transcript.
 * Both sides MUST go through the same functions, otherwise matching degrades.
 */

const SPECIAL: Record<string, string> = {
  ł: "l",
  ß: "ss",
  œ: "oe",
  æ: "ae",
  ø: "o",
  đ: "d",
};

/** Lowercase, strip diacritics and everything that is not a letter or digit. */
export function normalizeUnit(raw: string): string {
  let s = raw.toLowerCase();
  s = s.replace(/[łßœæøđ]/g, (c) => SPECIAL[c] ?? c);
  s = s.normalize("NFD").replace(/\p{M}+/gu, "");
  return s.replace(/[^\p{L}\p{N}]+/gu, "");
}

/**
 * Splits text into match units. Hyphens and apostrophes split words so that
 * "first-time" / "first time" and "l'appartement" / "l appartement" agree.
 */
export function toUnits(text: string): string[] {
  return text
    .split(/[\s\-‐‑–—'’`/]+/u)
    .map(normalizeUnit)
    .filter(Boolean);
}

export function isNumeric(unit: string): boolean {
  return /^\p{N}/u.test(unit);
}

/** Classic Levenshtein distance, two-row implementation. */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = new Array<number>(b.length + 1);
  let cur = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[b.length];
}

/**
 * Similarity in [0, 1] between a spoken unit and a script unit.
 * 1 = identical. Inflected forms (PL "mieszkanie"/"mieszkania", DE
 * "Wohnung"/"Wohnungen") score high through the shared-prefix rule; small
 * recognition errors through edit distance. Very short words must match exactly.
 */
export function similarity(spoken: string, script: string): number {
  if (spoken === script) return 1;
  const min = Math.min(spoken.length, script.length);
  const max = Math.max(spoken.length, script.length);
  if (min <= 2) return 0;
  let prefix = 0;
  while (prefix < min && spoken.charCodeAt(prefix) === script.charCodeAt(prefix)) prefix++;
  if (prefix >= 4 && prefix >= 0.6 * max) return 0.85;
  const sim = 1 - levenshtein(spoken, script) / max;
  if (sim >= 0.74) return sim;
  if (prefix >= 4 && prefix >= 0.6 * min) return 0.7;
  return 0;
}
