"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowLeft, Check, Download, Pause, Play, Wand2 } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/Button";
import { Field, Notice, inputClass } from "@/components/ui/primitives";
import { useWorkspace, updateWorkspace, uid, type EditSettings, type TakeMeta } from "@/lib/store/workspace";
import { downloadBlob, extensionFor, loadTake, saveTake } from "@/lib/store/media";
import { OUT_H, OUT_W, chunkScript, drawFrame, timeCaptions } from "@/lib/studio/render";

const MIME = ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, "0")}.${Math.floor((s % 1) * 10)}`;

/**
 * Video editor v1 (phone and desktop): trim, a hook title, captions in the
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
  const audioRef = useRef<{ ctx: AudioContext; dest: MediaStreamAudioDestinationNode } | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [edit, setEdit] = useState<EditSettings | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<{ blob: Blob; mime: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const exporting = progress !== null;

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
    setEdit((prev) => prev ?? item.edit ?? {
      trimStart: 0, trimEnd: d, hookOn: true, hookText: item.format === "qa" && item.question ? item.question : item.title,
      captionsOn: true, captionStyle: ws.brandKit.captionStyle, captions: chunks.map((c) => c.text),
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
        if (ctx) drawFrame(ctx, v, v.currentTime, s.edit, s.timing.captions, s.brand);
        if (!s.exporting && !v.paused && v.currentTime >= s.edit.trimEnd) { v.pause(); v.currentTime = s.edit.trimStart; }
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

  const patch = (p: Partial<EditSettings>) => { setResult(null); setEdit((e) => (e ? { ...e, ...p } : e)); };
  const seek = (s: number) => { const v = videoRef.current; if (v) { v.currentTime = s; setTime(s); } };
  const toggle = () => {
    const v = videoRef.current;
    if (!v || !edit) return;
    if (v.paused) { if (v.currentTime < edit.trimStart || v.currentTime >= edit.trimEnd - 0.05) v.currentTime = edit.trimStart; void v.play(); } else v.pause();
  };

  const render = useCallback(async () => {
    const v = videoRef.current, c = canvasRef.current;
    if (!v || !c || !edit || !item) return;
    setFailed(false); setResult(null);
    try {
      v.pause();
      // Route the video's sound into the recording (and still to the speakers).
      if (!audioRef.current) {
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new Ctx();
        const source = ctx.createMediaElementSource(v);
        const dest = ctx.createMediaStreamDestination();
        source.connect(dest);
        source.connect(ctx.destination);
        audioRef.current = { ctx, dest };
      }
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
  }, [edit, item, take]);

  if (!ws) return <div className="grid h-dvh place-items-center text-muted">{tc("loading")}</div>;
  if (!item || !take) {
    return (
      <div className="grid h-dvh place-items-center px-6 text-center">
        <div><p className="text-xl font-semibold">{t("noTake")}</p><Button className="mt-6" onClick={() => router.push("/app/content")}>{t("back")}</Button></div>
      </div>
    );
  }
  const section = "rounded-card border border-line bg-surface p-4";
  const h = "mb-3 text-[13px] font-semibold uppercase tracking-[0.1em] text-muted";
  const active = timing.captions.findIndex((c) => time >= c.start && time < c.end);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-bg">
      <header className="flex items-center gap-2 border-b border-line px-3 py-2">
        <button type="button" onClick={() => router.push("/app/content")} aria-label={t("back")} className="grid size-11 place-items-center rounded-control hover:bg-subtle"><ArrowLeft size={22} /></button>
        <div className="min-w-0 flex-1"><p className="text-xs text-muted">{t("title")}</p><h1 className="truncate font-semibold leading-tight">{item.title}</h1></div>
        <Button onClick={render} disabled={!edit || exporting} aria-busy={exporting}><Wand2 size={18} aria-hidden="true" /><span className="hidden sm:inline">{exporting ? t("rendering", { percent: progress ?? 0 }) : t("render")}</span><span className="sm:hidden">{exporting ? `${progress}%` : t("render")}</span></Button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* preview */}
        <div className="flex shrink-0 flex-col items-center justify-center gap-2 bg-subtle px-4 py-3 lg:order-2 lg:flex-1 lg:py-6">
          <canvas ref={canvasRef} width={OUT_W} height={OUT_H} className="h-[38dvh] w-auto rounded-2xl bg-black shadow-card lg:h-[min(72dvh,760px)]" style={{ aspectRatio: `${OUT_W} / ${OUT_H}` }} />
          {src && <video ref={videoRef} src={src} playsInline preload="auto" className="hidden" onLoadedMetadata={onMeta} onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />}
          {edit && (
            <div className="flex w-full max-w-md items-center gap-3">
              <button type="button" onClick={toggle} disabled={exporting} aria-label={playing ? t("pause") : t("play")} className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-bg disabled:opacity-50">{playing ? <Pause size={20} /> : <Play size={20} />}</button>
              <input type="range" aria-label={t("play")} min={edit.trimStart} max={edit.trimEnd} step={0.05} value={Math.min(Math.max(time, edit.trimStart), edit.trimEnd)} disabled={exporting} onChange={(e) => seek(Number(e.target.value))} className="h-8 min-w-0 flex-1 accent-[var(--brand)]" />
              <span className="w-14 shrink-0 text-right font-mono text-sm text-muted">{fmt(Math.max(0, time - edit.trimStart))}</span>
            </div>
          )}
        </div>

        {/* controls */}
        {edit && (
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 lg:order-1 lg:w-[420px] lg:flex-none lg:border-r lg:border-line">
            {exporting && <Notice>{t("renderNote")}</Notice>}
            {failed && <Notice tone="danger">{tc("errorBody")}</Notice>}
            {result && (
              <div className="rounded-card border border-ok bg-ok-soft p-4">
                <p className="flex items-center gap-2 font-semibold"><Check size={20} className="text-ok" aria-hidden="true" />{t("rendered")}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button onClick={() => downloadBlob(result.blob, `${item.title.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60)}.${extensionFor(result.mime)}`)}><Download size={18} aria-hidden="true" />{tc("save")}</Button>
                  <Button variant="secondary" onClick={() => { updateWorkspace((w) => ({ ...w, items: w.items.map((i) => (i.id === item.id ? { ...i, status: "approved" } : i)) })); router.push("/app/content"); }}><Check size={18} aria-hidden="true" />{t("approve")}</Button>
                </div>
              </div>
            )}

            <section className={section}>
              <h2 className={h}>{t("trim")}</h2>
              {(["trimStart", "trimEnd"] as const).map((k) => (
                <label key={k} className="mb-2 block">
                  <span className="flex justify-between text-[15px]"><span>{t(k === "trimStart" ? "start" : "end")}</span><span className="font-mono text-muted">{fmt(edit[k])}</span></span>
                  <input type="range" min={0} max={duration} step={0.05} value={edit[k]} disabled={exporting}
                    onChange={(e) => { const val = Number(e.target.value); patch(k === "trimStart" ? { trimStart: Math.min(val, edit.trimEnd - 0.5) } : { trimEnd: Math.max(val, edit.trimStart + 0.5) }); seek(k === "trimStart" ? Math.min(val, edit.trimEnd - 0.5) : Math.max(val - 1, edit.trimStart)); }}
                    className="h-8 w-full accent-[var(--brand)]" />
                </label>
              ))}
            </section>

            <section className={section}>
              <h2 className={h}>{t("hook")}</h2>
              <label className="flex min-h-11 items-center gap-3 text-[15px]"><input type="checkbox" checked={edit.hookOn} disabled={exporting} onChange={(e) => patch({ hookOn: e.target.checked })} className="size-5 accent-[var(--brand)]" />{t("hookOn")}</label>
              {edit.hookOn && (
                <Field label={t("hookText")} htmlFor="ed-hook">
                  <textarea id="ed-hook" rows={2} value={edit.hookText} disabled={exporting} onChange={(e) => patch({ hookText: e.target.value })} onFocus={() => seek(edit.trimStart)} className={`${inputClass} py-2.5`} />
                </Field>
              )}
            </section>

            <section className={section}>
              <h2 className={h}>{t("captions")}</h2>
              <label className="flex min-h-11 items-center gap-3 text-[15px]"><input type="checkbox" checked={edit.captionsOn} disabled={exporting} onChange={(e) => patch({ captionsOn: e.target.checked })} className="size-5 accent-[var(--brand)]" />{t("captionsOn")}</label>
              {edit.captionsOn && (
                <>
                  <div className="mb-3 grid grid-cols-3 gap-2" role="group" aria-label={t("style")}>
                    {(["clean", "bold", "highlight"] as const).map((s) => (
                      <button key={s} type="button" aria-pressed={edit.captionStyle === s} disabled={exporting} onClick={() => patch({ captionStyle: s })}
                        className={`min-h-11 rounded-control border px-1 text-sm font-medium ${edit.captionStyle === s ? "border-brand bg-brand-soft text-brand-ink" : "border-line-strong"}`}>
                        {to(`caption${s[0].toUpperCase()}${s.slice(1)}` as "captionClean")}
                      </button>
                    ))}
                  </div>
                  <p className="mb-2 text-sm text-muted">{timing.timed ? t("timed") : t("even")} {t("captionsHint")}</p>
                  <ul className="space-y-1.5">
                    {timing.captions.map((c, i) => (
                      <li key={i} className="flex items-center gap-2">
                        <button type="button" onClick={() => seek(c.start + 0.01)} disabled={exporting} className={`w-14 shrink-0 rounded-md py-1 text-center font-mono text-xs ${i === active ? "bg-brand text-on-brand" : "bg-subtle text-muted"}`}>{fmt(Math.max(0, c.start - edit.trimStart))}</button>
                        <input aria-label={`${t("captions")} ${i + 1}`} value={edit.captions[i] ?? c.text} disabled={exporting} onFocus={() => seek(c.start + 0.01)}
                          onChange={(e) => { const next = chunks.map((ch, j) => edit.captions[j] ?? ch.text); next[i] = e.target.value; patch({ captions: next }); }}
                          className={`${inputClass} !min-h-10 min-w-0 flex-1 !px-2.5 text-[15px]`} />
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
