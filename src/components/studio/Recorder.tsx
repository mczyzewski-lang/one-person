"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, Download, Mic, MicOff, Pause, Play, RotateCcw, Settings2, SwitchCamera, Upload, Volume2, X } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { ScriptAligner } from "@/lib/teleprompter/align";
import { useWorkspace, updateWorkspace, getWorkspace, estSeconds, uid, type ContentItem, type PrompterMode, type TakeMeta } from "@/lib/store/workspace";
import { downloadBlob, extensionFor, saveTake } from "@/lib/store/media";
import { settleStt } from "@/lib/stt/billing";
import { startScribe } from "@/lib/stt/scribe";
import { startBrowserStt } from "@/lib/stt/browser";
import { SttNoCredits, SttNotConfigured, type SttCallbacks, type SttSession, type SttState } from "@/lib/stt/types";
import { track } from "@/lib/analytics/events";
import { PrompterView, type PrompterHandle } from "./PrompterView";

type Phase = "permission" | "ready" | "countdown" | "recording" | "review" | "done";
interface Pending { blob: Blob; mimeType: string; durationMs: number; mode: PrompterMode; meta: TakeMeta["alignment"]; provider: TakeMeta["sttProvider"] }

const MIME_CANDIDATES = ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
const pickMime = () => MIME_CANDIDATES.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) ?? "";
const isInAppBrowser = () => /FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|BytedanceWebview|LinkedInApp|Line\//i.test(navigator.userAgent);
const fmtTime = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

/**
 * Recording Studio (mobile-first, also used on desktop).
 * Recording (MediaRecorder) and voice tracking (speech-to-text + alignment)
 * are separate processes sharing one microphone stream: a failure of voice
 * tracking never stops the recording, it only changes the prompter mode.
 */
