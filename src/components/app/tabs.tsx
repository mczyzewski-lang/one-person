"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, CalendarDays, Check, Copy, ExternalLink, RefreshCw, Search, Send, Sparkles, Trash2, Video, Zap } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/Button";
import { Badge, Card, EmptyState, Field, Notice, inputClass } from "@/components/ui/primitives";
import { PageTitle, formatCredits } from "./AppShell";
import { useWorkspace, updateWorkspace, applyServerFields, uid, type AutomationEvent, type CommentLabel, type ContentItem, type InboxComment, type Publication, type Research } from "@/lib/store/workspace";
import { rulesOf, type RuleState } from "@/lib/social/automation";
import { loadTake } from "@/lib/store/media";
import { balance } from "@/lib/credits/ledger";
import { operationPricing } from "@/lib/credits/pricing";

const h2 = "mb-3 mt-8 text-xl font-semibold";
type AiError = "errNotConfigured" | "errCredits" | "errGeneric";
const aiError = (status: number): AiError => (status === 503 ? "errNotConfigured" : status === 402 ? "errCredits" : "errGeneric");

/* ---------- Research ---------- */
export function ResearchScreen() {
  const t = useTranslations("app.research");
  const tt = useTranslations("app.thoughts");
  const locale = useLocale();
  const { ws } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AiError | null>(null);
  // Selection keys: "i:<topic>" for insights, "q:<question>" for audience questions.
  const [sel, setSel] = useState<string[]>([]);
  const [making, setMaking] = useState(0);
  const [made, setMade] = useState(0);
  if (!ws) return null;
  const r = ws.research;
  const all = r ? [...r.insights.map((i) => `i:${i.topic}`), ...r.questions.map((q) => `q:${q}`)] : [];
  const picked = sel.filter((k) => all.includes(k));
  const toggle = (k: string) => { setMade(0); setSel((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k])); };
  const units = Math.max(1, Math.ceil(Math.min(picked.length, 10) / 5));

  const run = async () => {
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/ai/research", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { research?: Research; ledger?: never };
      applyServerFields({ research: data.research, ledger: data.ledger });
      if (!res.ok) setError(aiError(res.status));
    } catch { setError("errGeneric"); }
    finally { setBusy(false); }
  };
  // Chosen topics become scripts and land straight in Content, ready to record.
  const create = async () => {
    if (!r) return;
    const chosen = picked.slice(0, 10);
    const topics = chosen.map((k) => { if (k.startsWith("q:")) return k.slice(2); const i = r.insights.find((x) => x.topic === k.slice(2)); return i ? `${i.topic}. ${i.problem} ${i.angle}` : ""; }).filter(Boolean);
    const language = ws.business?.contentLanguage ?? (locale as ContentItem["language"]);
    setMaking(topics.length); setError(null); setMade(0);
    try {
      const res = await fetch("/api/ai/thoughts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topics, contentLanguage: language, businessName: ws.business?.name, industry: ws.business?.industry, targetMarket: ws.business?.targetMarket, icp: ws.profile?.icp, tone: ws.profile?.tone }),
      });
      const data = (await res.json().catch(() => ({}))) as { items?: { title: string; format: "hook" | "qa"; question: string; script: string }[]; ledger?: never };
      applyServerFields({ ledger: data.ledger });
      if (!res.ok || !data.items?.length) return setError(aiError(res.status));
      const now = new Date().toISOString();
      const items: ContentItem[] = data.items.map((it) => ({ id: uid(), title: it.title, format: it.format, question: it.format === "qa" && it.question ? it.question : undefined, script: it.script, language, status: "readyToRecord", source: "ai", createdAt: now, takes: [] }));
      updateWorkspace((w) => ({ ...w, items: [...items, ...w.items] }));
      setMade(items.length); setSel((x) => x.filter((k) => !chosen.includes(k)));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch { setError("errGeneric"); }
    finally { setMaking(0); }
  };
  const remove = async () => {
    const topics = picked.filter((k) => k.startsWith("i:")).map((k) => k.slice(2)), questions = picked.filter((k) => k.startsWith("q:")).map((k) => k.slice(2));
    setSel([]);
    try {
      const res = await fetch("/api/ai/research", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ topics, questions }) });
      const data = (await res.json().catch(() => ({}))) as { research?: Research };
      if (res.ok) applyServerFields({ research: data.research }); else setError("errGeneric");
    } catch { setError("errGeneric"); }
  };
  const box = (on: boolean) => `grid size-6 shrink-0 place-items-center rounded-md border-2 ${on ? "border-brand bg-brand text-white" : "border-line-strong bg-surface text-transparent"}`;

  return (
    <>
      <PageTitle title={t("insights")} sub={t("sub")} action={<Button onClick={run} disabled={busy} aria-busy={busy}><Search size={18} aria-hidden="true" />{busy ? t("running") : t("run")}</Button>} />
      <p className="-mt-3 mb-4 text-sm text-muted">{t("cost", { credits: formatCredits(locale, operationPricing.research.creditsPerUnit) })}{r ? ` · ${t("lastRun", { date: new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(r.runAt)) })}` : ""}</p>
      {error && <div className="mb-4"><Notice tone="danger">{tt(error)}</Notice></div>}
      {made > 0 && <div className="mb-4"><Notice tone="info">{t("made", { count: made })} <Link href="/app/content" className="font-semibold text-brand-ink underline">{t("openContent")}</Link></Notice></div>}
      {!r ? <EmptyState icon={<Search size={32} />} title={t("empty")} body={t("emptyBody")} /> : (
        <>
          <Notice tone={r.webSearch ? "info" : "warn"}>{r.webSearch ? t("verify") : t("noWeb")}</Notice>
          <div className="mt-4 flex items-center justify-between gap-3 text-sm">
            <p className="text-muted">{t("pickHint")}</p>
            <button type="button" className="shrink-0 font-semibold text-brand-ink hover:underline" onClick={() => setSel(picked.length === all.length ? [] : all)}>{picked.length === all.length && all.length ? t("clear") : t("selectAll")}</button>
          </div>
          <ul className="mt-3 space-y-3">
            {r.insights.map((i) => { const k = `i:${i.topic}`, on = picked.includes(k); return (
              <li key={k}>
                <Card className={`p-4 transition-colors sm:p-5 ${on ? "border-brand bg-brand-soft/40" : ""}`}>
                  <div className="flex items-start gap-3">
                    <button type="button" role="checkbox" aria-checked={on} aria-label={i.topic} onClick={() => toggle(k)} className={`${box(on)} mt-0.5`}><Check size={16} strokeWidth={3} aria-hidden="true" /></button>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={i.kind === "fact" ? "ok" : "neutral"}>{i.kind === "fact" ? t("fact") : t("hypothesis")}</Badge>
                        {i.sourceUrl && <a href={i.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-sm font-medium text-brand-ink hover:underline"><ExternalLink size={14} aria-hidden="true" />{t("source")}{i.sourceDate ? ` · ${i.sourceDate}` : ""}</a>}
                      </div>
                      <h2 className="mt-2 cursor-pointer text-lg font-semibold leading-tight" onClick={() => toggle(k)}>{i.topic}</h2>
                      <p className="mt-1.5 text-[15px] leading-relaxed"><span className="font-medium">{t("problem")}: </span><span className="text-muted">{i.problem}</span></p>
                      <p className="mt-1 text-[15px] leading-relaxed"><span className="font-medium">{t("angle")}: </span><span className="text-muted">{i.angle}</span></p>
                      {i.evidence && <p className="mt-2 border-l-2 border-line pl-3 text-sm text-muted">{i.evidence}</p>}
                    </div>
                  </div>
                </Card>
              </li>
            ); })}
          </ul>
          {r.questions.length > 0 && (
            <>
              <h2 className={h2}>{t("questions")}</h2>
              <ul className="grid gap-2 sm:grid-cols-2">
                {r.questions.map((q) => { const k = `q:${q}`, on = picked.includes(k); return (
                  <li key={k}><button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(k)} className={`flex min-h-12 w-full items-center gap-3 rounded-card border p-3 text-left text-[15px] transition-colors hover:border-brand ${on ? "border-brand bg-brand-soft/40" : "border-line bg-surface"}`}><span className={box(on)}><Check size={16} strokeWidth={3} aria-hidden="true" /></span><span>{q}</span></button></li>
                ); })}
              </ul>
            </>
          )}
          {r.competitors.length > 0 && (
            <>
              <h2 className={h2}>{t("competitors")}</h2>
              <ul className="space-y-2">
                {r.competitors.map((c) => (
                  <li key={c.name} className="rounded-card border border-line bg-surface p-3 text-[15px]">
                    {c.url ? <a href={c.url} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-brand-ink hover:underline">{c.name}</a> : <span className="font-semibold">{c.name}</span>}
                    <span className="text-muted"> · {c.why}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {/* What to do with the selection: stays in view while the list scrolls. */}
          {picked.length > 0 && (
            <div className="sticky bottom-20 z-20 mt-6 flex animate-rise flex-wrap items-center gap-2 rounded-card border border-line-strong bg-surface p-3 shadow-card lg:bottom-4" role="toolbar" aria-label={t("selected", { count: picked.length })}>
              <p className="mr-auto text-[15px] font-semibold">{t("selected", { count: picked.length })}<span className="block text-sm font-normal text-muted">{picked.length > 10 ? t("maxNote") : t("cost", { credits: formatCredits(locale, units * operationPricing.thoughts.creditsPerUnit) })}</span></p>
              <Button variant="ghost" onClick={() => setSel([])}>{t("clear")}</Button>
              <Button variant="secondary" onClick={remove}><Trash2 size={18} aria-hidden="true" />{t("remove")}</Button>
              <Button onClick={create}><Sparkles size={18} aria-hidden="true" />{t("create", { count: Math.min(picked.length, 10) })}</Button>
            </div>
          )}
        </>
      )}
      {making > 0 && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-ink/55 p-6 backdrop-blur-sm" role="status" aria-live="polite">
          <div className="w-full max-w-sm rounded-card bg-surface p-6 text-center shadow-card">
            <Sparkles size={34} className="mx-auto animate-pulse text-brand-ink" aria-hidden="true" />
            <p className="mt-3 text-lg font-semibold">{t("making", { count: making })}</p>
            <p className="mt-1 text-[15px] text-muted">{t("makingBody")}</p>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-line"><span className="block h-full w-1/3 animate-[slide_1.2s_ease-in-out_infinite] rounded-full bg-brand" /></div>
          </div>
        </div>
      )}
    </>
  );
}

/* ---------- Calendar: publish and schedule ---------- */
const PLATFORM_NAMES: Record<string, string> = { youtube: "YouTube", instagram: "Instagram", tiktok: "TikTok", facebook: "Facebook", linkedin: "LinkedIn" };

export function CalendarScreen() {
  const t = useTranslations("app.calendar");
  const locale = useLocale();
  const { ws } = useWorkspace();
  const [accounts, setAccounts] = useState<string[] | null>(null);
  const [itemId, setItemId] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [later, setLater] = useState(false);
  const [when, setWhen] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"errGeneric" | "errFile" | null>(null);

  const refresh = useCallback(async () => {
    try { const d = (await (await fetch("/api/social/publications", { method: "POST" })).json()) as { publications?: Publication[] }; applyServerFields({ publications: d.publications }); } catch {}
  }, []);
  useEffect(() => {
    void fetch("/api/social/accounts").then((r) => r.json()).then((d: { accounts?: { platform: string; connected: boolean }[] }) => { const list = (d.accounts ?? []).filter((a) => a.connected).map((a) => a.platform); setAccounts(list); setPicked(list); }).catch(() => setAccounts([]));
    void refresh();
  }, [refresh]);

  const ready = useMemo(() => (ws?.items ?? []).filter((i) => i.takes.some((x) => x.edited && x.stored)), [ws]);
  if (!ws) return null;
  const item = ready.find((i) => i.id === itemId) ?? null;
  const choose = (id: string) => { setItemId(id); const it = ready.find((i) => i.id === id); if (it) { setTitle(it.edit?.hookText || it.title); setDescription(""); } };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item || !picked.length || !title.trim()) return;
    const take = item.takes.find((x) => x.edited && x.stored);
    const blob = take && (await loadTake(take.id).catch(() => undefined));
    if (!blob) return setError("errFile");
    setBusy(true); setError(null);
    try {
      const form = new FormData();
      form.set("video", blob, "video"); form.set("itemId", item.id); form.set("id", uid()); form.set("platforms", picked.join(","));
      form.set("title", title.trim()); form.set("description", description.trim());
      if (later && when) { form.set("scheduledAt", new Date(when).toISOString()); form.set("timezone", Intl.DateTimeFormat().resolvedOptions().timeZone); }
      const res = await fetch("/api/social/publish", { method: "POST", body: form });
      const d = (await res.json().catch(() => ({}))) as { publications?: Publication[] };
      if (!res.ok || !d.publications) return setError("errGeneric");
      applyServerFields({ publications: d.publications });
      setItemId("");
    } catch { setError("errGeneric"); }
    finally { setBusy(false); }
  };

  const pubs = ws.publications ?? [];
  const tone = { pending: "brand", scheduled: "brand", published: "ok", failed: "warn" } as const;
  const fmt = (iso: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  return (
    <>
      <PageTitle title={t("posts")} sub={t("sub")} action={pubs.length ? <Button variant="secondary" onClick={() => void refresh()}><RefreshCw size={18} aria-hidden="true" />{t("refresh")}</Button> : undefined} />
      <Card className="mb-6 p-5">
        <h2 className="mb-3 text-lg font-semibold">{t("publish")}</h2>
        {accounts !== null && accounts.length === 0 ? <Notice tone="warn">{t("noAccounts")} <Link href="/app/settings" className="font-semibold underline">→</Link></Notice>
          : ready.length === 0 ? <Notice>{t("noVideos")}</Notice> : (
            <form onSubmit={send} className="space-y-4">
              <Field label={t("video")} htmlFor="pub-item">
                <select id="pub-item" value={itemId} onChange={(e) => choose(e.target.value)} className={inputClass}>
                  <option value="" disabled>—</option>
                  {ready.map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}
                </select>
              </Field>
              {item && (
                <>
                  <fieldset>
                    <legend className="mb-1.5 text-[15px] font-medium">{t("platforms")}</legend>
                    <div className="flex flex-wrap gap-2">
                      {(accounts ?? []).map((p) => (
                        <button key={p} type="button" aria-pressed={picked.includes(p)} onClick={() => setPicked((x) => (x.includes(p) ? x.filter((y) => y !== p) : [...x, p]))}
                          className={`min-h-11 rounded-full border px-4 text-[15px] font-medium ${picked.includes(p) ? "border-brand bg-brand-soft text-brand-ink" : "border-line-strong text-muted"}`}>{PLATFORM_NAMES[p] ?? p}</button>
                      ))}
                    </div>
                  </fieldset>
                  <Field label={t("postTitle")} htmlFor="pub-title"><input id="pub-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} className={inputClass} /></Field>
                  <Field label={t("description")} htmlFor="pub-desc"><textarea id="pub-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className={`${inputClass} py-3`} /></Field>
                  <div className="grid grid-cols-2 gap-2" role="group">
                    {[false, true].map((v) => <button key={String(v)} type="button" aria-pressed={later === v} onClick={() => setLater(v)} className={`min-h-12 rounded-control border text-[15px] font-medium ${later === v ? "border-brand bg-brand-soft text-brand-ink" : "border-line-strong"}`}>{v ? t("later") : t("now")}</button>)}
                  </div>
                  {later && <Field label={t("date")} htmlFor="pub-when"><input id="pub-when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className={inputClass} /></Field>}
                  {error && <Notice tone="danger">{t(error)}</Notice>}
                  <Button type="submit" size="lg" className="w-full" disabled={busy || !picked.length || !title.trim() || (later && !when)} aria-busy={busy}><Send size={19} aria-hidden="true" />{busy ? t("sending") : t("send")}</Button>
                </>
              )}
            </form>
          )}
      </Card>
      {pubs.length === 0 ? <EmptyState icon={<CalendarDays size={32} />} title={t("empty")} /> : (
        <ul className="space-y-3">
          {pubs.map((p) => (
            <li key={p.id}>
              <Card className="p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={tone[p.status]}>{t(p.status)}</Badge>
                  <span className="text-sm text-muted">{fmt(p.scheduledAt ?? p.createdAt)} · {p.platforms.map((x) => PLATFORM_NAMES[x] ?? x).join(", ")}</span>
                </div>
                <h2 className="mt-2 font-semibold leading-tight">{p.title}</h2>
                {p.results.some((r) => r.message) && <ul className="mt-2 text-sm text-muted">{p.results.map((r) => <li key={r.platform}>{PLATFORM_NAMES[r.platform] ?? r.platform}: {r.message}</li>)}</ul>}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/* ---------- Community: reply drafts and comment → video ---------- */
export function CommunityScreen() {
  const t = useTranslations("app.community");
  const tt = useTranslations("app.thoughts");
  const { ws, update } = useWorkspace();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AiError | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState<"ok" | "notConfigured" | "failed" | null>(null);
  // Comments are read when this screen opens and on request; there is no background worker yet.
  const check = useCallback(async (quiet = false) => {
    setChecking(true);
    try {
      const res = await fetch("/api/social/comments", { method: "POST" });
      const d = (await res.json().catch(() => ({}))) as { automationLog?: AutomationEvent[]; configured?: boolean; failed?: boolean };
      applyServerFields({ automationLog: d.automationLog });
      if (!quiet) setChecked(!res.ok || d.failed ? "failed" : d.configured === false ? "notConfigured" : "ok");
    } catch { if (!quiet) setChecked("failed"); }
    finally { setChecking(false); }
  }, []);
  useEffect(() => { void Promise.resolve().then(() => check(true)); }, [check]);
  if (!ws) return null;
  const comments = ws.comments ?? [];
  const tones: Record<CommentLabel, "ok" | "brand" | "warn" | "neutral"> = { question: "brand", lead: "ok", objection: "warn", positive: "ok", negative: "warn", idea: "brand", spam: "neutral", human: "warn" };

  const analyze = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (value.length < 3) return;
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/ai/comment", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: value }) });
      const d = (await res.json().catch(() => ({}))) as { label?: CommentLabel; reply?: string; video?: InboxComment["video"]; ledger?: never };
      applyServerFields({ ledger: d.ledger });
      if (!res.ok || !d.label) return setError(aiError(res.status));
      const c: InboxComment = { id: uid(), text: value, createdAt: new Date().toISOString(), label: d.label, reply: d.reply ?? "", video: d.video ?? null };
      update((w) => ({ ...w, comments: [c, ...(w.comments ?? [])].slice(0, 300) }));
      setText("");
    } catch { setError("errGeneric"); }
    finally { setBusy(false); }
  };
  const toVideo = (c: InboxComment) => {
    if (!c.video) return;
    const item: ContentItem = { id: uid(), title: c.video.title, format: "qa", question: c.video.question, script: c.video.script, language: ws.business?.contentLanguage ?? "en", status: "readyToRecord", source: "comment", createdAt: new Date().toISOString(), takes: [] };
    updateWorkspace((w) => ({ ...w, items: [item, ...w.items], comments: (w.comments ?? []).map((x) => (x.id === c.id ? { ...x, usedForVideo: true } : x)) }));
  };

  const rules = rulesOf(ws.items, ws.publications ?? []);
  const log = ws.automationLog ?? [];
  const stateTone: Record<RuleState, "ok" | "brand" | "warn" | "neutral"> = { active: "ok", draft: "neutral", waiting: "warn", manual: "warn" };
  const setAuto = (itemId: string, auto: boolean) => update((w) => ({ ...w, items: w.items.map((i) => (i.id === itemId && i.cta ? { ...i, cta: { ...i.cta, auto } } : i)) }));

  return (
    <>
      <PageTitle title={t("title")} sub={t("sub")} action={<Button variant="secondary" onClick={() => void check()} disabled={checking} aria-busy={checking}><RefreshCw size={18} className={checking ? "animate-spin" : ""} aria-hidden="true" />{checking ? t("checking") : t("check")}</Button>} />
      {checked && <div className="mb-4"><Notice tone={checked === "ok" ? "info" : "warn"}>{t(`checked.${checked}`)}</Notice></div>}

      <h2 className="mb-1 text-xl font-semibold">{t("automations")}</h2>
      <p className="mb-3 text-[15px] text-muted">{t("automationsSub")}</p>
      {rules.length === 0 ? <EmptyState icon={<Zap size={32} />} title={t("noRules")} body={t("noRulesBody")} action={<Link href="/app/content" className="font-semibold text-brand-ink underline">{t("goContent")}</Link>} /> : (
        <ul className="space-y-3">
          {rules.map((r) => (
            <li key={r.itemId}>
              <Card className="p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-2"><Badge tone={stateTone[r.state]}>{t(`state.${r.state}`)}</Badge><span className="text-sm text-muted">{r.title}</span></div>
                <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[17px] font-semibold leading-snug">
                  <span>{t(r.kind === "comment" ? "whenComment" : "whenDm", { keyword: r.keyword })}</span><ArrowRight size={18} className="text-brand-ink" aria-hidden="true" /><span>{t(r.kind === "comment" ? "thenReply" : "thenDm")}</span>
                </p>
                {r.message ? <p className="mt-2 rounded-control bg-subtle p-3 text-[15px] leading-relaxed">{r.message}</p> : <p className="mt-2 text-sm text-warn">{t("noMessage")}</p>}
                <p className="mt-2 text-sm text-muted">{t(`stateNote.${r.state}`)}</p>
                {r.kind === "comment" && (
                  <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-[15px] font-medium">
                    <input type="checkbox" checked={r.auto} onChange={(e) => setAuto(r.itemId, e.target.checked)} className="size-5 accent-[var(--brand)]" />{t("auto")}
                  </label>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}

      <h2 className={h2}>{t("caught")}</h2>
      {log.length === 0 ? <p className="text-[15px] text-muted">{t("caughtEmpty")}</p> : (
        <ul className="space-y-2">
          {log.map((e) => (
            <li key={e.id} className="rounded-card border border-line bg-surface p-3 text-[15px]">
              <div className="flex flex-wrap items-center gap-2"><Badge tone={e.status === "sent" ? "ok" : "warn"}>{t(`event.${e.status}`)}</Badge><span className="text-sm text-muted">{PLATFORM_NAMES[e.platform] ?? e.platform}{e.author ? ` · ${e.author}` : ""}</span></div>
              <p className="mt-1.5 border-l-2 border-line pl-3 text-muted">{e.text}</p>
              {e.status !== "sent" && e.message && <Button variant="secondary" className="mt-2" onClick={() => void navigator.clipboard?.writeText(e.message).then(() => setCopied(e.id)).catch(() => {})}>{copied === e.id ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}{copied === e.id ? t("copied") : t("copy")}</Button>}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-sm text-muted">{t("monitorNote")}</p>

      <h2 className={h2}>{t("single")}</h2>
      <p className="mb-3 text-[15px] text-muted">{t("singleSub")}</p>
      <Card className="mb-4 p-5">
        <form onSubmit={analyze}>
          <Field label={t("paste")} htmlFor="cm-text" hint={t("pasteHint")}>
            <textarea id="cm-text" rows={3} value={text} onChange={(e) => setText(e.target.value)} className={`${inputClass} py-3`} />
          </Field>
          {error && <div className="mt-3"><Notice tone="danger">{tt(error)}</Notice></div>}
          <Button type="submit" className="mt-3" disabled={busy || text.trim().length < 3} aria-busy={busy}><Sparkles size={18} aria-hidden="true" />{busy ? t("analyzing") : t("analyze")}</Button>
        </form>
      </Card>
      <p className="mb-4 text-sm text-muted">{t("note")}</p>
      {comments.length > 0 && (
        <ul className="space-y-3">
          {comments.map((c) => (
            <li key={c.id}>
              <Card className="p-4 sm:p-5">
                <Badge tone={tones[c.label]}>{t(`labels.${c.label}`)}</Badge>
                <p className="mt-2 border-l-2 border-line pl-3 text-[15px] leading-relaxed text-muted">{c.text}</p>
                {c.reply && (
                  <>
                    <p className="mt-3 text-[13px] font-semibold uppercase tracking-[0.1em] text-muted">{t("reply")}</p>
                    <p className="mt-1 text-[17px] leading-relaxed">{c.reply}</p>
                  </>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {c.reply && <Button variant="secondary" onClick={() => void navigator.clipboard?.writeText(c.reply).then(() => setCopied(c.id)).catch(() => {})}>{copied === c.id ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}{copied === c.id ? t("copied") : t("copy")}</Button>}
                  {c.video && !c.usedForVideo && <Button onClick={() => toVideo(c)}><Video size={18} aria-hidden="true" />{t("toVideo")}</Button>}
                </div>
                {c.usedForVideo && <p role="status" className="mt-2 flex items-center gap-1.5 text-sm font-medium text-ok"><Check size={16} aria-hidden="true" />{t("added")} <Link href="/app/content" className="underline">→</Link></p>}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/* ---------- Analytics: real production numbers + platform numbers as reported ---------- */
export function AnalyticsScreen() {
  const t = useTranslations("app.analytics");
  const tl = useTranslations("app.ledger");
  const locale = useLocale();
  const { ws } = useWorkspace();
  const [platforms, setPlatforms] = useState<Record<string, Record<string, number>> | null>(null);
  useEffect(() => { void fetch("/api/social/analytics").then((r) => r.json()).then((d: { platforms?: Record<string, Record<string, number>> }) => setPlatforms(d.platforms ?? {})).catch(() => setPlatforms({})); }, []);
  if (!ws) return null;
  const b = balance(ws.ledger);
  const byOp = new Map<string, number>();
  for (const e of ws.ledger) if (e.status === "settled") byOp.set(e.operation, (byOp.get(e.operation) ?? 0) - e.credits);
  const stats = [
    [t("scripts"), ws.items.length], [t("recorded"), ws.items.filter((i) => i.takes.some((x) => !x.edited)).length],
    [t("edited"), ws.items.filter((i) => i.takes.some((x) => x.edited)).length], [t("published"), (ws.publications ?? []).filter((p) => p.status === "published").length],
  ] as const;
  const num = (n: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(n);
  const max = Math.max(1, ...byOp.values());
  return (
    <>
      <PageTitle title={t("production")} sub={t("sub")} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([label, value]) => <Card key={label} className="p-4"><p className="text-sm text-muted">{label}</p><p className="mt-1 text-3xl font-semibold">{value}</p></Card>)}
      </div>
      <h2 className={h2}>{t("byOperation")}</h2>
      <Card className="p-5">
        <p className="text-sm text-muted">{t("creditsUsed")}</p>
        <p className="text-3xl font-semibold">{num(b.used)}</p>
        <ul className="mt-4 space-y-2.5">
          {[...byOp.entries()].sort((a, c) => c[1] - a[1]).map(([op, credits]) => (
            <li key={op}>
              <div className="flex justify-between text-[15px]"><span>{tl(op as "thoughts")}</span><span className="font-mono">{num(credits)}</span></div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-subtle"><div className="h-full rounded-full bg-brand" style={{ width: `${(credits / max) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      </Card>
      <h2 className={h2}>{t("platforms")}</h2>
      {platforms && Object.keys(platforms).length > 0 ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {Object.entries(platforms).map(([name, metrics]) => (
              <Card key={name} className="p-5">
                <h3 className="font-semibold">{PLATFORM_NAMES[name] ?? name}</h3>
                <dl className="mt-2 divide-y divide-line">{Object.entries(metrics).map(([k, v]) => <div key={k} className="flex justify-between py-1.5 text-[15px]"><dt className="text-muted">{k.replace(/_/g, " ")}</dt><dd className="font-mono">{num(v)}</dd></div>)}</dl>
              </Card>
            ))}
          </div>
          <p className="mt-3 text-sm text-muted">{t("platformsNote")}</p>
        </>
      ) : <Notice>{t("platformsEmpty")}</Notice>}
    </>
  );
}
