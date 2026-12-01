"use client";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, Mic, Plus, Sparkles, Square, Trash2 } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button, buttonClass } from "@/components/ui/Button";
import { Badge, Card, Notice } from "@/components/ui/primitives";
import { PageTitle, formatCredits } from "./AppShell";
import { useWorkspace, getWorkspace, updateWorkspace, applyServerLedger, uid, estSeconds, type ContentItem, type ThoughtNote } from "@/lib/store/workspace";
import { settleStt } from "@/lib/stt/billing";
import { operationPricing } from "@/lib/credits/pricing";
import { startScribe } from "@/lib/stt/scribe";
import { startBrowserStt } from "@/lib/stt/browser";
import { SttNoCredits, type SttCallbacks, type SttSession } from "@/lib/stt/types";

interface Result { summary: string; themes: string[]; items: { title: string; format: "hook" | "qa"; question: string; script: string }[] }
type ErrorKey = "errEmpty" | "errNotConfigured" | "errGeneric" | "errCredits" | "errMic";

/**
 * Thoughts dump: talk (or type) like you would to your manager; the AI team
 * organizes it and proposes ready-to-record scripts.
 */
export function ThoughtsDump() {
  const t = useTranslations("app.thoughts");
  const tc = useTranslations("app.content");
  const locale = useLocale();
  const { ws } = useWorkspace();
  const [text, setText] = useState("");
  const [partial, setPartial] = useState("");
  const [dictating, setDictating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [added, setAdded] = useState(false);
  const sttRef = useRef<SttSession | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sttLedger = useRef<{ key: string; start: number } | null>(null);
  // What was said in the current recording; saved to the log as one note when it stops.
  const spoken = useRef({ done: "", partial: "" });
  const [heard, setHeard] = useState("");
  const [seconds, setSeconds] = useState(0);
  const pressedAt = useRef(0);
  const wanted = useRef(false);
  useEffect(() => {
    if (!dictating) return;
    const timer = setInterval(() => setSeconds((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [dictating]);
  // The note that was just saved: the list scrolls to it and it drops in, so it is obvious where it went.
  const [landed, setLanded] = useState<string | null>(null);
  useEffect(() => {
    if (!landed) return;
    const el = document.getElementById(`note-${landed}`);
    el?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    const timer = setTimeout(() => setLanded(null), 2600);
    return () => clearTimeout(timer);
  }, [landed]);
  const addNote = (raw: string) => {
    const note = raw.replace(/\s+/g, " ").trim().slice(0, 8000);
    if (!note) return;
    const id = uid();
    updateWorkspace((w) => ({ ...w, thoughts: [...(w.thoughts ?? []), { id, text: note, createdAt: new Date().toISOString() }].slice(-300) }));
    setLanded(id);
  };

  const stopDictation = () => {
    wanted.current = false;
    sttRef.current?.stop();
    sttRef.current = null;
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    const l = sttLedger.current;
    if (l) {
      sttLedger.current = null;
      const minutes = Math.max(0.1, Math.round(((Date.now() - l.start) / 60000) * 10) / 10);
      void settleStt(l.key, minutes);
    }
    setPartial("");
    setDictating(false);
    // Releasing the microphone saves what was said as one entry in the thoughts log.
    addNote(`${spoken.current.done} ${spoken.current.partial}`);
    spoken.current = { done: "", partial: "" };
    setHeard("");
  };
  useEffect(() => () => { sttRef.current?.stop(); streamRef.current?.getTracks().forEach((tr) => tr.stop()); }, []);
  // A topic sent from Research arrives here as the starting text.
  useEffect(() => {
    try {
      const carried = sessionStorage.getItem("op.thoughts");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time prefill
      if (carried) { setText(carried); sessionStorage.removeItem("op.thoughts"); }
    } catch {}
  }, []);

  if (!ws) return null;
  const language = ws.business?.contentLanguage ?? "en";

  const startDictation = async () => {
    setError(null);
    const cb: SttCallbacks = {
      onPartial: (s) => { spoken.current.partial = s; setPartial(s); },
      onCommitted: (s) => { spoken.current = { done: `${spoken.current.done} ${s.trim()}`.trim(), partial: "" }; setPartial(""); setHeard(spoken.current.done); },
      onState: (s) => { if (s === "failed") stopDictation(); },
    };
    spoken.current = { done: "", partial: "" };
    setHeard(""); setSeconds(0);
    wanted.current = true;
    setDictating(true);
    try {
      const caps = (await fetch("/api/capabilities").then((r) => r.json()).catch(() => ({}))) as { stt?: boolean };
      if (caps.stt) {
        const key = `stt:dump:${uid()}`;
        streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        sttLedger.current = { key, start: Date.now() };
        sttRef.current = await startScribe(streamRef.current, language, cb, { key, estMinutes: 5 });
      } else {
        sttRef.current = startBrowserStt(language, cb);
        if (!sttRef.current) throw new Error("no stt");
      }
      // Released before the microphone was ready: close what has just been opened.
      if (!wanted.current) stopDictation();
    } catch (e) {
      const l = sttLedger.current;
      if (l) { sttLedger.current = null; if (!(e instanceof SttNoCredits)) void settleStt(l.key, 0); }
      stopDictation();
      setError(e instanceof SttNoCredits ? "errCredits" : "errMic");
    }
  };

  const organize = async () => {
    if (dictating) stopDictation();
    const log = getWorkspace()?.thoughts ?? [];
    const fresh = log.filter((n) => !n.usedAt);
    const thoughts = fresh.map((n) => n.text).join("\n");
    if (thoughts.split(/\s+/).filter(Boolean).length < 5) return setError("errEmpty");
    setError(null);
    const w = getWorkspace();
    if (!w) return;
    setBusy(true);
    try {
      const res = await fetch("/api/ai/thoughts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ thoughts, background: log.filter((n) => n.usedAt).slice(-20).map((n) => `- ${n.text}`).join("\n"), contentLanguage: language, businessName: w.business?.name, industry: w.business?.industry, targetMarket: w.business?.targetMarket, icp: w.profile?.icp, tone: w.profile?.tone }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<Result> & { ledger?: never };
      applyServerLedger(data.ledger);
      if (!res.ok || !data.items) return setError(res.status === 503 ? "errNotConfigured" : res.status === 402 ? "errCredits" : "errGeneric");
      const usedAt = new Date().toISOString();
      updateWorkspace((x) => ({ ...x, thoughts: (x.thoughts ?? []).map((n) => (fresh.some((f) => f.id === n.id) ? { ...n, usedAt } : n)) }));
      setResult(data as Result);
      setPicked(data.items.map((_, i) => i));
    } catch { setError("errGeneric"); }
    finally { setBusy(false); }
  };

  const addToContent = () => {
    if (!result) return;
    const now = new Date().toISOString();
    const items: ContentItem[] = picked.map((i) => result.items[i]).map((it) => ({
      id: uid(), title: it.title, format: it.format, question: it.format === "qa" && it.question ? it.question : undefined, script: it.script,
      language, status: "readyToRecord", source: "thoughts", createdAt: now, takes: [],
    }));
    updateWorkspace((w) => ({ ...w, items: [...items, ...w.items] }));
    setAdded(true);
  };

  if (result) {
    return (
      <>
        <PageTitle title={t("title")} />
        <Card className="p-5">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.1em] text-muted">{t("summary")}</h2>
          <p className="mt-2 text-[17px] leading-relaxed">{result.summary}</p>
          <h2 className="mt-5 text-[13px] font-semibold uppercase tracking-[0.1em] text-muted">{t("themes")}</h2>
          <ul className="mt-2 flex flex-wrap gap-2">{result.themes.map((x) => <li key={x}><Badge tone="brand">{x}</Badge></li>)}</ul>
        </Card>
        <h2 className="mb-3 mt-6 text-xl font-semibold">{t("proposed")}</h2>
        <ul className="space-y-3">
          {result.items.map((it, i) => (
            <li key={i}>
              <Card className="p-4 sm:p-5">
                <label className="flex items-start gap-3">
                  <input type="checkbox" disabled={added} checked={picked.includes(i)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, i].sort() : p.filter((x) => x !== i)))} className="mt-1 size-5 shrink-0 accent-[var(--brand)]" />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <Badge>{it.format === "qa" ? tc("formatQa") : tc("formatHook")}</Badge>
                      <span className="text-sm text-muted">{tc("duration", { seconds: estSeconds(it.script) })}</span>
                    </span>
                    <span className="mt-2 block text-lg font-semibold leading-tight">{it.title}</span>
                    {it.format === "qa" && it.question && <span className="mt-1.5 flex gap-2 text-[15px] font-medium"><Mic size={17} className="mt-0.5 shrink-0 text-brand-ink" aria-hidden="true" />{it.question}</span>}
                    <span className="mt-1.5 block text-[15px] leading-relaxed text-muted">{it.script}</span>
                  </span>
                </label>
              </Card>
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap gap-3">
          {added ? (
            <>
              <p role="status" className="flex w-full items-center gap-2 font-medium text-ok"><Check size={20} aria-hidden="true" />{t("added")}</p>
              <Link href="/app/content" className={buttonClass("primary", "lg")}>{t("goToContent")}</Link>
            </>
          ) : (
            <Button size="lg" disabled={!picked.length} onClick={addToContent}>{t("addSelected", { count: picked.length })}</Button>
          )}
          <Button size="lg" variant="secondary" onClick={() => { setResult(null); setAdded(false); }}>{t("startOver")}</Button>
        </div>
      </>
    );
  }

  const notes: ThoughtNote[] = [...(ws.thoughts ?? [])].reverse();
  const fresh = notes.filter((n) => !n.usedAt).length;
  const when = (iso: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  // Hold to talk: releasing after a real hold saves. A short tap leaves it recording until the next tap.
  const press = (e: React.PointerEvent) => { if (busy || dictating) return; pressedAt.current = e.timeStamp; void startDictation(); };
  const release = (e: React.PointerEvent) => { if (pressedAt.current && e.timeStamp - pressedAt.current > 700) stopDictation(); pressedAt.current = 0; };

  return (
    <>
      <PageTitle title={t("title")} sub={t("sub")} />
      <div className="flex flex-col items-center py-4">
        <button type="button" onPointerDown={press} onPointerUp={release} onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !dictating && !busy) { e.preventDefault(); void startDictation(); } }} disabled={busy} aria-label={t("dictate")}
          className="grid size-28 touch-none select-none place-items-center rounded-full bg-[#e5484d] text-white shadow-[0_0_0_10px_rgb(229_72_77/0.15),0_14px_34px_-8px_rgb(229_72_77/0.7)] transition-transform active:scale-95 disabled:opacity-50">
          <Mic size={46} aria-hidden="true" />
        </button>
        <p className="mt-5 text-center text-[17px] font-medium">{t("micHint")}</p>
        <p className="mt-1 text-center text-sm text-muted">{t("micNote")}</p>
      </div>
      {error && <div className="mt-2"><Notice tone="danger">{t(error)}</Notice></div>}

      <form className="mt-4 rounded-card border border-line-strong bg-surface p-2 shadow-sm transition-colors focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15" onSubmit={(e) => { e.preventDefault(); addNote(text); setText(""); }}>
        <label htmlFor="thoughts" className="block px-2 pt-1 text-[13px] font-semibold text-muted">{t("typeLabel")}</label>
        <textarea id="thoughts" rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("placeholder")}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && text.trim()) { e.preventDefault(); addNote(text); setText(""); } }}
          className="block w-full resize-none bg-transparent px-2 py-1.5 text-[16px] leading-relaxed text-ink placeholder:text-muted focus:outline-none" />
        <div className="flex items-center justify-end">
          <Button type="submit" disabled={!text.trim()} className="!min-h-10 !px-4"><Plus size={18} aria-hidden="true" />{t("addNote")}</Button>
        </div>
      </form>

      <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="text-xl font-semibold">{t("logTitle")}</h2><p className="mt-1 max-w-xl text-sm text-muted">{t("logNote")}</p></div>
        <Button onClick={organize} disabled={busy || !fresh} aria-busy={busy}><Sparkles size={18} aria-hidden="true" />{busy ? t("organizing") : t("organize")}</Button>
      </div>
      <p className="mt-2 text-sm text-muted">{fresh ? t("freshCount", { count: fresh }) : t("freshNone")} {t("cost", { credits: formatCredits(locale, operationPricing.thoughts.creditsPerUnit) })}</p>
      {notes.length === 0 ? <p className="mt-4 rounded-card border border-dashed border-line-strong p-6 text-center text-muted">{t("logEmpty")}</p> : (
        <ul className="mt-4 space-y-2">
          {notes.map((n) => (
            <li key={n.id} id={`note-${n.id}`} className={`flex items-start gap-3 rounded-card border bg-surface p-4 ${landed === n.id ? "animate-note-in border-brand" : "border-line"}`}>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm text-muted">{when(n.createdAt)}{n.usedAt ? <Badge>{t("usedBadge")}</Badge> : <Badge tone="brand">{t("newBadge")}</Badge>}</p>
                <p className="mt-1.5 whitespace-pre-wrap text-[16px] leading-relaxed">{n.text}</p>
              </div>
              <button type="button" onClick={() => updateWorkspace((w) => ({ ...w, thoughts: (w.thoughts ?? []).filter((x) => x.id !== n.id) }))} aria-label={t("deleteNote")} className="grid size-10 shrink-0 place-items-center rounded-control text-muted hover:bg-danger-soft hover:text-danger"><Trash2 size={18} /></button>
            </li>
          ))}
        </ul>
      )}

      {/* Recording: the whole screen changes, and the words appear as they are heard. */}
      {dictating && (
        <div role="dialog" aria-modal="true" aria-label={t("recTitle")} className="fixed inset-0 z-[60] flex flex-col bg-[#0b0b14] px-6 pb-10 pt-8 text-white" onPointerUp={release}>
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-2.5 text-[15px] font-semibold"><span className="size-3 animate-pulse-soft rounded-full bg-[#e5484d]" />{t("recTitle")}</p>
            <p className="font-mono text-lg tabular-nums">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</p>
          </div>
          <div className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden py-6">
            {heard || partial ? <p className="text-2xl font-medium leading-snug sm:text-3xl" aria-live="polite">{heard} <span className="text-white/55">{partial}</span></p> : <p className="text-2xl font-medium text-white/45">{t("recEmpty")}</p>}
          </div>
          <div className="flex flex-col items-center">
            <button type="button" onClick={stopDictation} aria-label={t("stopDictation")} className="relative grid size-24 place-items-center rounded-full bg-[#e5484d]">
              <span className="absolute inset-0 animate-ping rounded-full bg-[#e5484d]/50 [animation-duration:1.8s]" aria-hidden="true" />
              <Square size={32} fill="currentColor" className="relative" aria-hidden="true" />
            </button>
            <p className="mt-4 text-[15px] text-white/75">{t("recHint")}</p>
          </div>
        </div>
      )}
    </>
  );
}