export function Recorder() {
  const t = useTranslations("app.studio");
  const tc = useTranslations("common");
  const router = useRouter();
  const params = useSearchParams();
  const { ws } = useWorkspace();

  const ids = useMemo(() => (params.get("ids") ?? "").split(",").filter(Boolean), [params]);
  // The queue is frozen when the session starts, so accepting a take does not reshuffle it.
  const [queue, setQueue] = useState<ContentItem[] | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time snapshot once the workspace has loaded
    if (ws && !queue) setQueue(ids.map((id) => ws.items.find((i) => i.id === id)).filter((i): i is ContentItem => !!i));
  }, [ws, ids, queue]);

  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>("permission");
  const [mode, setMode] = useState<PrompterMode>("voice");
  const [prefs, setPrefs] = useState({ fontSize: 28, width: 92, opacity: 55, top: 4, speed: 140 });
  const [wordIndex, setWordIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [lost, setLost] = useState(false);
  const [sttState, setSttState] = useState<SttState | "off">("off");
  const [, setProvider] = useState<TakeMeta["sttProvider"]>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<"denied" | "nodevice" | "unsupported" | null>(null);
  const [count, setCount] = useState(3);
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [showSettings, setShowSettings] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [saved, setSaved] = useState(0);
  const [saveFailed, setSaveFailed] = useState(false);
  const [spontaneous, setSpontaneous] = useState(false);
  const [caps, setCaps] = useState<{ stt: boolean; tts: boolean } | null>(null);
  const [inApp, setInApp] = useState(false);
  const [copied, setCopied] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceIds, setDeviceIds] = useState<{ video?: string; audio?: string }>({});

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const alignerRef = useRef<ScriptAligner | null>(null);
  const sttRef = useRef<SttSession | null>(null);
  const prompterRef = useRef<PrompterHandle>(null);
  const clockRef = useRef({ start: 0, pausedAt: 0, pausedTotal: 0 });
  const ledgerKeyRef = useRef<string | null>(null);
  const modeRef = useRef(mode);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  const providerRef = useRef<TakeMeta["sttProvider"]>(null);
  const lastStatsRef = useRef<{ reconnects: number } | null>(null);
  const meterRef = useRef<{ ctx: AudioContext; analyser: AnalyserNode } | null>(null);
  const wakeRef = useRef<{ release(): Promise<void> } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cropRef = useRef<(() => void) | null>(null);

  const item = queue?.[idx] ?? null;
  const words = useMemo(() => (item ? new ScriptAligner(item.script).words : []), [item]);
  const recTime = () => performance.now() - clockRef.current.start - clockRef.current.pausedTotal;

  /* ---- one-time setup ---- */
  useEffect(() => {
    // Browser capabilities are only known on the client, after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInApp(isInAppBrowser());
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") setError("unsupported");
    fetch("/api/capabilities").then((r) => r.json()).then(setCaps).catch(() => setCaps({ stt: false, tts: false }));
    const w = getWorkspace();
    if (w) { setPrefs({ fontSize: w.prompter.fontSize, width: w.prompter.width, opacity: w.prompter.opacity, top: w.prompter.top, speed: w.prompter.speed }); setMode(w.prompter.mode); }
    track("Recording Studio Opened");
    return () => {
      sttRef.current?.stop();
      try { if (recRef.current && recRef.current.state !== "inactive") recRef.current.stop(); } catch {}
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      meterRef.current?.ctx.close().catch(() => {});
      wakeRef.current?.release().catch(() => {});
      audioRef.current?.pause();
    };
  }, []);

  // Persist prompter preferences.
  useEffect(() => {
    const id = setTimeout(() => updateWorkspace((w) => ({ ...w, prompter: { ...prefs, mode } })), 400);
    return () => clearTimeout(id);
  }, [prefs, mode]);

  // Microphone level meter + elapsed clock.
  useEffect(() => {
    if (phase !== "ready" && phase !== "recording") return;
    const buf = new Uint8Array(256);
    const id = setInterval(() => {
      const m = meterRef.current;
      if (m) {
        m.analyser.getByteTimeDomainData(buf);
        let peak = 0;
        for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
        setLevel(Math.min(1, peak / 80));
      }
      if (phase === "recording" && !clockRef.current.pausedAt) setElapsed(recTime());
    }, 120);
    return () => clearInterval(id);
  }, [phase]);

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  /* ---- camera ---- */
  const openCamera = useCallback(async (face: "user" | "environment" = facing, ids: { video?: string; audio?: string } = deviceIds) => {
    setError(null);
    try {
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      const stream = await navigator.mediaDevices.getUserMedia({
        video: ids.video ? { deviceId: { exact: ids.video }, width: { ideal: 1920 }, height: { ideal: 1080 } } : { facingMode: face, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: { ...(ids.audio ? { deviceId: { exact: ids.audio } } : {}), echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play().catch(() => {}); }
      meterRef.current?.ctx.close().catch(() => {});
      try {
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new Ctx();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(analyser);
        meterRef.current = { ctx, analyser };
      } catch { meterRef.current = null; }
      navigator.mediaDevices.enumerateDevices().then(setDevices).catch(() => {});
      try { wakeRef.current = await (navigator as unknown as { wakeLock?: { request(type: "screen"): Promise<{ release(): Promise<void> }> } }).wakeLock?.request("screen") ?? null; } catch {}
      setPhase("ready");
    } catch (e) {
      const name = (e as DOMException)?.name;
      setError(name === "NotFoundError" || name === "OverconstrainedError" ? "nodevice" : "denied");
    }
  }, [facing, deviceIds]);

  /* ---- voice follow ---- */
  const fallback = useCallback((key: "fallbackNoKey" | "fallbackLost" | "noCredits") => {
    sttRef.current?.stop();
    sttRef.current = null;
    setSttState("off");
    modeRef.current = "constant";
    setMode("constant");
    prompterRef.current?.scrollToWord(alignerRef.current?.state.wordIndex ?? 0, true);
    setNotice(t(key, { mode: t("modeConstant") }));
  }, [t]);

  const startVoice = useCallback(async () => {
    const stream = streamRef.current;
    const aligner = alignerRef.current;
    if (!stream || !aligner || !item || sttRef.current) return;
    const apply = () => { const s = aligner.state; setWordIndex(s.wordIndex); setProgress(s.progress); setLost(s.lost); };
    const cb: SttCallbacks = {
      onPartial: (text) => { aligner.onPartial(text, recTime()); apply(); },
      onCommitted: (text) => { aligner.onCommitted(text, recTime()); apply(); },
      onState: (s) => { setSttState(s); if (s === "failed" && modeRef.current === "voice") fallback("fallbackLost"); },
    };
    setSttState("connecting");
    // The server reserves credits when it issues the token and settles on /api/stt/settle.
    const key = `stt:${uid()}`;
    const billing = { key, estMinutes: Math.max(2, Math.ceil((estSeconds(item.script) * 2) / 60)), projectId: item.id };
    try {
      if (!caps?.stt) throw new SttNotConfigured();
      sttRef.current = await startScribe(stream, item.language, cb, billing);
      ledgerKeyRef.current = key;
      providerRef.current = "elevenlabs"; setProvider("elevenlabs");
      track("Voice Follow Started", { provider: "elevenlabs", language: item.language });
    } catch (e) {
      if (e instanceof SttNoCredits) return fallback("noCredits");
      if (!(e instanceof SttNotConfigured)) void settleStt(key, 0);
      const session = e instanceof SttNotConfigured ? startBrowserStt(item.language, cb) : null;
      if (session) {
        sttRef.current = session;
        providerRef.current = "browser"; setProvider("browser");
        setNotice(t("fallbackBrowser"));
        track("Voice Follow Started", { provider: "browser", language: item.language });
      } else fallback(e instanceof SttNotConfigured ? "fallbackNoKey" : "fallbackLost");
    }
    // If recording was stopped while connecting, close the session again.
    if (recRef.current?.state === "inactive") { sttRef.current?.stop(); sttRef.current = null; }
  }, [item, caps, fallback, t]);

  const stopVoice = useCallback(() => {
    const stats = sttRef.current?.stats() ?? null;
    if (stats) lastStatsRef.current = stats;
    sttRef.current?.stop();
    sttRef.current = null;
    setSttState("off");
    const k = ledgerKeyRef.current;
    if (k) {
      ledgerKeyRef.current = null;
      const minutes = Math.max(0.1, Math.round((recTime() / 60000) * 10) / 10);
      void settleStt(k, minutes);
    }
    return stats;
  }, []);

  /* ---- recording ---- */
  const startRecording = useCallback(() => {
    const stream = streamRef.current;
    if (!stream || !item) return;
    chunksRef.current = [];
    const mimeType = pickMime();
    // A landscape camera (desktop webcam) is cropped to the 9:16 frame shown in the
    // preview, so the file matches what the user saw while recording.
    let recStream = stream;
    const el = videoRef.current;
    cropRef.current?.();
    cropRef.current = null;
    if (el && el.videoWidth > el.videoHeight && typeof HTMLCanvasElement.prototype.captureStream === "function") {
      const h = el.videoHeight;
      const w = Math.floor((h * 9) / 16 / 2) * 2;
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        let raf = 0;
        const draw = () => { ctx.drawImage(el, (el.videoWidth - w) / 2, 0, w, h, 0, 0, w, h); raf = requestAnimationFrame(draw); };
        draw();
        const cropped = canvas.captureStream(30);
        recStream = new MediaStream([...cropped.getVideoTracks(), ...stream.getAudioTracks()]);
        cropRef.current = () => { cancelAnimationFrame(raf); cropped.getTracks().forEach((tr) => tr.stop()); };
      }
    }
    let rec: MediaRecorder;
    try { rec = new MediaRecorder(recStream, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: 5_000_000 }); }
    catch { rec = new MediaRecorder(recStream); }
    recRef.current = rec;
    rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
    rec.onstop = () => {
      cropRef.current?.();
      cropRef.current = null;
      const stats = stopVoice();
      const type = rec.mimeType || mimeType || "video/webm";
      const blob = new Blob(chunksRef.current, { type });
      const a = alignerRef.current;
      setPending({
        blob, mimeType: type, durationMs: Math.round(recTime()), mode: modeRef.current, provider: providerRef.current,
        meta: a && a.events.length ? { events: a.events.length, reachedWord: a.state.wordIndex, totalWords: a.words.length, reconnects: (stats ?? lastStatsRef.current)?.reconnects ?? 0 } : null,
      });
      setPreviewUrl(URL.createObjectURL(blob));
      setPhase("review");
    };
    alignerRef.current = new ScriptAligner(item.script);
    setWordIndex(0); setProgress(0); setElapsed(0); setPaused(false); setProvider(null); providerRef.current = null;
    prompterRef.current?.scrollToWord(0, true);
    clockRef.current = { start: performance.now(), pausedAt: 0, pausedTotal: 0 };
    rec.start(1000);
    setPhase("recording");
    if (modeRef.current === "voice" && !spontaneous) void startVoice();
  }, [item, spontaneous, startVoice, stopVoice]);

  const begin = () => {
    setNotice(null);
    audioRef.current?.pause();
    setPhase("countdown");
    setCount(3);
  };
  useEffect(() => {
    if (phase !== "countdown") return;
    if (count === 0) return startRecording();
    const id = setTimeout(() => setCount((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [phase, count, startRecording]);

  const stop = () => { try { recRef.current?.stop(); } catch {} };
  const togglePause = () => {
    const rec = recRef.current;
    if (!rec) return;
    if (rec.state === "recording") { rec.pause(); clockRef.current.pausedAt = performance.now(); sttRef.current?.setMuted(true); setPaused(true); }
    else if (rec.state === "paused") { rec.resume(); clockRef.current.pausedTotal += performance.now() - clockRef.current.pausedAt; clockRef.current.pausedAt = 0; sttRef.current?.setMuted(false); setPaused(false); }
  };

  /** Switching modes never touches the MediaRecorder. */
  const changeMode = (next: PrompterMode) => {
    if (next === mode) return;
    const at = mode === "voice" ? wordIndex : prompterRef.current?.wordAtReadingLine() ?? 0;
    modeRef.current = next;
    setMode(next);
    setNotice(null);
    if (next === "voice") {
      alignerRef.current?.seek(at, recTime());
      setWordIndex(at);
      if (phase === "recording" && !spontaneous) void startVoice();
    } else {
      prompterRef.current?.scrollToWord(at, true);
      if (phase === "recording") stopVoice();
    }
  };

  const retake = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null); setPending(null); setSaveFailed(false); setNotice(null);
    setPhase(streamRef.current ? "ready" : "permission");
    if (videoRef.current && streamRef.current) { videoRef.current.srcObject = streamRef.current; videoRef.current.play().catch(() => {}); }
  };

  const accept = async () => {
    if (!pending || !item) return;
    const id = uid();
    let stored = true;
    try { await saveTake(id, pending.blob); } catch { stored = false; }
    // Keep where the speaker was in the script over time: the editor times captions with it.
    const timeline = (alignerRef.current?.events ?? []).filter((e) => e.kind !== "reset").map((e) => [Math.round(e.tMs), e.wordIndex] as [number, number]).slice(0, 900);
    const take: TakeMeta = { timeline: pending.meta && timeline.length > 3 ? timeline : undefined, id, createdAt: new Date().toISOString(), durationMs: pending.durationMs, mimeType: pending.mimeType, sizeBytes: pending.blob.size, mode: pending.mode, sttProvider: pending.provider, alignment: pending.meta, stored };
    const firstEver = !getWorkspace()?.items.some((i) => i.takes.length);
    updateWorkspace((w) => ({ ...w, items: w.items.map((i) => (i.id === item.id ? { ...i, status: "recorded", takes: [...i.takes, take] } : i)) }));
    if (firstEver) track("First Video Recorded", { mode: pending.mode, provider: pending.provider });
    if (!stored) { setSaveFailed(true); return; }
    advance();
  };
  const advance = () => {
    setSaved((n) => n + 1);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null); setPending(null); setSaveFailed(false); setSpontaneous(false);
    if (queue && idx + 1 < queue.length) { setIdx(idx + 1); setPhase(streamRef.current ? "ready" : "permission"); }
    else { streamRef.current?.getTracks().forEach((tr) => tr.stop()); streamRef.current = null; setPhase("done"); }
  };

  const onUpload = (file: File | undefined) => {
    if (!file) return;
    setPending({ blob: file, mimeType: file.type || "video/mp4", durationMs: 0, mode: "manual", provider: null, meta: null });
    setPreviewUrl(URL.createObjectURL(file));
    setPhase("review");
  };

  const playQuestion = async () => {
    if (!item?.question) return;
    try {
      const res = await fetch("/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: item.question }) });
      if (!res.ok) throw new Error();
      const url = URL.createObjectURL(await res.blob());
      audioRef.current?.pause();
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
    } catch { setNotice(t("questionTtsOff")); }
  };

  const exit = () => {
    if ((phase === "recording" || phase === "review") && !window.confirm(t("exitConfirm"))) return;
    router.push("/app/content");
  };

  /* ---- render ---- */
  if (!ws || !queue) return <div className="grid h-dvh place-items-center bg-black text-white/70">{tc("loading")}</div>;
  if (!item && phase !== "done") {
    return (
      <div className="grid h-dvh place-items-center bg-black px-6 text-center text-white">
        <div>
          <p className="text-xl font-semibold">{t("empty")}</p>
          <button type="button" onClick={() => router.push("/app/content")} className="mt-6 min-h-12 rounded-control bg-white px-6 font-semibold text-black">{t("backToContent")}</button>
        </div>
      </div>
    );
  }

  const mirrored = facing === "user" && !deviceIds.video;
  const live = phase === "ready" || phase === "countdown" || phase === "recording";
  const voiceActive = phase === "recording" && mode === "voice" && !spontaneous;
  const statusLabel = !voiceActive ? null : sttState === "listening" ? t("listening") : sttState === "reconnecting" ? t("reconnecting") : sttState === "connecting" ? t("connecting") : t("voiceOff");
  const chip = "inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-[13px] font-medium text-white backdrop-blur";

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-black text-white">
      <div className="relative h-dvh w-full overflow-hidden bg-[#0d0d16] sm:aspect-[9/16] sm:w-auto sm:max-w-full">
        <video ref={videoRef} muted playsInline autoPlay className={`absolute inset-0 size-full object-cover ${live ? "" : "hidden"}`} style={mirrored ? { transform: "scaleX(-1)" } : undefined} />

        {/* top bar */}
        <div className="absolute inset-x-0 top-0 z-20 flex items-center gap-2 px-3 pt-[max(0.5rem,env(safe-area-inset-top))]">
          <button type="button" onClick={exit} aria-label={t("exit")} className="grid size-11 place-items-center rounded-full bg-black/55 backdrop-blur"><X size={22} /></button>
          {queue.length > 1 && phase !== "done" && <span className={chip}>{t("scriptOf", { current: idx + 1, total: queue.length })}</span>}
          {phase === "recording" && <span className={`${chip} font-mono`}><span className={`size-2 rounded-full bg-red-500 ${paused ? "" : "animate-pulse-soft"}`} />{fmtTime(elapsed)}</span>}
          <span className="flex-1" />
          {live && (
            <button type="button" onClick={() => setShowSettings(true)} aria-label={t("settings")} className="grid size-11 place-items-center rounded-full bg-black/55 backdrop-blur"><Settings2 size={21} /></button>
          )}
        </div>

        {/* permission / unsupported */}
        {phase === "permission" && (
          <div className="absolute inset-0 z-10 flex flex-col justify-center gap-4 overflow-y-auto px-6 pb-8 pt-20">
            {inApp && (
              <div className="rounded-2xl bg-amber-400/15 p-4 text-[15px] leading-snug">
                <p className="font-semibold">{t("inAppTitle")}</p>
                <p className="mt-1 text-white/85">{t("inAppBody")}</p>
                <button type="button" className="mt-3 min-h-11 rounded-control bg-white/15 px-4 font-semibold" onClick={() => navigator.clipboard?.writeText(window.location.href).then(() => setCopied(true)).catch(() => {})}>{copied ? t("copied") : t("copyLink")}</button>
              </div>
            )}
            <h1 className="text-3xl font-semibold leading-tight">{item?.title}</h1>
            {error === "unsupported" ? <p className="text-white/85">{t("unsupported")}</p> : (
              <>
                <p className="text-lg text-white/85">{t("permissionBody")}</p>
                <p className="text-sm text-white/65">{t("audioNotice")}</p>
                {error === "denied" && <p role="alert" className="rounded-xl bg-red-500/20 p-3 text-[15px]">{t("permissionDenied")}</p>}
                {error === "nodevice" && <p role="alert" className="rounded-xl bg-red-500/20 p-3 text-[15px]">{t("noDevice")}</p>}
                <button type="button" onClick={() => openCamera()} className="min-h-14 rounded-control bg-white px-6 text-lg font-semibold text-black">{t("allow")}</button>
              </>
            )}
            <label className="flex min-h-13 cursor-pointer items-center justify-center gap-2 rounded-control border border-white/30 px-6 font-semibold">
              <Upload size={19} aria-hidden="true" />{t("upload")}
              <input type="file" accept="video/*" capture="user" className="sr-only" onChange={(e) => onUpload(e.target.files?.[0])} />
            </label>
            <p className="text-center text-sm text-white/60">{t("uploadHint")}</p>
          </div>
        )}

        {/* prompter overlay — next to the camera */}
        {live && item && (
          <div className="absolute left-1/2 z-10 -translate-x-1/2" style={{ top: `calc(max(0.5rem, env(safe-area-inset-top)) + 3.25rem + ${prefs.top}dvh)`, width: `${prefs.width}%` }}>
            {item.format === "qa" && item.question && (
              <div className="mb-2 rounded-2xl bg-white/95 p-3 text-[#12122b]">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#5b2ee5]">{t("question")}</p>
                <p className="mt-0.5 text-[17px] font-semibold leading-snug">{item.question}</p>
                {phase === "ready" && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {caps?.tts && <button type="button" onClick={playQuestion} className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#5b2ee5] px-3.5 text-sm font-semibold text-white"><Volume2 size={16} aria-hidden="true" />{t("playQuestion")}</button>}
                    <button type="button" onClick={() => setSpontaneous(!spontaneous)} className="min-h-10 rounded-full border border-[#12122b]/25 px-3.5 text-sm font-semibold">{spontaneous ? t("withPrompter") : t("spontaneous")}</button>
                  </div>
                )}
                {phase === "ready" && caps && !caps.tts && <p className="mt-2 text-xs text-[#5b5b76]">{t("questionTtsOff")}</p>}
              </div>
            )}
            {!spontaneous && (
              <div className="rounded-2xl px-3.5 py-3 backdrop-blur-[2px]" style={{ background: `rgb(0 0 0 / ${prefs.opacity / 100})`, height: "min(38dvh, 340px)" }}>
                <div className="h-full" style={{ maskImage: "linear-gradient(to bottom, black 72%, transparent)", WebkitMaskImage: "linear-gradient(to bottom, black 72%, transparent)" }}>
                <PrompterView ref={prompterRef} words={words} wordIndex={wordIndex} mode={mode} running={phase === "recording" && !paused} fontSize={prefs.fontSize} speed={prefs.speed}
                  onWordTap={(i) => { alignerRef.current?.seek(i, recTime()); setWordIndex(i); setLost(false); }} />
                </div>
              </div>
            )}
            {lost && voiceActive && !notice && <p role="status" className="mt-2 rounded-xl bg-white/90 px-3 py-2 text-[13px] font-medium leading-snug text-black">{t("tapWord")}</p>}
            {notice && <p role="status" className="mt-2 rounded-xl bg-amber-400/90 px-3 py-2 text-[13px] font-medium leading-snug text-black">{notice}</p>}
          </div>
        )}

        {phase === "countdown" && (
          <div className="absolute inset-0 z-30 grid place-items-center bg-black/35" role="status" aria-live="assertive">
            <div className="text-center"><p className="text-sm font-medium text-white/85">{t("countdown")}</p><p key={count} className="animate-rise text-[120px] font-semibold leading-none">{count || ""}</p></div>
          </div>
        )}

        {/* bottom controls */}
        {(phase === "ready" || phase === "recording") && (
          <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/75 to-transparent px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-10">
            <div className="mb-3 flex items-center justify-center gap-2">
              {statusLabel && (
                <span className={chip}>
                  {sttState === "listening" ? <Mic size={14} className="animate-pulse-soft text-[#a990ff]" aria-hidden="true" /> : <MicOff size={14} aria-hidden="true" />}
                  {statusLabel}
                </span>
              )}
              <span className={chip} aria-label={t("micLevel")}>
                <Mic size={14} aria-hidden="true" />
                <span className="h-1.5 w-12 overflow-hidden rounded-full bg-white/25"><span className="block h-full rounded-full bg-emerald-400 transition-[width] duration-100" style={{ width: `${Math.round(level * 100)}%` }} /></span>
              </span>
            </div>
            {phase === "recording" && mode === "voice" && !spontaneous && (
              <div className="mx-auto mb-3 h-1 max-w-xs overflow-hidden rounded-full bg-white/25" role="progressbar" aria-label={t("progress")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
                <div className="h-full rounded-full bg-white transition-[width] duration-300" style={{ width: `${progress * 100}%` }} />
              </div>
            )}
            {!spontaneous && (
              <div className="mx-auto mb-4 grid max-w-sm grid-cols-3 rounded-full bg-black/55 p-1 backdrop-blur" role="group" aria-label={t("settings")}>
                {(["voice", "constant", "manual"] as const).map((m) => (
                  <button key={m} type="button" aria-pressed={mode === m} onClick={() => changeMode(m)} className={`min-h-10 rounded-full px-1 text-[13px] font-semibold leading-tight ${mode === m ? "bg-white text-black" : "text-white/85"}`}>
                    {t(m === "voice" ? "modeVoice" : m === "constant" ? "modeConstant" : "modeManual")}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center justify-center gap-8">
              <span className="size-12">
                {phase === "recording" && (
                  <button type="button" onClick={togglePause} aria-label={paused ? t("resume") : t("pause")} className="grid size-12 place-items-center rounded-full bg-white/20 backdrop-blur">{paused ? <Play size={22} /> : <Pause size={22} />}</button>
                )}
              </span>
              {phase === "ready" ? (
                <button type="button" onClick={begin} aria-label={t("record")} className="grid size-20 place-items-center rounded-full border-4 border-white"><span className="size-[60px] rounded-full bg-red-500" /></button>
              ) : (
                <button type="button" onClick={stop} aria-label={t("stop")} className="grid size-20 place-items-center rounded-full border-4 border-white"><span className="size-7 rounded-md bg-red-500" /></button>
              )}
              <span className="size-12">
                {phase === "ready" && (
                  <button type="button" onClick={() => { const f = facing === "user" ? "environment" : "user"; setFacing(f); setDeviceIds({}); void openCamera(f, {}); }} aria-label={t("switchCamera")} className="grid size-12 place-items-center rounded-full bg-white/20 backdrop-blur"><SwitchCamera size={22} /></button>
                )}
              </span>
            </div>
          </div>
        )}

        {/* review */}
        {phase === "review" && pending && previewUrl && (
          <div className="absolute inset-0 z-10 flex flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-20">
            <h1 className="mb-3 text-xl font-semibold">{t("reviewTitle")}</h1>
            <video src={previewUrl} controls playsInline className="min-h-0 flex-1 rounded-2xl bg-black object-contain" />
            {saveFailed && <p role="alert" className="mt-3 rounded-xl bg-red-500/25 p-3 text-[15px]">{t("saveFailed")}</p>}
            <div className="mt-4 grid grid-cols-[1fr_auto_1.4fr] gap-2">
              <button type="button" onClick={retake} className="flex min-h-14 items-center justify-center gap-2 rounded-control bg-white/15 font-semibold"><RotateCcw size={19} aria-hidden="true" />{t("retake")}</button>
              <button type="button" aria-label={t("download")} onClick={() => downloadBlob(pending.blob, `${item?.title.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60) ?? "take"}.${extensionFor(pending.mimeType)}`)} className="grid min-h-14 w-14 place-items-center rounded-control bg-white/15"><Download size={21} /></button>
              {saveFailed
                ? <button type="button" onClick={advance} className="flex min-h-14 items-center justify-center gap-2 rounded-control bg-white font-semibold text-black">{tc("continue")}</button>
                : <button type="button" onClick={accept} className="flex min-h-14 items-center justify-center gap-2 rounded-control bg-white font-semibold text-black"><Check size={20} aria-hidden="true" />{idx + 1 < queue.length ? t("acceptNext") : t("accept")}</button>}
            </div>
          </div>
        )}

        {phase === "done" && (
          <div className="absolute inset-0 z-10 grid place-items-center px-6 text-center">
            <div>
              <span className="mx-auto mb-5 grid size-16 place-items-center rounded-full bg-emerald-500/20 text-emerald-300"><Check size={32} /></span>
              <h1 className="text-3xl font-semibold">{t("sessionDone")}</h1>
              <p className="mx-auto mt-3 max-w-sm text-white/80">{t("sessionDoneBody", { count: saved })}</p>
              <p className="mt-2 text-sm text-white/60">{t("saved")}</p>
              <button type="button" onClick={() => router.push("/app/content")} className="mt-8 min-h-14 rounded-control bg-white px-8 text-lg font-semibold text-black">{t("backToContent")}</button>
            </div>
          </div>
        )}

        {/* settings sheet */}
        {showSettings && (
          <div className="absolute inset-0 z-40" role="dialog" aria-modal="true" aria-label={t("settings")}>
            <button type="button" className="absolute inset-0 bg-black/40" aria-label={tc("close")} onClick={() => setShowSettings(false)} />
            <div className="absolute inset-x-0 bottom-0 max-h-[80%] overflow-y-auto rounded-t-3xl bg-[#13131d] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-semibold">{t("settings")}</h2><button type="button" onClick={() => setShowSettings(false)} aria-label={tc("close")} className="grid size-11 place-items-center"><X size={22} /></button></div>
              {([
                ["fontSize", t("textSize"), 18, 52, 1], ["width", t("textWidth"), 55, 100, 1], ["opacity", t("opacity"), 0, 90, 5], ["top", t("position"), 0, 40, 1], ["speed", t("speed"), 60, 260, 5],
              ] as const).map(([key, label, min, max, step]) => (
                <label key={key} className="mb-4 block">
                  <span className="mb-1 flex justify-between text-[15px]"><span>{label}</span><span className="font-mono text-white/60">{prefs[key]}</span></span>
                  <input type="range" min={min} max={max} step={step} value={prefs[key]} onChange={(e) => setPrefs({ ...prefs, [key]: Number(e.target.value) })} className="h-8 w-full accent-[#a990ff]" />
                </label>
              ))}
              {phase === "ready" && (["videoinput", "audioinput"] as const).map((kind) => {
                const list = devices.filter((d) => d.kind === kind && d.deviceId);
                if (list.length < 2) return null;
                const k = kind === "videoinput" ? "video" : "audio";
                return (
                  <label key={kind} className="mb-4 block text-[15px]">
                    <span className="mb-1 block">{t(kind === "videoinput" ? "camera" : "microphone")}</span>
                    {/* eslint-disable-next-line react-hooks/refs -- openCamera only touches refs when the handler runs */}
                    <select value={deviceIds[k] ?? ""} onChange={(e) => { const next = { ...deviceIds, [k]: e.target.value || undefined }; setDeviceIds(next); void openCamera(facing, next); }} className="min-h-12 w-full rounded-control bg-white/10 px-3">
                      <option value="">—</option>
                      {list.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `${i + 1}`}</option>)}
                    </select>
                  </label>
                );
              })}
              <p className="text-xs leading-snug text-white/55">{t("audioNotice")} {caps?.stt ? t("sttScribe") : t("sttBrowser")}.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
