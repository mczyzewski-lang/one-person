import type { BrandKit, EditSettings, TakeMeta, TextOverlay, ZoomClip } from "@/lib/store/workspace";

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

/** Video scale at time t: eased between the two ends of the active zoom clip. */
export function zoomAt(zooms: ZoomClip[] | undefined, t: number): number {
  const z = zooms?.find((x) => t >= x.start && t < x.end);
  if (!z) return 1;
  const p = Math.min(1, Math.max(0, (t - z.start) / Math.max(0.01, z.end - z.start)));
  return z.from + (z.to - z.from) * (p * p * (3 - 2 * p));
}

function drawText(ctx: CanvasRenderingContext2D, o: TextOverlay, t: number, brand: BrandKit, font: string) {
  const size = { headline: 50, text: 44, label: 32, number: 104 }[o.kind];
  const text = o.kind === "headline" || o.kind === "label" ? o.text.trim().toUpperCase() : o.text.trim();
  ctx.save();
  // Quick fade at both ends; never fully transparent, so a paused first frame still shows the text.
  ctx.globalAlpha = Math.max(0.35, Math.min(1, (t - o.start) / 0.18, (o.end - t) / 0.18));
  ctx.font = `${o.kind === "text" ? 600 : 800} ${size}px ${font}`;
  const lines = wrap(ctx, text, OUT_W - 150);
  const lh = size * 1.22, block = lines.length * lh, top = OUT_H * o.y - block / 2;
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
  if (o.kind === "headline" || o.kind === "label") {
    const padX = o.kind === "headline" ? 34 : 20, padY = o.kind === "headline" ? 22 : 10;
    ctx.fillStyle = o.kind === "headline" ? brand.primary : brand.accent;
    roundRect(ctx, (OUT_W - widest) / 2 - padX, top - padY, widest + padX * 2, block + padY * 2, o.kind === "headline" ? 24 : 12); ctx.fill();
    ctx.fillStyle = o.kind === "headline" ? "#fff" : "#111";
    lines.forEach((l, i) => ctx.fillText(l, OUT_W / 2, top + lh / 2 + i * lh + 2));
  } else {
    ctx.lineJoin = "round";
    ctx.lineWidth = o.kind === "number" ? 14 : 8;
    ctx.strokeStyle = "rgba(0,0,0,0.85)";
    ctx.fillStyle = o.kind === "number" ? brand.accent : "#fff";
    lines.forEach((l, i) => { const y = top + lh / 2 + i * lh; ctx.strokeText(l, OUT_W / 2, y); ctx.fillText(l, OUT_W / 2, y); });
  }
  ctx.restore();
}

export interface FrameExtras { mask?: HTMLCanvasElement | null; background?: CanvasImageSource | null; images?: Map<string, ImageBitmap> }
let scratch: HTMLCanvasElement | null = null;
const cover = (ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, x: number, y: number, w: number, h: number) => { const k = Math.max(w / sw, h / sh); ctx.drawImage(src, x + (w - sw * k) / 2, y + (h - sh * k) / 2, sw * k, sh * k); };

export function drawFrame(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, t: number, edit: EditSettings, captions: Caption[], brand: BrandKit, extra: FrameExtras = {}) {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, OUT_W, OUT_H);
  const vw = video.videoWidth, vh = video.videoHeight;
  if (vw && vh) {
    const scale = Math.max(OUT_W / vw, OUT_H / vh) * zoomAt(edit.zooms, t);
    // Zooms push in towards the face area (slightly above the middle), not the geometric centre.
    const dx = (OUT_W - vw * scale) / 2, dy = OUT_H * 0.42 - vh * scale * 0.42, dw = vw * scale, dh = vh * scale;
    const fx = edit.enhance ? "brightness(1.05) contrast(1.08) saturate(1.14)" : "none";
    const bg = edit.background ?? "none";
    if (bg !== "none" && extra.mask) {
      // Background first, then the person cut out with the mask on a scratch canvas.
      if (bg === "blur") { ctx.filter = "blur(22px)"; ctx.drawImage(video, dx - 40, dy - 40, dw + 80, dh + 80); ctx.filter = "none"; }
      else if (bg === "image" && extra.background) { const b = extra.background as ImageBitmap; cover(ctx, b, b.width, b.height, 0, 0, OUT_W, OUT_H); }
      else { ctx.fillStyle = edit.bgColor ?? brand.primary; ctx.fillRect(0, 0, OUT_W, OUT_H); }
      scratch ??= document.createElement("canvas");
      if (scratch.width !== OUT_W) { scratch.width = OUT_W; scratch.height = OUT_H; }
      const s = scratch.getContext("2d")!;
      s.globalCompositeOperation = "source-over";
      s.clearRect(0, 0, OUT_W, OUT_H);
      s.filter = fx; s.drawImage(video, dx, dy, dw, dh);
      s.globalCompositeOperation = "destination-in";
      s.filter = "blur(3px)"; s.drawImage(extra.mask, dx, dy, dw, dh); s.filter = "none";
      ctx.drawImage(scratch, 0, 0);
    } else { ctx.filter = fx; ctx.drawImage(video, dx, dy, dw, dh); ctx.filter = "none"; }
  }
  const font = FONTS[brand.font];
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const im of edit.images ?? []) {
    const src = extra.images?.get(im.mediaId);
    if (!src || t < im.start || t >= im.end) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0.3, Math.min(1, (t - im.start) / 0.2, (im.end - t) / 0.2));
    if (im.mode === "full") cover(ctx, src, src.width, src.height, 0, 0, OUT_W, OUT_H);
    else {
      // A card in the upper half, so the speaker stays visible underneath.
      const w = OUT_W - 110, h = Math.min(w * (src.height / src.width), 560), x = 55, y = 170;
      ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 40; ctx.shadowOffsetY = 16;
      roundRect(ctx, x, y, w, h, 28); ctx.fillStyle = "#fff"; ctx.fill();
      ctx.shadowColor = "transparent";
      roundRect(ctx, x, y, w, h, 28); ctx.clip();
      cover(ctx, src, src.width, src.height, x, y, w, h);
    }
    ctx.restore();
  }
  if (edit.texts) {
    for (const o of edit.texts) if (o.text.trim() && t >= o.start && t < o.end) drawText(ctx, o, t, brand, font);
  } else if (edit.hookOn && edit.hookText.trim() && t - edit.trimStart < HOOK_SECONDS) {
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
