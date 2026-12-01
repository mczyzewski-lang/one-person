"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowLeft, Captions, Check, ImagePlus, Loader2, Sparkles, Upload, Download, Palette, Pause, Play, Plus, Redo2, Scissors, SkipBack, Trash2, Type, Undo2, Wand2, ZoomIn } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/Button";
import { Notice, inputClass } from "@/components/ui/primitives";
import { useWorkspace, updateWorkspace, uid, applyServerLedger, type EditSettings, type ImageClip, type TakeMeta, type TextOverlay, type ZoomClip } from "@/lib/store/workspace";
import { downloadBlob, extensionFor, loadTake, saveTake } from "@/lib/store/media";
import { OUT_H, OUT_W, chunkScript, drawFrame, timeCaptions } from "@/lib/studio/render";
import { getSegmenter, personMask } from "@/lib/studio/segment";
import { operationPricing } from "@/lib/credits/pricing";

const MIME = ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, "0")}.${Math.floor((s % 1) * 10)}`;

type Tool = "trim" | "text" | "captions" | "zoom" | "theme" | "graphics" | "enhance";
type Sel = { type: "text" | "zoom" | "caption" | "image"; id: string } | null;
type Safe = "none" | "tiktok" | "reels" | "shorts";
const TOOLS: { id: Tool; icon: typeof Type }[] = [{ id: "text", icon: Type }, { id: "captions", icon: Captions }, { id: "graphics", icon: ImagePlus }, { id: "zoom", icon: ZoomIn }, { id: "enhance", icon: Sparkles }, { id: "trim", icon: Scissors }, { id: "theme", icon: Palette }];
/** Approximate areas each app covers with its own buttons and captions (fractions of the frame). */
const SAFE: Record<Exclude<Safe, "none">, { top: number; bottom: number; right: number }> = { tiktok: { top: 0.11, bottom: 0.25, right: 0.15 }, reels: { top: 0.11, bottom: 0.28, right: 0.13 }, shorts: { top: 0.1, bottom: 0.25, right: 0.15 } };
const KINDS = ["headline", "text", "label", "number"] as const;
const KIND_Y: Record<TextOverlay["kind"], number> = { headline: 0.16, text: 0.5, label: 0.3, number: 0.4 };
const MIN_LEN = 0.3;

function UploadButton({ label, disabled, onFile }: { label: string; disabled: boolean; onFile: (f: File) => void }) {
  return (
    <label className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-control border border-line-strong px-3 text-[15px] font-medium hover:bg-subtle">
      <Upload size={17} aria-hidden="true" />{label}
      <input type="file" accept="image/*" className="sr-only" disabled={disabled} onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
    </label>
  );
}
function Toggle({ on, label, disabled, onChange }: { on: boolean; label: string; disabled: boolean; onChange: (v: boolean) => void }) {
  return <label className="flex min-h-11 items-center gap-3 text-[15px]"><input type="checkbox" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="size-5 accent-[var(--brand)]" />{label}</label>;
}

function TimeRange({ clip, max, disabled, labels, onChange }: { clip: { start: number; end: number }; max: number; disabled: boolean; labels: [string, string]; onChange: (p: { start?: number; end?: number }) => void }) {
  return (["start", "end"] as const).map((k, i) => (
    <label key={k} className="mt-3 block">
      <span className="flex justify-between text-sm"><span>{labels[i]}</span><span className="font-mono text-muted">{fmt(clip[k])}</span></span>
      <input type="range" min={0} max={max} step={0.05} value={clip[k]} disabled={disabled} className="h-8 w-full accent-[var(--brand)]"
        onChange={(e) => { const v = Number(e.target.value); onChange(k === "start" ? { start: Math.min(v, clip.end - MIN_LEN) } : { end: Math.max(v, clip.start + MIN_LEN) }); }} />
    </label>
  ));
}

/**
 * Video editor (phone and desktop): trim, a hook title, captions in the
 * brand style with editable text, and a real export.
 *
 * Everything is drawn on one canvas, so the preview is exactly what gets
 * exported. Export plays the video once and records the canvas with the
 * original audio; the original take is never modified.
 */
export function Editor() {
  const t = useTranslations("app.editor");
  const to = useTranslations("onboarding");
  const tc = useTranslations("common");
  const router = useRouter();
  const id = useSearchParams().get("id");
  const { ws } = useWorkspace();
  const item = ws?.items.find((i) => i.id === id) ?? null;
  // Always edit the original recording, not a previous render.
  const take: TakeMeta | null = useMemo(() => (item ? [...item.takes].reverse().find((x) => x.stored && !x.edited) ?? null : null), [item]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<{ ctx: AudioContext; dest: MediaStreamAudioDestinationNode; source: MediaElementAudioSourceNode; hp: BiquadFilterNode; gain: GainNode } | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [edit, setEdit] = useState<EditSettings | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<{ blob: Blob; mime: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const exporting = progress !== null;
  const [tool, setTool] = useState<Tool>("text");
  const [sel, setSel] = useState<Sel>(null);
  const [safe, setSafe] = useState<Safe>("tiktok");
  const [pps, setPps] = useState(60);
  const [stacks, setStacks] = useState({ undo: 0, redo: 0 });
  const history = useRef<{ undo: EditSettings[]; redo: EditSettings[]; tag: string }>({ undo: [], redo: [], tag: "" });
  const playhead = useRef<HTMLDivElement>(null);
  const ppsRef = useRef(pps);
  useEffect(() => { ppsRef.current = pps; }, [pps]);

  // Load the recording from this device.
  useEffect(() => {
    if (!take) return;
    let url: string | null = null;
    let cancelled = false;
    void loadTake(take.id).then((blob) => { if (blob && !cancelled) { url = URL.createObjectURL(blob); setSrc(url); } }).catch(() => {});
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [take]);

  const chunks = useMemo(() => (item ? chunkScript(item.script) : []), [item]);

  const onMeta = () => {
    const v = videoRef.current;
    if (!v || !item || !ws) return;
    // Recordings made in the browser can report an unknown length; fall back to what the studio measured.
    const d = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : (take?.durationMs ?? 0) / 1000;
    setDuration(d);
    setEdit((prev) => {
      if (prev) return prev;
      const base: EditSettings = item.edit ?? {
        trimStart: 0, trimEnd: d, hookOn: true, hookText: item.videoTitle?.trim() || (item.format === "qa" && item.question ? item.question : item.title),
        captionsOn: true, captionStyle: ws.brandKit.captionStyle, captions: chunks.map((c) => c.text),
      };
      // Older edits had a single hook; it becomes a headline clip on the timeline.
      return { ...base, texts: base.texts ?? (base.hookOn && base.hookText.trim() ? [{ id: uid(), kind: "headline", text: base.hookText, start: base.trimStart, end: Math.min(d, base.trimStart + 3), y: KIND_Y.headline }] : []), zooms: base.zooms ?? [] };
    });
  };

  const timing = useMemo(() => (item && edit && take ? timeCaptions(item.script, edit.captions, take, edit.trimStart, edit.trimEnd) : { captions: [], timed: false }), [item, edit, take]);

  // Draw loop: preview and export share it.
  const live = useRef({ edit, timing, brand: ws?.brandKit, exporting });
  useEffect(() => { live.current = { edit, timing, brand: ws?.brandKit, exporting }; }, [edit, timing, ws?.brandKit, exporting]);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const v = videoRef.current, c = canvasRef.current, s = live.current;
      if (v && c && s.edit && s.brand) {
        const ctx = c.getContext("2d");
        if (ctx) {
          // The person mask is only computed when a background effect is on (it is the expensive part).
          let mask: HTMLCanvasElement | null = null;
          if (s.edit.background && s.edit.background !== "none" && segRef.current) {
            maskRef.current ??= document.createElement("canvas");
            try { if (personMask(segRef.current, v, maskRef.current)) mask = maskRef.current; } catch { /* a dropped frame is fine */ }
          }
          drawFrame(ctx, v, v.currentTime, s.edit, s.timing.captions, s.brand, { mask, background: s.edit.bgImageId ? pics.current.get(s.edit.bgImageId) : null, images: pics.current });
        }
        if (!s.exporting && !v.paused && v.currentTime >= s.edit.trimEnd) { v.pause(); v.currentTime = s.edit.trimStart; }
        if (playhead.current) playhead.current.style.transform = `translateX(${v.currentTime * ppsRef.current}px)`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Save edit settings with the content item (debounced by the store).
  useEffect(() => {
    if (edit && item) updateWorkspace((w) => ({ ...w, items: w.items.map((i) => (i.id === item.id ? { ...i, edit } : i)) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edit]);

  /** Applies a change. Consecutive changes with the same tag share one undo step (typing, dragging). */
  const patch = (p: Partial<EditSettings>, tag = "") => {
    if (!edit) return;
    const h = history.current;
    if (!tag || tag !== h.tag) { h.undo.push(edit); if (h.undo.length > 100) h.undo.shift(); h.redo = []; setStacks({ undo: h.undo.length, redo: 0 }); }
    h.tag = tag;
    setResult(null);
    const next = { ...edit, ...p };
    setEdit(p.texts ? { ...next, hookText: p.texts.find((x) => x.kind === "headline")?.text ?? "", hookOn: p.texts.some((x) => x.kind === "headline") } : next);
  };
  const travel = (dir: "undo" | "redo") => {
    const h = history.current, from = h[dir], into = h[dir === "undo" ? "redo" : "undo"];
    const prev = from.pop();
    if (!prev || !edit) return;
    into.push(edit); h.tag = "";
    setStacks({ undo: h.undo.length, redo: h.redo.length });
    setResult(null); setEdit(prev);
  };
  const texts = edit?.texts ?? [], zooms = edit?.zooms ?? [], images = edit?.images ?? [];
  const patchImage = (id: string, p: Partial<ImageClip>, tag = `i:${id}`) => patch({ images: images.map((x) => (x.id === id ? { ...x, ...p } : x)) }, tag);

  // Pictures (generated, uploaded, background) live in the device's media store; decode them once.
  const pics = useRef(new Map<string, ImageBitmap>());
  const wanted = [...images.map((x) => x.mediaId), ...(edit?.bgImageId ? [edit.bgImageId] : [])].join(",");
  useEffect(() => {
    for (const id of wanted.split(",").filter(Boolean)) {
      if (pics.current.has(id)) continue;
      void loadTake(id).then((blob) => (blob ? createImageBitmap(blob) : null)).then((bmp) => { if (bmp) pics.current.set(id, bmp); }).catch(() => {});
    }
  }, [wanted]);
  const storePicture = async (blob: Blob) => { const mediaId = `pic-${uid()}`; await saveTake(mediaId, blob); pics.current.set(mediaId, await createImageBitmap(blob)); return mediaId; };
  const addImage = async (blob: Blob, prompt?: string) => {
    const mediaId = await storePicture(blob), id = uid();
    patch({ images: [...images, { id, mediaId, ...span(3), mode: "card" as const, prompt }] });
    setSel({ type: "image", id });
  };
  const [gfxPrompt, setGfxPrompt] = useState("");
  const [gfxState, setGfxState] = useState<"idle" | "busy" | "error" | "noKey" | "credits">("idle");
  const generateImage = async () => {
    if (gfxPrompt.trim().length < 5 || gfxState === "busy") return;
    setGfxState("busy");
    try {
      const res = await fetch("/api/ai/image", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: gfxPrompt.trim() }) });
      const data = (await res.json().catch(() => ({}))) as { image?: string; ledger?: never };
      applyServerLedger(data.ledger);
      if (!res.ok || !data.image) return setGfxState(res.status === 503 ? "noKey" : res.status === 402 ? "credits" : "error");
      await addImage(await (await fetch(`data:image/png;base64,${data.image}`)).blob(), gfxPrompt.trim());
      setGfxPrompt(""); setGfxState("idle");
    } catch { setGfxState("error"); }
  };

  // Background effects need the on-device person segmenter; it is loaded the first time one is switched on.
  const segRef = useRef<Awaited<ReturnType<typeof getSegmenter>> | null>(null);
  const maskRef = useRef<HTMLCanvasElement | null>(null);
  const [segState, setSegState] = useState<"off" | "loading" | "ready" | "failed">("off");
  const bgOn = !!edit?.background && edit.background !== "none";
  useEffect(() => {
    if (!bgOn || segRef.current) return;
    let cancelled = false;
    setSegState("loading");
    getSegmenter().then((seg) => { if (!cancelled) { segRef.current = seg; setSegState("ready"); } }).catch(() => { if (!cancelled) setSegState("failed"); });
    return () => { cancelled = true; };
  }, [bgOn]);

  /** Sound path: the recording goes to the speakers and to the export, optionally through the voice clean-up chain. */
  const wireAudio = useCallback((enhance: boolean) => {
    const v = videoRef.current;
    if (!v) return null;
    if (!audioRef.current) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const source = ctx.createMediaElementSource(v), dest = ctx.createMediaStreamDestination();
      const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 90;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -24; comp.ratio.value = 3.5; comp.attack.value = 0.005; comp.release.value = 0.2;
      const gain = ctx.createGain(); gain.gain.value = 1.4;
      hp.connect(comp); comp.connect(gain);
      audioRef.current = { ctx, dest, source, hp, gain };
    }
    const a = audioRef.current;
    a.source.disconnect(); a.gain.disconnect();
    const out = enhance ? (a.source.connect(a.hp), a.gain) : a.source;
    out.connect(a.dest); out.connect(a.ctx.destination);
    return a;
  }, []);
  const patchText = (id: string, p: Partial<TextOverlay>, tag = `t:${id}`) => patch({ texts: texts.map((x) => (x.id === id ? { ...x, ...p } : x)) }, tag);
  const patchZoom = (id: string, p: Partial<ZoomClip>, tag = `z:${id}`) => patch({ zooms: zooms.map((x) => (x.id === id ? { ...x, ...p } : x)) }, tag);
  const span = (len: number) => { const at = Math.min(Math.max(videoRef.current?.currentTime ?? 0, edit?.trimStart ?? 0), Math.max(0, (edit?.trimEnd ?? 0) - MIN_LEN)); return { start: at, end: Math.min(edit?.trimEnd ?? at + len, at + len) }; };
  const addText = (kind: TextOverlay["kind"]) => { const id = uid(); patch({ texts: [...texts, { id, kind, text: t(`sample${kind[0].toUpperCase()}${kind.slice(1)}` as "sampleHeadline"), ...span(3), y: KIND_Y[kind] }] }); setSel({ type: "text", id }); };
  const addZoom = () => { const id = uid(); patch({ zooms: [...zooms, { id, ...span(2.5), from: 1, to: 1.15 }].sort((a, b) => a.start - b.start) }); setSel({ type: "zoom", id }); };
  const removeSel = () => {
    if (sel?.type === "text") patch({ texts: texts.filter((x) => x.id !== sel.id) });
    else if (sel?.type === "zoom") patch({ zooms: zooms.filter((x) => x.id !== sel.id) });
    else if (sel?.type === "image") patch({ images: images.filter((x) => x.id !== sel.id) });
    else return;
    setSel(null);
  };

  /** Timeline drag: move a clip, or pull one of its edges. One undo step per drag. */
  const startDrag = (e: React.PointerEvent, target: { type: "text" | "zoom" | "image" | "trim"; id: string }, mode: "move" | "l" | "r") => {
    if (!edit || exporting) return;
    e.preventDefault(); e.stopPropagation();
    if (target.type !== "trim") setSel({ type: target.type, id: target.id });
    const clip = target.type === "trim" ? { start: edit.trimStart, end: edit.trimEnd } : (target.type === "text" ? texts : target.type === "image" ? images : zooms).find((x) => x.id === target.id);
    if (!clip) return;
    const x0 = e.clientX, tag = `drag:${target.id}:${e.timeStamp}`, o = { start: clip.start, end: clip.end }, len = o.end - o.start;
    const move = (ev: PointerEvent) => {
      const dt = (ev.clientX - x0) / ppsRef.current;
      const next = mode === "move" ? { start: Math.min(Math.max(0, o.start + dt), duration - len), end: 0 }
        : mode === "l" ? { start: Math.min(Math.max(0, o.start + dt), o.end - MIN_LEN), end: o.end }
        : { start: o.start, end: Math.max(Math.min(duration, o.end + dt), o.start + MIN_LEN) };
      if (mode === "move") next.end = next.start + len;
      apply.current(target, next, tag);
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  // The drag handlers outlive the render they were created in; they always call the latest patchers.
  const apply = useRef((target: { type: "text" | "zoom" | "image" | "trim"; id: string }, next: { start: number; end: number }, tag: string) => { void target; void next; void tag; });
  useEffect(() => {
    apply.current = (target, next, tag) => {
      if (target.type === "trim") patch({ trimStart: next.start, trimEnd: next.end }, tag);
      else if (target.type === "text") patchText(target.id, next, tag);
      else if (target.type === "image") patchImage(target.id, next, tag);
      else patchZoom(target.id, next, tag);
    };
  });
  const seek = (s: number) => { const v = videoRef.current; if (v) { v.currentTime = s; setTime(s); } };
  const toggle = () => {
    const v = videoRef.current;
    if (!v || !edit) return;
    if (v.paused) { if (v.currentTime < edit.trimStart || v.currentTime >= edit.trimEnd - 0.05) v.currentTime = edit.trimStart; void v.play(); } else v.pause();
  };

  // Keyboard: Space plays, Delete removes the selected clip, Ctrl/Cmd+Z undoes.
  const keys = useRef({ toggle, removeSel, travel });
  useEffect(() => { keys.current = { toggle, removeSel, travel }; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select")) return;
      if (e.code === "Space") { e.preventDefault(); keys.current.toggle(); }
      else if (e.key === "Delete" || e.key === "Backspace") keys.current.removeSel();
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); keys.current.travel(e.shiftKey ? "redo" : "undo"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const render = useCallback(async () => {
    const v = videoRef.current, c = canvasRef.current;
    if (!v || !c || !edit || !item) return;
    setFailed(false); setResult(null);
    try {
      v.pause();
      // Route the video's sound into the recording (and still to the speakers).
      wireAudio(!!edit.audioEnhance);
      if (!audioRef.current) throw new Error("no audio");
      await audioRef.current.ctx.resume();
      const stream = new MediaStream([...c.captureStream(30).getVideoTracks(), ...audioRef.current.dest.stream.getAudioTracks()]);
      const mime = MIME.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
      const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 6_000_000 });
      const parts: Blob[] = [];
      rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      const done = new Promise<Blob>((resolve) => { rec.onstop = () => resolve(new Blob(parts, { type: rec.mimeType || mime || "video/webm" })); });
      v.currentTime = edit.trimStart;
      await new Promise((r) => setTimeout(r, 250));
      setProgress(0);
      rec.start(1000);
      await v.play();
      await new Promise<void>((resolve) => {
        const watch = setInterval(() => {
          const span = Math.max(0.1, edit.trimEnd - edit.trimStart);
          setProgress(Math.min(99, Math.round(((v.currentTime - edit.trimStart) / span) * 100)));
          if (v.currentTime >= edit.trimEnd || v.ended) { clearInterval(watch); resolve(); }
        }, 100);
      });
      v.pause();
      rec.stop();
      const blob = await done;
      stream.getVideoTracks().forEach((tr) => tr.stop());
      const newId = uid();
      await saveTake(newId, blob);
      const meta: TakeMeta = { id: newId, createdAt: new Date().toISOString(), durationMs: Math.round((edit.trimEnd - edit.trimStart) * 1000), mimeType: blob.type, sizeBytes: blob.size, mode: take?.mode ?? "manual", sttProvider: null, alignment: null, stored: true, edited: true };
      updateWorkspace((w) => ({ ...w, items: w.items.map((i) => (i.id === item.id ? { ...i, status: "readyForReview", takes: [...i.takes.filter((x) => !x.edited), meta] } : i)) }));
      setResult({ blob, mime: blob.type });
    } catch { setFailed(true); }
    finally { setProgress(null); }
  }, [edit, item, take, wireAudio]);

  if (!ws) return <div className="grid h-dvh place-items-center text-muted">{tc("loading")}</div>;
  if (!item || !take) {
    return (
      <div className="grid h-dvh place-items-center px-6 text-center">
        <div><p className="text-xl font-semibold">{t("noTake")}</p><Button className="mt-6" onClick={() => router.push("/app/content")}>{t("back")}</Button></div>
      </div>
    );
  }
  const h = "mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-muted";
  const row = (on: boolean) => `flex min-h-11 w-full items-center gap-2 rounded-control border px-3 text-left text-[15px] ${on ? "border-brand bg-brand-soft text-brand-ink" : "border-line hover:border-line-strong"}`;
  const active = timing.captions.findIndex((c) => time >= c.start && time < c.end);
  const selText = sel?.type === "text" ? texts.find((x) => x.id === sel.id) : undefined;
  const selZoom = sel?.type === "zoom" ? zooms.find((x) => x.id === sel.id) : undefined;
  const selImage = sel?.type === "image" ? images.find((x) => x.id === sel.id) : undefined;
  const selCap = sel?.type === "caption" ? Number(sel.id) : -1;
  const setCaption = (i: number, value: string) => { if (!edit) return; const next = chunks.map((ch, j) => edit.captions[j] ?? ch.text); next[i] = value; patch({ captions: next }, `c:${i}`); };
  const del = <Button variant="danger" className="mt-4 w-full" onClick={removeSel} disabled={exporting}><Trash2 size={17} aria-hidden="true" />{tc("delete")}</Button>;

  /** Properties of the selected clip: right column on desktop, under the tool panel on phones. */
  const props = selText ? (
    <div>
      <h2 className={h}>{t(`kind${selText.kind[0].toUpperCase()}${selText.kind.slice(1)}` as "kindHeadline")}</h2>
      <textarea aria-label={t("toolText")} rows={3} value={selText.text} disabled={exporting} onChange={(e) => patchText(selText.id, { text: e.target.value })} className={`${inputClass} py-2.5`} />
      <div className="mt-3 grid grid-cols-2 gap-1.5">
        {KINDS.map((k) => <button key={k} type="button" aria-pressed={selText.kind === k} disabled={exporting} onClick={() => patchText(selText.id, { kind: k }, "")} className={`min-h-10 rounded-control border px-2 text-sm font-medium ${selText.kind === k ? "border-brand bg-brand-soft text-brand-ink" : "border-line-strong"}`}>{t(`kind${k[0].toUpperCase()}${k.slice(1)}` as "kindHeadline")}</button>)}
      </div>
      <label className="mt-3 block">
        <span className="flex justify-between text-sm"><span>{t("position")}</span><span className="font-mono text-muted">{Math.round(selText.y * 100)}%</span></span>
        <input type="range" min={0.06} max={0.94} step={0.01} value={selText.y} disabled={exporting} onChange={(e) => patchText(selText.id, { y: Number(e.target.value) })} className="h-8 w-full accent-[var(--brand)]" />
      </label>
      <TimeRange clip={selText} max={duration} disabled={exporting} labels={[t("start"), t("end")]} onChange={(p) => patchText(selText.id, p)} />
      {del}
    </div>
  ) : selZoom ? (
    <div>
      <h2 className={h}>{t("toolZoom")}</h2>
      {(["from", "to"] as const).map((k) => (
        <label key={k} className="mb-2 block">
          <span className="flex justify-between text-sm"><span>{t(k === "from" ? "zoomFrom" : "zoomTo")}</span><span className="font-mono text-muted">{Math.round(selZoom[k] * 100)}%</span></span>
          <input type="range" min={1} max={1.5} step={0.01} value={selZoom[k]} disabled={exporting} onChange={(e) => patchZoom(selZoom.id, { [k]: Number(e.target.value) })} className="h-8 w-full accent-[var(--brand)]" />
        </label>
      ))}
      <TimeRange clip={selZoom} max={duration} disabled={exporting} labels={[t("start"), t("end")]} onChange={(p) => patchZoom(selZoom.id, p)} />
      {del}
    </div>
  ) : selImage ? (
    <div>
      <h2 className={h}>{t("toolGraphics")}</h2>
      <div className="grid grid-cols-2 gap-1.5">
        {(["card", "full"] as const).map((m) => <button key={m} type="button" aria-pressed={selImage.mode === m} disabled={exporting} onClick={() => patchImage(selImage.id, { mode: m }, "")} className={`min-h-10 rounded-control border px-2 text-sm font-medium ${selImage.mode === m ? "border-brand bg-brand-soft text-brand-ink" : "border-line-strong"}`}>{t(m === "card" ? "gfxCard" : "gfxFull")}</button>)}
      </div>
      <TimeRange clip={selImage} max={duration} disabled={exporting} labels={[t("start"), t("end")]} onChange={(p) => patchImage(selImage.id, p)} />
      {del}
    </div>
  ) : selCap >= 0 && edit && timing.captions[selCap] ? (
    <div>
      <h2 className={h}>{t("captions")} · {fmt(timing.captions[selCap].start)}</h2>
      <textarea aria-label={t("captions")} rows={2} value={edit.captions[selCap] ?? timing.captions[selCap].text} disabled={exporting} onChange={(e) => setCaption(selCap, e.target.value)} className={`${inputClass} py-2.5`} />
    </div>
  ) : null;

  const panel = !edit ? null : tool === "graphics" ? (
    <div>
      <h2 className={h}>{t("toolGraphics")}</h2>
      <label htmlFor="ed-gfx" className="mb-1.5 block text-sm font-medium">{t("gfxPrompt")}</label>
      <textarea id="ed-gfx" rows={3} value={gfxPrompt} disabled={exporting || gfxState === "busy"} onChange={(e) => setGfxPrompt(e.target.value)} placeholder={t("gfxPlaceholder")} className={`${inputClass} py-2.5`} />
      <Button className="mt-2 w-full" onClick={generateImage} disabled={exporting || gfxState === "busy" || gfxPrompt.trim().length < 5} aria-busy={gfxState === "busy"}>
        {gfxState === "busy" ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <Sparkles size={17} aria-hidden="true" />}{gfxState === "busy" ? t("gfxBusy") : t("gfxGenerate", { credits: operationPricing.image_generation.creditsPerUnit })}
      </Button>
      {gfxState !== "idle" && gfxState !== "busy" && <div className="mt-2"><Notice tone="danger">{t(gfxState === "noKey" ? "gfxNoKey" : gfxState === "credits" ? "gfxCredits" : "gfxError")}</Notice></div>}
      <div className="mt-2"><UploadButton disabled={exporting} label={t("gfxUpload")} onFile={(f) => void addImage(f)} /></div>
      <p className="mt-3 text-sm leading-relaxed text-muted">{t("gfxVideo", { credits: operationPricing.video_generation.creditsPerUnit })}</p>
      {images.length > 0 && (
        <ul className="mt-4 space-y-1.5">
          {images.map((x) => <li key={x.id}><button type="button" onClick={() => { setSel({ type: "image", id: x.id }); seek(x.start + 0.01); }} className={row(sel?.id === x.id)}><span className="w-12 shrink-0 font-mono text-xs text-muted">{fmt(x.start)}</span><span className="truncate">{x.prompt ?? t("gfxOwn")}</span></button></li>)}
        </ul>
      )}
    </div>
  ) : tool === "enhance" ? (
    <div>
      <h2 className={h}>{t("toolEnhance")}</h2>
      <Toggle on={!!edit.enhance} disabled={exporting} label={t("enhanceImage")} onChange={(v) => patch({ enhance: v })} />
      <Toggle on={!!edit.audioEnhance} disabled={exporting} label={t("enhanceAudio")} onChange={(v) => { patch({ audioEnhance: v }); const a = wireAudio(v); void a?.ctx.resume(); }} />
      <p className="mb-2 mt-4 text-sm font-medium">{t("bgTitle")}</p>
      <div className="grid grid-cols-2 gap-1.5">
        {(["none", "blur", "color", "image"] as const).map((m) => <button key={m} type="button" aria-pressed={(edit.background ?? "none") === m} disabled={exporting || (m === "image" && !edit.bgImageId)} onClick={() => patch({ background: m })} className={`min-h-10 rounded-control border px-2 text-sm font-medium disabled:opacity-40 ${(edit.background ?? "none") === m ? "border-brand bg-brand-soft text-brand-ink" : "border-line-strong"}`}>{t(`bg${m[0].toUpperCase()}${m.slice(1)}` as "bgNone")}</button>)}
      </div>
      {edit.background === "color" && <label className="mt-2 flex min-h-11 items-center gap-3 text-[15px]"><input type="color" value={edit.bgColor ?? ws.brandKit.primary} disabled={exporting} onChange={(e) => patch({ bgColor: e.target.value }, "bgcolor")} className="size-9 rounded border border-line-strong" />{t("bgColor")}</label>}
      <div className="mt-2"><UploadButton disabled={exporting} label={t("bgUpload")} onFile={(f) => void storePicture(f).then((id) => patch({ bgImageId: id, background: "image" }))} /></div>
      {bgOn && segState === "loading" && <p className="mt-2 flex items-center gap-2 text-sm text-muted"><Loader2 size={15} className="animate-spin" aria-hidden="true" />{t("bgLoading")}</p>}
      {bgOn && segState === "failed" && <div className="mt-2"><Notice tone="danger">{t("bgFailed")}</Notice></div>}
      <p className="mt-3 text-sm leading-relaxed text-muted">{t("enhanceNote")}</p>
    </div>
  ) : tool === "text" ? (
    <div>
      <h2 className={h}>{t("toolText")}</h2>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
        {KINDS.map((k) => (
          <button key={k} type="button" disabled={exporting} onClick={() => addText(k)} className="flex min-h-14 items-center justify-between gap-2 rounded-control border border-line bg-surface px-3 text-left hover:border-brand">
            <span className={k === "headline" ? "text-lg font-extrabold uppercase" : k === "label" ? "rounded bg-[var(--chip)] px-1.5 py-0.5 text-xs font-extrabold uppercase text-black" : k === "number" ? "text-xl font-extrabold text-[var(--chip)]" : "font-semibold"} style={{ "--chip": ws.brandKit.accent } as React.CSSProperties}>{t(`kind${k[0].toUpperCase()}${k.slice(1)}` as "kindHeadline")}</span>
            <Plus size={17} className="shrink-0 text-muted" aria-hidden="true" />
          </button>
        ))}
      </div>
      {texts.length === 0 ? <p className="mt-3 text-sm text-muted">{t("emptyTexts")}</p> : (
        <ul className="mt-4 space-y-1.5">
          {texts.map((x) => <li key={x.id}><button type="button" onClick={() => { setSel({ type: "text", id: x.id }); seek(x.start + 0.01); }} className={row(sel?.id === x.id)}><span className="w-12 shrink-0 font-mono text-xs text-muted">{fmt(x.start)}</span><span className="truncate">{x.text}</span></button></li>)}
        </ul>
      )}
    </div>
  ) : tool === "zoom" ? (
    <div>
      <h2 className={h}>{t("toolZoom")}</h2>
      <Button variant="secondary" className="w-full" onClick={addZoom} disabled={exporting}><Plus size={17} aria-hidden="true" />{t("addZoom")}</Button>
      <p className="mt-3 text-sm text-muted">{t("zoomHint")}</p>
      <ul className="mt-3 space-y-1.5">
        {zooms.map((z) => <li key={z.id}><button type="button" onClick={() => { setSel({ type: "zoom", id: z.id }); seek(z.start + 0.01); }} className={row(sel?.id === z.id)}><span className="w-12 shrink-0 font-mono text-xs text-muted">{fmt(z.start)}</span>{Math.round(z.from * 100)}% → {Math.round(z.to * 100)}%</button></li>)}
      </ul>
    </div>
  ) : tool === "trim" ? (
    <div>
      <h2 className={h}>{t("trim")}</h2>
      <TimeRange clip={{ start: edit.trimStart, end: edit.trimEnd }} max={duration} disabled={exporting} labels={[t("start"), t("end")]}
        onChange={(p) => { patch(p.start !== undefined ? { trimStart: Math.min(p.start, edit.trimEnd - 0.5) } : { trimEnd: Math.max(p.end!, edit.trimStart + 0.5) }, "trim"); seek(p.start ?? Math.max(p.end! - 1, edit.trimStart)); }} />
    </div>
  ) : tool === "captions" ? (
    <div>
      <h2 className={h}>{t("captions")}</h2>
      <label className="flex min-h-11 items-center gap-3 text-[15px]"><input type="checkbox" checked={edit.captionsOn} disabled={exporting} onChange={(e) => patch({ captionsOn: e.target.checked })} className="size-5 accent-[var(--brand)]" />{t("captionsOn")}</label>
      {edit.captionsOn && (
        <>
          <p className="mb-2 text-sm text-muted">{timing.timed ? t("timed") : t("even")} {t("captionsHint")}</p>
          <ul className="space-y-1.5">
            {timing.captions.map((c, i) => (
              <li key={i} className="flex items-center gap-2">
                <button type="button" onClick={() => { seek(c.start + 0.01); setSel({ type: "caption", id: String(i) }); }} disabled={exporting} className={`w-12 shrink-0 rounded-md py-1 text-center font-mono text-xs ${i === active ? "bg-brand text-on-brand" : "bg-subtle text-muted"}`}>{fmt(Math.max(0, c.start - edit.trimStart))}</button>
                <input aria-label={`${t("captions")} ${i + 1}`} value={edit.captions[i] ?? c.text} disabled={exporting} onFocus={() => seek(c.start + 0.01)} onChange={(e) => setCaption(i, e.target.value)} className={`${inputClass} !min-h-10 min-w-0 flex-1 !px-2.5 text-[15px]`} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  ) : (
    <div>
      <h2 className={h}>{t("toolTheme")}</h2>
      <div className="flex gap-2">{[ws.brandKit.primary, ws.brandKit.accent, "#ffffff", "#111111"].map((c) => <span key={c} className="size-8 rounded-lg border border-line-strong" style={{ background: c }} />)}</div>
      <p className="mt-3 text-sm text-muted">{t("themeNote")}</p>
      <p className="mb-2 mt-4 text-sm font-medium">{t("style")}</p>
      <div className="grid grid-cols-3 gap-2 lg:grid-cols-1" role="group" aria-label={t("style")}>
        {(["clean", "bold", "highlight"] as const).map((s) => (
          <button key={s} type="button" aria-pressed={edit.captionStyle === s} disabled={exporting} onClick={() => patch({ captionStyle: s })} className={`min-h-11 rounded-control border px-2 text-sm font-medium ${edit.captionStyle === s ? "border-brand bg-brand-soft text-brand-ink" : "border-line-strong"}`}>
            {to(`caption${s[0].toUpperCase()}${s.slice(1)}` as "captionClean")}
          </button>
        ))}
      </div>
    </div>
  );

  // Timeline geometry: text clips that overlap in time go on separate lanes.
  const lanes: TextOverlay[][] = [];
  [...texts].sort((a, b) => a.start - b.start).forEach((x) => { const lane = lanes.find((l) => l[l.length - 1].end <= x.start); if (lane) lane.push(x); else lanes.push([x]); });
  if (!lanes.length) lanes.push([]);
  const width = Math.max(1, duration * pps);
  const tick = pps >= 90 ? 1 : pps >= 40 ? 2 : 5;
  const clip = (c: { id: string; start: number; end: number }, type: "text" | "zoom" | "image", label: string, tone: string) => (
    <div key={c.id} onPointerDown={(e) => startDrag(e, { type, id: c.id }, "move")} title={label}
      className={`absolute top-1 flex h-6 cursor-grab items-center overflow-hidden rounded-md text-xs font-medium text-white ${tone} ${sel?.id === c.id ? "ring-2 ring-white" : ""}`} style={{ left: c.start * pps, width: Math.max(10, (c.end - c.start) * pps) }}>
      <span onPointerDown={(e) => startDrag(e, { type, id: c.id }, "l")} className="h-full w-2 shrink-0 cursor-ew-resize bg-black/25" />
      <span className="min-w-0 flex-1 truncate px-1">{label}</span>
      <span onPointerDown={(e) => startDrag(e, { type, id: c.id }, "r")} className="h-full w-2 shrink-0 cursor-ew-resize bg-black/25" />
    </div>
  );
  const laneLabel = "flex h-8 items-center gap-2 border-b border-line px-3 text-sm text-muted";
  const zone = safe === "none" ? null : SAFE[safe];
  const iconBtn = "grid size-9 place-items-center rounded-control hover:bg-subtle disabled:opacity-40";

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-bg">
      <header className="flex items-center gap-2 border-b border-line px-3 py-2">
        <button type="button" onClick={() => router.push("/app/content")} aria-label={t("back")} className="grid size-11 place-items-center rounded-control hover:bg-subtle"><ArrowLeft size={22} /></button>
        <div className="min-w-0 flex-1"><p className="text-xs text-muted">{t("title")}</p><h1 className="truncate font-semibold leading-tight" style={{ textWrap: "nowrap" }}>{item.title}</h1></div>
        <button type="button" onClick={() => travel("undo")} disabled={!stacks.undo || exporting} aria-label={t("undo")} className={iconBtn}><Undo2 size={19} /></button>
        <button type="button" onClick={() => travel("redo")} disabled={!stacks.redo || exporting} aria-label={t("redo")} className={iconBtn}><Redo2 size={19} /></button>
        <Button onClick={render} disabled={!edit || exporting} aria-busy={exporting}><Wand2 size={18} aria-hidden="true" />{exporting ? `${progress}%` : t("export")}</Button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* tool rail: left column on desktop, bottom tab bar on phones */}
        <nav aria-label={t("title")} className="order-4 flex shrink-0 justify-around border-t border-line bg-surface px-1 py-1 lg:order-none lg:w-[72px] lg:flex-col lg:justify-start lg:gap-1 lg:border-r lg:border-t-0 lg:px-1.5 lg:py-3">
          {TOOLS.map(({ id: tid, icon: Icon }) => (
            <button key={tid} type="button" aria-pressed={tool === tid} onClick={() => setTool(tid)} className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-control text-[11px] font-medium lg:flex-none lg:py-2 ${tool === tid ? "bg-brand-soft text-brand-ink" : "text-muted hover:bg-subtle"}`}>
              <Icon size={20} aria-hidden="true" />{t(`tool${tid[0].toUpperCase()}${tid.slice(1)}` as "toolText")}
            </button>
          ))}
        </nav>

        {/* tool panel */}
        <div className="order-3 min-h-0 flex-1 overflow-y-auto p-4 lg:order-none lg:w-[280px] lg:flex-none lg:border-r lg:border-line">
          {panel}
          {props && <div className="mt-5 border-t border-line pt-4 lg:hidden">{props}</div>}
        </div>

        {/* preview */}
        <div className="order-1 flex shrink-0 flex-col items-center gap-2 bg-subtle px-4 py-3 lg:order-none lg:min-h-0 lg:flex-1 lg:shrink lg:py-5">
          {(exporting || failed || result) && (
            <div className="w-full max-w-md">
              {exporting && <Notice>{t("renderNote")}</Notice>}
              {failed && <Notice tone="danger">{tc("errorBody")}</Notice>}
              {result && (
                <div className="flex flex-wrap items-center gap-2 rounded-card border border-ok bg-ok-soft p-3">
                  <p className="flex flex-1 items-center gap-2 font-semibold"><Check size={20} className="text-ok" aria-hidden="true" />{t("rendered")}</p>
                  <Button onClick={() => downloadBlob(result.blob, `${item.title.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60)}.${extensionFor(result.mime)}`)}><Download size={18} aria-hidden="true" />{tc("save")}</Button>
                  <Button variant="secondary" onClick={() => { updateWorkspace((w) => ({ ...w, items: w.items.map((i) => (i.id === item.id ? { ...i, status: "approved" } : i)) })); router.push("/app/content"); }}><Check size={18} aria-hidden="true" />{t("approve")}</Button>
                </div>
              )}
            </div>
          )}
          <div className="relative h-[36dvh] lg:h-auto lg:min-h-0 lg:flex-1" style={{ aspectRatio: `${OUT_W} / ${OUT_H}` }}>
            <canvas ref={canvasRef} width={OUT_W} height={OUT_H} className="size-full rounded-xl bg-black shadow-card" />
            {zone && (
              <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                <div className="absolute inset-x-0 top-0 border-b border-dashed border-white/70" style={{ height: `${zone.top * 100}%` }} />
                <div className="absolute inset-x-0 bottom-0 border-t border-dashed border-white/70" style={{ height: `${zone.bottom * 100}%` }} />
                <div className="absolute right-0 border-l border-dashed border-white/70" style={{ top: "45%", bottom: `${zone.bottom * 100}%`, width: `${zone.right * 100}%` }} />
              </div>
            )}
          </div>
          {src && <video ref={videoRef} src={src} playsInline preload="auto" className="hidden" onLoadedMetadata={onMeta} onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />}
          {edit && (
            <div className="flex w-full max-w-md items-center gap-3 lg:hidden">
              <button type="button" onClick={toggle} disabled={exporting} aria-label={playing ? t("pause") : t("play")} className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-bg disabled:opacity-50">{playing ? <Pause size={20} /> : <Play size={20} />}</button>
              <input type="range" aria-label={t("play")} min={edit.trimStart} max={edit.trimEnd} step={0.05} value={Math.min(Math.max(time, edit.trimStart), edit.trimEnd)} disabled={exporting} onChange={(e) => seek(Number(e.target.value))} className="h-8 min-w-0 flex-1 accent-[var(--brand)]" />
              <span className="w-14 shrink-0 text-right font-mono text-sm text-muted">{fmt(Math.max(0, time - edit.trimStart))}</span>
            </div>
          )}
        </div>

        {/* properties (desktop) */}
        <aside className="hidden w-[280px] shrink-0 overflow-y-auto border-l border-line p-4 lg:block">
          {props ?? (
            <>
              <h2 className={h}>{t("composition")}</h2>
              <p className="text-sm text-muted">{OUT_W} × {OUT_H} · 30 fps · {edit ? fmt(edit.trimEnd - edit.trimStart) : "–"}</p>
              <p className="mt-4 text-sm leading-relaxed text-muted">{t("selectHint")}</p>
            </>
          )}
          <div className="mt-5 border-t border-line pt-4">
            <label htmlFor="ed-safe" className="mb-1.5 block text-sm font-medium">{t("safeZones")}</label>
            <select id="ed-safe" value={safe} onChange={(e) => setSafe(e.target.value as Safe)} className={`${inputClass} !min-h-10`}>
              <option value="none">{t("safeNone")}</option><option value="tiktok">TikTok</option><option value="reels">Instagram Reels</option><option value="shorts">YouTube Shorts</option>
            </select>
            <p className="mt-2 text-sm leading-relaxed text-muted">{t("safeNote")}</p>
          </div>
        </aside>
      </div>

      {/* timeline (desktop) */}
      {edit && (
        <div className="hidden shrink-0 border-t border-line bg-surface lg:block">
          <div className="flex items-center gap-2 border-b border-line px-3 py-1.5">
            <button type="button" onClick={() => seek(edit.trimStart)} aria-label={t("start")} className={iconBtn}><SkipBack size={18} /></button>
            <button type="button" onClick={toggle} disabled={exporting} aria-label={playing ? t("pause") : t("play")} className="grid size-9 place-items-center rounded-control bg-ink text-bg disabled:opacity-50">{playing ? <Pause size={18} /> : <Play size={18} />}</button>
            <span className="font-mono text-sm">{fmt(time)} <span className="text-muted">/ {fmt(duration)}</span></span>
            <span className="mx-2 h-5 w-px bg-line" />
            <button type="button" onClick={() => { setTool("text"); addText("headline"); }} disabled={exporting} className="inline-flex min-h-9 items-center gap-1.5 rounded-control px-2 text-sm hover:bg-subtle"><Type size={16} aria-hidden="true" />{t("toolText")}</button>
            <button type="button" onClick={() => { setTool("zoom"); addZoom(); }} disabled={exporting} className="inline-flex min-h-9 items-center gap-1.5 rounded-control px-2 text-sm hover:bg-subtle"><ZoomIn size={16} aria-hidden="true" />{t("addZoom")}</button>
            <button type="button" onClick={removeSel} disabled={exporting || !sel || sel.type === "caption"} className="inline-flex min-h-9 items-center gap-1.5 rounded-control px-2 text-sm hover:bg-subtle disabled:opacity-40"><Trash2 size={16} aria-hidden="true" />{tc("delete")}</button>
            <input type="range" aria-label={t("timelineZoom")} min={20} max={200} value={pps} onChange={(e) => setPps(Number(e.target.value))} className="ml-auto h-6 w-36 accent-[var(--brand)]" />
          </div>
          <div className="flex max-h-[34dvh] overflow-y-auto">
            <div className="w-[150px] shrink-0 border-r border-line">
              <div className="h-6 border-b border-line" />
              {lanes.map((_, i) => <div key={i} className={laneLabel}>{i === 0 && <><Type size={15} aria-hidden="true" />{t("toolText")}</>}</div>)}
              <div className={laneLabel}><Captions size={15} aria-hidden="true" />{t("captions")}</div>
              <div className={laneLabel}><ImagePlus size={15} aria-hidden="true" />{t("toolGraphics")}</div>
              <div className={laneLabel}><ZoomIn size={15} aria-hidden="true" />{t("toolZoom")}</div>
              <div className={laneLabel}><Scissors size={15} aria-hidden="true" />{t("trackVideo")}</div>
            </div>
            <div className="min-w-0 flex-1 overflow-x-auto">
              <div className="relative" style={{ width: width + 24 }} onPointerDown={(e) => { setSel(null); seek(Math.min(duration, Math.max(0, (e.clientX - e.currentTarget.getBoundingClientRect().left) / pps))); }}>
                <div className="relative h-6 border-b border-line">
                  {Array.from({ length: Math.floor(duration / tick) + 1 }, (_, i) => <span key={i} className="absolute top-0 h-full border-l border-line pl-1 font-mono text-[11px] leading-6 text-muted" style={{ left: i * tick * pps }}>{Math.floor((i * tick) / 60)}:{String((i * tick) % 60).padStart(2, "0")}</span>)}
                </div>
                {lanes.map((lane, i) => <div key={i} className="relative h-8 border-b border-line">{lane.map((x) => clip(x, "text", x.text, x.kind === "headline" ? "bg-violet-600" : x.kind === "label" ? "bg-amber-600" : x.kind === "number" ? "bg-rose-600" : "bg-teal-600"))}</div>)}
                <div className={`relative h-8 border-b border-line ${edit.captionsOn ? "" : "opacity-40"}`}>
                  {timing.captions.map((c, i) => (
                    <button key={i} type="button" title={c.text} onPointerDown={(e) => e.stopPropagation()} onClick={() => { setSel({ type: "caption", id: String(i) }); seek(c.start + 0.01); }}
                      className={`absolute top-1 h-6 truncate rounded-md bg-amber-500 px-1.5 text-left text-xs font-medium text-black ${selCap === i ? "ring-2 ring-white" : ""}`} style={{ left: c.start * pps, width: Math.max(8, (c.end - c.start) * pps - 2) }}>{c.text}</button>
                  ))}
                </div>
                <div className="relative h-8 border-b border-line">{images.map((x) => clip(x, "image", x.prompt ?? t("gfxOwn"), "bg-fuchsia-600"))}</div>
                <div className="relative h-8 border-b border-line">{zooms.map((z) => clip(z, "zoom", `${Math.round(z.from * 100)}% → ${Math.round(z.to * 100)}%`, "bg-sky-600"))}</div>
                <div className="relative h-8">
                  <div className="absolute inset-y-1 left-0 rounded-md bg-line" style={{ width }} />
                  <div className="absolute inset-y-1 flex justify-between rounded-md bg-brand/70" style={{ left: edit.trimStart * pps, width: (edit.trimEnd - edit.trimStart) * pps }}>
                    <span onPointerDown={(e) => startDrag(e, { type: "trim", id: "trim" }, "l")} className="h-full w-2.5 cursor-ew-resize rounded-l-md bg-white/80" />
                    <span onPointerDown={(e) => startDrag(e, { type: "trim", id: "trim" }, "r")} className="h-full w-2.5 cursor-ew-resize rounded-r-md bg-white/80" />
                  </div>
                </div>
                <div ref={playhead} className="pointer-events-none absolute inset-y-0 left-0 w-0.5 bg-danger" />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
