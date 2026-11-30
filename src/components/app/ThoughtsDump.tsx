"use client";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, Mic, Sparkles, Square } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button, buttonClass } from "@/components/ui/Button";
import { Badge, Card, Notice, inputClass } from "@/components/ui/primitives";
import { PageTitle, formatCredits } from "./AppShell";
import { useWorkspace, getWorkspace, updateWorkspace, uid, estSeconds, type ContentItem } from "@/lib/store/workspace";
import { release, reserve, settle } from "@/lib/credits/ledger";
import { operationPricing } from "@/lib/credits/pricing";
import { startScribe } from "@/lib/stt/scribe";
import { startBrowserStt } from "@/lib/stt/browser";
import type { SttCallbacks, SttSession } from "@/lib/stt/types";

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

  const stopDictation = () => {
    sttRef.current?.stop();
    sttRef.current = null;
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    const l = sttLedger.current;
    if (l) {
      sttLedger.current = null;
      const minutes = Math.max(0.1, Math.round(((Date.now() - l.start) / 60000) * 10) / 10);
      updateWorkspace((w) => { const r = settle(w.ledger, l.key, minutes); return r.ok ? { ...w, ledger: r.entries } : w; });
    }
    setPartial("");
    setDictating(false);
  };
  useEffect(() => () => { sttRef.current?.stop(); streamRef.current?.getTracks().forEach((tr) => tr.stop()); }, []);

  if (!ws) return null;
  const language = ws.business?.contentLanguage ?? "en";

  const startDictation = async () => {
    setError(null);
    const cb: SttCallbacks = {
      onPartial: setPartial,
      onCommitted: (s) => { setPartial(""); setText((prev) => (prev ? `${prev.trimEnd()} ${s.trim()}` : s.trim())); },
      onState: (s) => { if (s === "failed") stopDictation(); },
    };
    setDictating(true);
    try {
      const caps = (await fetch("/api/capabilities").then((r) => r.json()).catch(() => ({}))) as { stt?: boolean };
      if (caps.stt) {
        const w = getWorkspace();
        const key = `stt:dump:${uid()}`;
        const r = w && reserve({ entries: w.ledger, expiresAt: w.trial.endsAt }, { operation: "realtime_stt", estUnits: 5, idempotencyKey: key });
        if (!r || !r.ok) { setDictating(false); return setError("errCredits"); }
        updateWorkspace((x) => ({ ...x, ledger: r.entries }));
        sttLedger.current = { key, start: Date.now() };
        streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        sttRef.current = await startScribe(streamRef.current, language, cb);
      } else {
        sttRef.current = startBrowserStt(language, cb);
        if (!sttRef.current) throw new Error("no stt");
      }
    } catch {
      const l = sttLedger.current;
      if (l) { sttLedger.current = null; updateWorkspace((w) => { const r = release(w.ledger, l.key); return r.ok ? { ...w, ledger: r.entries } : w; }); }
      stopDictation();
      setError("errMic");
    }
  };

  const organize = async () => {
    if (dictating) stopDictation();
    const thoughts = text.trim();
    if (thoughts.split(/\s+/).length < 5) return setError("errEmpty");
    setError(null);
    const w = getWorkspace();
    if (!w) return;
    const key = `thoughts:${uid()}`;
    const r = reserve({ entries: w.ledger, expiresAt: w.trial.endsAt }, { operation: "thoughts", estUnits: 1, idempotencyKey: key });
    if (!r.ok) return setError("errCredits");
    updateWorkspace((x) => ({ ...x, ledger: r.entries }));
    const undo = () => updateWorkspace((x) => { const rr = release(x.ledger, key); return rr.ok ? { ...x, ledger: rr.entries } : x; });
    setBusy(true);
    try {
      const res = await fetch("/api/ai/thoughts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ thoughts, contentLanguage: language, businessName: w.business?.name, industry: w.business?.industry, targetMarket: w.business?.targetMarket, icp: w.profile?.icp, tone: w.profile?.tone }),
      });
      if (!res.ok) { undo(); return setError(res.status === 503 ? "errNotConfigured" : "errGeneric"); }
      const data = (await res.json()) as Result;
      updateWorkspace((x) => { const s = settle(x.ledger, key, 1); return s.ok ? { ...x, ledger: s.entries } : x; });
      setResult(data);
      setPicked(data.items.map((_, i) => i));
    } catch { undo(); setError("errGeneric"); }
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
          <Button size="lg" variant="secondary" onClick={() => { setResult(null); setText(""); setAdded(false); }}>{t("startOver")}</Button>
        </div>
      </>
    );
  }

  return (
    <>
      <PageTitle title={t("title")} sub={t("sub")} />
      <label htmlFor="thoughts" className="sr-only">{t("title")}</label>
      <textarea id="thoughts" rows={10} value={dictating && partial ? `${text} ${partial}`.trim() : text} readOnly={dictating} onChange={(e) => setText(e.target.value)} placeholder={t("placeholder")} className={`${inputClass} py-3 text-[17px] leading-relaxed`} />
      {error && <div className="mt-3"><Notice tone="danger">{t(error)}</Notice></div>}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        {dictating ? (
          <Button size="lg" variant="danger" onClick={stopDictation}><Square size={18} aria-hidden="true" />{t("stopDictation")}<span className="ml-1 size-2 animate-pulse-soft rounded-full bg-danger" /></Button>
        ) : (
          <Button size="lg" variant="secondary" onClick={startDictation} disabled={busy}><Mic size={20} aria-hidden="true" />{t("dictate")}</Button>
        )}
        <Button size="lg" onClick={organize} disabled={busy} aria-busy={busy}><Sparkles size={20} aria-hidden="true" />{busy ? t("organizing") : t("organize")}</Button>
      </div>
      <p className="mt-3 text-sm text-muted">{dictating ? t("listening") : t("cost", { credits: formatCredits(locale, operationPricing.thoughts.creditsPerUnit) })}</p>
    </>
  );
}
