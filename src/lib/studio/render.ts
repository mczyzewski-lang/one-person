import type { BrandKit, EditSettings, TakeMeta } from "@/lib/store/workspace";

/** Shared drawing code: the preview and the exported file use exactly the same frames. */
export const OUT_W = 720;
export const OUT_H = 1280;
export const HOOK_SECONDS = 3;
const FONTS: Record<BrandKit["font"], string> = { sans: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif", serif: "Georgia, 'Times New Roman', serif", mono: "ui-monospace, Menlo, monospace" };

export interface Caption { text: string; start: number; end: number }

/** Splits a script into short caption chunks (about three words, never across a sentence end). */
export function chunkScript(script: string): { text: string; firstWord: number; words: number }[] {
  const words = script.split(/\s+/).filter(Boolean);
  const chunks: { text: string; firstWord: number; words: number }[] = [];
  let cur: string[] = [];
  let first = 0;
  words.forEach((w, i) => {
    if (!cur.length) first = i;
    cur.push(w);
    if (cur.length >= 3 || /[.!?…]$/.test(w) || (cur.length >= 2 && /[,;:]$/.test(w))) { chunks.push({ text: cur.join(" "), firstWord: first, words: cur.length }); cur = []; }
  });
  if (cur.length) chunks.push({ text: cur.join(" "), firstWord: first, words: cur.length });
  return chunks;
}

/**
 * Times captions. With a Voice Follow timeline each chunk starts when the
 * speaker reached its first word; without one, chunks are spread over the
 * trimmed video in proportion to their length.
 */
export function timeCaptions(script: string, texts: string[], take: Pick<TakeMeta, "timeline">, trimStart: number, trimEnd: number): { captions: Caption[]; timed: boolean } {
  const chunks = chunkScript(script);
  const tl = take.timeline;
  if (tl && tl.length > 3) {
    const reach = (word: number) => { const hit = tl.find(([, w]) => w >= word); return hit ? hit[0] / 1000 : null; };
    const starts = chunks.map((c) => reach(c.firstWord));
    const captions: Caption[] = [];
    chunks.forEach((c, i) => {
      const start = starts[i];
      if (start === null) return;
      const next = starts.slice(i + 1).find((s) => s !== null && s > start) ?? null;
      captions.push({ text: texts[i] ?? c.text, start, end: Math.min(next ?? start + 2.5, start + 4) });
    });
    if (captions.length >= chunks.length / 2) return { captions, timed: true };
  }
  const total = chunks.reduce((n, c) => n + c.words, 0) || 1;
  const span = Math.max(0.5, trimEnd - trimStart);
  let at = trimStart;
  return { timed: false, captions: chunks.map((c, i) => { const d = (span * c.words) / total; const cap = { text: texts[i] ?? c.text, start: at, end: at + d }; at += d; return cap; }) };
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawFrame(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, t: number, edit: EditSettings, captions: Caption[], brand: BrandKit) {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, OUT_W, OUT_H);
  const vw = video.videoWidth, vh = video.videoHeight;
  if (vw && vh) {
    const scale = Math.max(OUT_W / vw, OUT_H / vh);
    ctx.drawImage(video, (OUT_W - vw * scale) / 2, (OUT_H - vh * scale) / 2, vw * scale, vh * scale);
  }
  const font = FONTS[brand.font];
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (edit.hookOn && edit.hookText.trim() && t - edit.trimStart < HOOK_SECONDS) {
    ctx.font = `800 52px ${font}`;
    const lines = wrap(ctx, edit.hookText.trim(), OUT_W - 150);
    const lh = 64, h = lines.length * lh + 44, w = Math.min(OUT_W - 70, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 70), y = 150;
    ctx.fillStyle = brand.primary;
    roundRect(ctx, (OUT_W - w) / 2, y, w, h, 26); ctx.fill();
    ctx.fillStyle = "#fff";
    lines.forEach((l, i) => ctx.fillText(l, OUT_W / 2, y + 22 + lh / 2 + i * lh));
  }
  const cap = edit.captionsOn ? captions.find((c) => t >= c.start && t < c.end) : null;
  if (cap) {
    const style = edit.captionStyle;
    const text = style === "bold" ? cap.text.toUpperCase() : cap.text;
    ctx.font = `${style === "clean" ? 600 : 800} ${style === "clean" ? 46 : 54}px ${font}`;
    const lines = wrap(ctx, text, OUT_W - 110);
    const lh = 68, y0 = OUT_H - 330 - (lines.length - 1) * lh;
    lines.forEach((l, i) => {
      const y = y0 + i * lh;
      if (style === "highlight") {
        const w = ctx.measureText(l).width + 36;
        ctx.fillStyle = brand.accent;
        roundRect(ctx, (OUT_W - w) / 2, y - 32, w, 64, 12); ctx.fill();
        ctx.fillStyle = "#111";
        ctx.fillText(l, OUT_W / 2, y + 2);
      } else {
        ctx.lineJoin = "round";
        ctx.lineWidth = style === "bold" ? 12 : 8;
        ctx.strokeStyle = "rgba(0,0,0,0.85)";
        ctx.strokeText(l, OUT_W / 2, y);
        ctx.fillStyle = "#fff";
        ctx.fillText(l, OUT_W / 2, y);
      }
    });
  }
}
