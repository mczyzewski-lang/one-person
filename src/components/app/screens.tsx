"use client";
import { normalizeKeyword } from "@/lib/social/automation";
import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { BarChart3, CalendarDays, Download, Inbox, LogOut, Mic, Pencil, Plus, Scissors, Search, Trash2, Video, Zap } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { localeNames, locales, type Locale } from "@/i18n/routing";
import { targetMarkets } from "@/lib/config/site";
import { Button, buttonClass } from "@/components/ui/Button";
import { Badge, Card, EmptyState, Field, inputClass } from "@/components/ui/primitives";
import { PageTitle, formatCredits } from "./AppShell";
import { paidPlan } from "@/lib/config/offer";
import { operationPricing } from "@/lib/credits/pricing";
import { useWorkspace, estSeconds, wordCount, uid, deleteAccount, logout, type BrandKit, type ContentItem, type ContentStatus } from "@/lib/store/workspace";
import { clearTakes, deleteTake, downloadBlob, extensionFor, loadTake } from "@/lib/store/media";
import { balance } from "@/lib/credits/ledger";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SocialConnect } from "./SocialConnect";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

const recordHref = (ids: string[]) => `/app/record?ids=${ids.join(",")}`;

/* ---------- Home: "What should I do next?" ---------- */
export function HomeScreen() {
  const t = useTranslations("app");
  const { ws } = useWorkspace();
  if (!ws) return null;
  const ready = ws.items.filter((i) => i.status === "readyToRecord");
  const recorded = ws.items.filter((i) => i.status === "recorded");
  const first = recorded.length === 0;
  const title = ready.length === 0 ? t("home.nextAllDone") : first ? t("home.nextRecordFirst") : t("home.nextRecordMore", { count: ready.length });
  const body = ready.length === 0 ? t("home.nextAllDoneBody") : first ? t("home.nextRecordFirstBody") : t("home.nextRecordMoreBody");
  return (
    <>
      <p className="text-muted">{t("home.greeting", { name: ws.user.name.split(" ")[0] })}</p>
      <h1 className="mb-6 text-3xl font-semibold sm:text-4xl">{t("home.question")}</h1>
      <div className="rounded-card bg-grad-brand p-6 text-white sm:p-10">
        <h2 className="text-2xl font-semibold leading-tight sm:text-4xl">{title}</h2>
        <p className="mt-2 max-w-xl text-white/85 sm:text-lg">{body}</p>
        {ready.length > 0 ? (
          <Link href={recordHref(first ? [ready[0].id] : ready.map((r) => r.id))} className={buttonClass("secondary", "lg", "mt-6 w-full !border-transparent !bg-white !text-[#12122b] sm:w-auto")}>
            <Video size={20} aria-hidden="true" />{t("home.startRecording")}
          </Link>
        ) : (
          <Link href="/app/content" className={buttonClass("secondary", "lg", "mt-6 w-full !border-transparent !bg-white !text-[#12122b] sm:w-auto")}>
            <Plus size={20} aria-hidden="true" />{t("content.addIdea")}
          </Link>
        )}
      </div>
      <Link href="/app/thoughts" className="mt-4 flex items-center gap-4 rounded-card border border-line bg-surface p-5 transition-colors hover:border-brand">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-ink"><Mic size={22} aria-hidden="true" /></span>
        <span><span className="block text-lg font-semibold leading-tight">{t("thoughts.homeTitle")}</span><span className="block text-[15px] text-muted">{t("thoughts.homeBody")}</span></span>
      </Link>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("home.readyToRecord")} value={ready.length} href="/app/studio" />
        <Stat label={t("home.recorded")} value={recorded.length} href="/app/content" />
        <Stat label={t("home.awaitingReview")} note={t("home.phaseNote")} />
        <Stat label={t("home.scheduled")} note={t("home.phaseNote")} />
      </div>
    </>
  );
}

function Stat({ label, value, note, href }: { label: string; value?: number; note?: string; href?: string }) {
  const inner = (
    <Card className="h-full p-4">
      <p className="text-sm text-muted">{label}</p>
      {value !== undefined ? <p className="mt-1 text-3xl font-semibold">{value}</p> : <p className="mt-2 text-[13px] leading-snug text-muted">{note}</p>}
    </Card>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

/* ---------- Content board (list view; statuses are real, never simulated) ---------- */
export function ContentScreen() {
  const t = useTranslations("app");
  const { ws, update } = useWorkspace();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const tc = useTranslations("common");
  const [filter, setFilter] = useState<ContentStatus | "all">("all");
  const [selected, setSelected] = useState<string[]>([]);
  if (!ws) return null;
  const statuses = Array.from(new Set(ws.items.map((i) => i.status)));
  const items = ws.items.filter((i) => filter === "all" || i.status === filter);

  const remove = async (it: ContentItem) => {
    if (!window.confirm(t("content.deleteConfirm"))) return;
    for (const tk of it.takes) await deleteTake(tk.id).catch(() => {});
    update((w) => ({ ...w, items: w.items.filter((x) => x.id !== it.id) }));
    setSelected((s) => s.filter((x) => x !== it.id));
  };
  const download = async (it: ContentItem) => {
    const tk = it.takes[it.takes.length - 1];
    const blob = tk && (await loadTake(tk.id).catch(() => undefined));
    if (blob) downloadBlob(blob, `${it.title.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60)}.${extensionFor(tk.mimeType)}`);
  };

  return (
    <>
      <PageTitle title={t("content.title")} sub={t("content.sub")} action={<Button onClick={() => setAdding(true)}><Plus size={18} aria-hidden="true" />{t("content.addIdea")}</Button>} />
      {adding && <AddIdea onClose={() => setAdding(false)} />}
      {ws.items.length === 0 ? (
        <EmptyState title={t("content.empty")} body={t("content.emptyBody")} />
      ) : (
        <>
          <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {(["all", ...statuses] as const).map((s) => (
              <button key={s} type="button" aria-pressed={filter === s} onClick={() => setFilter(s)}
                className={`min-h-10 shrink-0 rounded-full border px-4 text-[15px] font-medium ${filter === s ? "border-brand bg-brand-soft text-brand-ink" : "border-line bg-surface text-muted"}`}>
                {s === "all" ? t("content.filterAll") : t(`status.${s}`)}
              </button>
            ))}
          </div>
          <ul className="space-y-3">
            {items.map((it) => (
              <li key={it.id}>
                {editing === it.id ? <AddIdea item={it} onClose={() => setEditing(null)} /> : (
                <Card className="p-4 sm:p-5">
                  <div className="flex items-start gap-3">
                    {it.status === "readyToRecord" && (
                      <input type="checkbox" aria-label={`${t("content.select")}: ${it.title}`} checked={selected.includes(it.id)}
                        onChange={(e) => setSelected((s) => (e.target.checked ? [...s, it.id] : s.filter((x) => x !== it.id)))} className="mt-1 size-5 shrink-0 accent-[var(--brand)]" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={it.status === "recorded" || it.status === "approved" ? "ok" : "brand"}>{t(`status.${it.status}`)}</Badge>
                        <Badge>{it.format === "qa" ? t("content.formatQa") : t("content.formatHook")}</Badge>
                        {it.source === "sample" && <Badge tone="warn">{t("content.sourceSample")}</Badge>}
                        {it.source === "thoughts" && <Badge>{t("thoughts.sourceThoughts")}</Badge>}
                        {it.cta && <Badge tone="brand">{t(it.cta.kind === "comment" ? "content.ctaOnVideoComment" : "content.ctaOnVideoDm", { keyword: it.cta.keyword })}</Badge>}
                        <span className="text-sm text-muted">{t("content.words", { count: wordCount(it.script) })} · {t("content.duration", { seconds: estSeconds(it.script) })} · {t("content.takes", { count: it.takes.length })}</span>
                      </div>
                      <h2 className="mt-2 text-lg font-semibold leading-tight">{it.title}</h2>
                      {it.question && <p className="mt-1.5 flex gap-2 text-[15px] font-medium"><Mic size={17} className="mt-0.5 shrink-0 text-brand-ink" aria-hidden="true" />{it.question}</p>}
                      <p className="mt-1.5 line-clamp-2 text-[15px] leading-relaxed text-muted">{it.script}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Link href={recordHref([it.id])} className={buttonClass(it.status === "readyToRecord" ? "primary" : "secondary", "md")}><Video size={18} aria-hidden="true" />{it.takes.length ? t("studio.retake") : t("content.record")}</Link>
                        {it.takes.some((x) => x.stored) && <Link href={`/app/edit?id=${it.id}`} className={buttonClass("primary", "md")}><Scissors size={18} aria-hidden="true" />{t("editor.title")}</Link>}
                        {it.takes.some((x) => x.stored) && <Button variant="secondary" onClick={() => download(it)}><Download size={18} aria-hidden="true" />{t("content.download")}</Button>}
                        <Button variant="secondary" onClick={() => setEditing(it.id)}><Pencil size={17} aria-hidden="true" />{tc("edit")}</Button>
                        <Button variant="ghost" onClick={() => remove(it)} aria-label={`${t("content.select")}: ${it.title} ×`}><Trash2 size={18} aria-hidden="true" /></Button>
                      </div>
                    </div>
                  </div>
                </Card>
                )}
              </li>
            ))}
          </ul>
          {selected.length > 1 && (
            <div className="fixed inset-x-0 bottom-20 z-20 px-4 lg:bottom-6 lg:left-60">
              <Button size="lg" className="mx-auto flex w-full max-w-md shadow-card" onClick={() => router.push(recordHref(selected))}>
                <Video size={20} aria-hidden="true" />{t("content.recordSelected", { count: selected.length })}
              </Button>
            </div>
          )}
        </>
      )}
    </>
  );
}

/** How the headline and the captions will sit on the finished vertical video, in the brand's colours and caption style. */
function VideoPreview({ label, note, headline, caption, cta, brand }: { label: string; note: string; headline: string; caption: string; cta?: string; brand: BrandKit }) {
  const font = brand.font === "serif" ? "Georgia, serif" : brand.font === "mono" ? "ui-monospace, monospace" : "inherit";
  const text = brand.captionStyle === "bold" ? caption.toUpperCase() : caption;
  return (
    <aside aria-label={label} className="mx-auto w-full max-w-[230px]">
      <p className="mb-2 text-[13px] font-semibold uppercase tracking-[0.1em] text-muted">{label}</p>
      <div className="relative aspect-[9/16] overflow-hidden rounded-[1.4rem] border-[5px] border-[#1b1b2a] bg-[linear-gradient(160deg,#3a3a52,#16161f)]" style={{ fontFamily: font }}>
        <span className="absolute left-1/2 top-[38%] size-16 -translate-x-1/2 rounded-full bg-white/15" aria-hidden="true" />
        <span className="absolute left-1/2 top-[52%] h-[40%] w-[62%] -translate-x-1/2 rounded-t-[45%] bg-white/10" aria-hidden="true" />
        <p className="absolute inset-x-3 top-[9%] rounded-xl px-2.5 py-2 text-center text-[13px] font-extrabold uppercase leading-tight text-white" style={{ background: brand.primary, overflowWrap: "anywhere" }}>{headline}</p>
        {text && (
          <p className="absolute inset-x-2 top-[70%] text-center text-[15px] font-extrabold leading-tight">
            {brand.captionStyle === "highlight"
              ? <span className="rounded px-1.5 py-0.5 text-[#111]" style={{ background: brand.accent }}>{text}</span>
              : <span className="text-white" style={{ WebkitTextStroke: brand.captionStyle === "bold" ? "4px #000" : "3px #000", paintOrder: "stroke fill" }}>{text}</span>}
          </p>
        )}
        {cta && <p className="absolute inset-x-3 bottom-[7%] rounded-full bg-white px-2 py-1.5 text-center text-[12px] font-extrabold leading-tight text-[#12122b] shadow-lg" style={{ overflowWrap: "anywhere" }}>{cta}</p>}
      </div>
      <p className="mt-2 text-sm leading-snug text-muted">{note}</p>
    </aside>
  );
}

/** Add a new idea, or edit an existing one when `item` is given (recordings and editor settings are kept). */
function AddIdea({ onClose, item }: { onClose: () => void; item?: ContentItem }) {
  const t = useTranslations("app.content");
  const tc = useTranslations("common");
  const { ws, update } = useWorkspace();
  const [format, setFormat] = useState<"hook" | "qa">(item?.format ?? "hook");
  const [title, setTitle] = useState(item?.title ?? "");
  const [question, setQuestion] = useState(item?.question ?? "");
  const [script, setScript] = useState(item?.script ?? "");
  const [videoTitle, setVideoTitle] = useState(item?.videoTitle ?? "");
  const [ctaKind, setCtaKind] = useState<"none" | "comment" | "dm">(item?.cta?.kind ?? "none");
  const [keyword, setKeyword] = useState(item?.cta?.keyword ?? "");
  const [ctaMessage, setCtaMessage] = useState(item?.cta?.message ?? "");
  const [err, setErr] = useState<{ title?: string; script?: string }>({});
  if (!ws) return null;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const er: typeof err = {};
    if (!title.trim()) er.title = t("errTitle");
    if (wordCount(script) < 3) er.script = t("errScript");
    setErr(er);
    if (Object.keys(er).length) return;
    const key = normalizeKeyword(keyword);
    const cta = ctaKind !== "none" && key.length >= 2 ? { kind: ctaKind, keyword: key, message: ctaMessage.trim().slice(0, 500), auto: item?.cta?.auto ?? true } : undefined;
    const fields = { title: title.trim(), videoTitle: videoTitle.trim() || undefined, cta, format, question: format === "qa" ? question.trim() || undefined : undefined, script: script.trim() };
    if (item) {
      update((w) => ({ ...w, items: w.items.map((x) => {
        if (x.id !== item.id) return x;
        // A changed script gets fresh captions; a changed video title replaces the headline already placed in the editor.
        const edit = x.edit && { ...x.edit, captions: fields.script === x.script ? x.edit.captions : [], texts: x.edit.texts?.map((o, k) => (o.kind === "headline" && k === x.edit!.texts!.findIndex((h) => h.kind === "headline") && fields.videoTitle && fields.videoTitle !== x.videoTitle ? { ...o, text: fields.videoTitle } : o)) };
        return { ...x, ...fields, edit };
      }) }));
    } else {
      const created: ContentItem = { id: uid(), ...fields, language: ws.business?.contentLanguage ?? "en", status: "readyToRecord", source: "own", createdAt: new Date().toISOString(), takes: [] };
      update((w) => ({ ...w, items: [created, ...w.items] }));
    }
    onClose();
  };
  return (
    <Card className={item ? "p-5" : "mb-6 p-5"}>
      <div className="grid gap-6 lg:grid-cols-[1fr_230px]">
      <form onSubmit={submit} noValidate className="min-w-0 space-y-4">
        <fieldset>
          <legend className="mb-1.5 text-[15px] font-medium">{t("format")}</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["hook", "qa"] as const).map((f) => (
              <button key={f} type="button" aria-pressed={format === f} onClick={() => setFormat(f)} className={`min-h-12 rounded-control border px-2 text-[15px] font-medium ${format === f ? "border-brand bg-brand-soft text-brand-ink" : "border-line-strong"}`}>
                {f === "hook" ? t("formatHook") : t("formatQa")}
              </button>
            ))}
          </div>
        </fieldset>
        <Field label={t("ideaTitle")} htmlFor="idea-title" error={err.title}><input id="idea-title" value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} /></Field>
        <Field label={t("videoTitle")} htmlFor="idea-video-title" hint={t("videoTitleHint")}><input id="idea-video-title" value={videoTitle} onChange={(e) => setVideoTitle(e.target.value)} placeholder={title} maxLength={80} className={inputClass} /></Field>
        {format === "qa" && <Field label={t("question")} htmlFor="idea-q"><input id="idea-q" value={question} onChange={(e) => setQuestion(e.target.value)} className={inputClass} /></Field>}
        <Field label={t("scriptText")} htmlFor="idea-script" error={err.script}>
          <textarea id="idea-script" rows={6} value={script} onChange={(e) => setScript(e.target.value)} placeholder={t("scriptPlaceholder")} className={`${inputClass} py-3`} />
        </Field>
        <fieldset className="rounded-card border border-line p-4">
          <legend className="px-1 text-[15px] font-medium">{t("cta")}</legend>
          <div className="grid grid-cols-3 gap-2">
            {(["none", "comment", "dm"] as const).map((k) => (
              <button key={k} type="button" aria-pressed={ctaKind === k} onClick={() => setCtaKind(k)} className={`min-h-12 rounded-control border px-2 text-[15px] font-medium ${ctaKind === k ? "border-brand bg-brand-soft text-brand-ink" : "border-line-strong"}`}>{t(`ctaKind.${k}`)}</button>
            ))}
          </div>
          {ctaKind !== "none" && (
            <div className="mt-3 space-y-3">
              <Field label={t("ctaKeyword")} htmlFor="idea-cta-key" hint={t("ctaKeywordHint")}><input id="idea-cta-key" value={keyword} onChange={(e) => setKeyword(normalizeKeyword(e.target.value))} placeholder="TEAM" maxLength={20} className={`${inputClass} font-semibold uppercase tracking-wide`} /></Field>
              <Field label={t("ctaMessage")} htmlFor="idea-cta-msg" hint={ctaKind === "comment" ? t("ctaMessageHint") : t("ctaDmHint")}><textarea id="idea-cta-msg" rows={2} value={ctaMessage} onChange={(e) => setCtaMessage(e.target.value)} maxLength={500} className={`${inputClass} py-3`} /></Field>
              <p className="flex items-start gap-2 rounded-control bg-brand-soft/60 p-3 text-sm text-brand-ink"><Zap size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{t("ctaAutomation")}</p>
            </div>
          )}
        </fieldset>
        <div className="flex gap-2">
          <Button type="submit">{tc("save")}</Button>
          <Button type="button" variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
        </div>
      </form>
      <VideoPreview label={t("preview")} note={t("previewNote")} headline={videoTitle.trim() || (format === "qa" && question.trim() ? question.trim() : title.trim()) || t("videoTitle")} caption={script.trim().split(/\s+/).slice(0, 3).join(" ")} cta={ctaKind !== "none" && normalizeKeyword(keyword).length >= 2 ? t(ctaKind === "comment" ? "ctaOnVideoComment" : "ctaOnVideoDm", { keyword: normalizeKeyword(keyword) }) : ""} brand={ws.brandKit} />
      </div>
    </Card>
  );
}

/* ---------- Studio entry ---------- */
export function StudioScreen() {
  const t = useTranslations("app");
  const { ws } = useWorkspace();
  if (!ws) return null;
  const ready = ws.items.filter((i) => i.status === "readyToRecord");
  const minutes = Math.max(1, Math.round(ready.reduce((s, i) => s + estSeconds(i.script), 0) / 60));
  return (
    <>
      <PageTitle title={t("studio.title")} sub={t("studio.sub")} />
      {ready.length === 0 ? (
        <EmptyState icon={<Video size={32} />} title={t("studio.empty")} body={t("studio.emptyBody")} action={<Link href="/app/content" className={buttonClass()}>{t("content.addIdea")}</Link>} />
      ) : (
        <>
          {ready.length > 1 && (
            <Card className="mb-4 flex flex-wrap items-center justify-between gap-4 border-brand p-5">
              <div>
                <h2 className="text-xl font-semibold">{t("studio.batch")}</h2>
                <p className="text-muted">{t("studio.estimated", { minutes })}</p>
              </div>
              <Link href={recordHref(ready.map((r) => r.id))} className={buttonClass("primary", "lg", "w-full sm:w-auto")}><Video size={20} aria-hidden="true" />{t("studio.batchStart", { count: ready.length })}</Link>
            </Card>
          )}
          <ul className="space-y-3">
            {ready.map((it) => (
              <li key={it.id}>
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-muted">{it.format === "qa" ? t("content.formatQa") : t("content.formatHook")} · {t("content.duration", { seconds: estSeconds(it.script) })}</p>
                    <h2 className="text-lg font-semibold leading-tight">{it.title}</h2>
                  </div>
                  <Link href={recordHref([it.id])} className={buttonClass("secondary")}>{t("studio.open")}</Link>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/* ---------- Modules that are not active yet: honest state, no fake data ---------- */
const placeholderIcons = { research: Search, calendar: CalendarDays, community: Inbox, analytics: BarChart3 };
export function PlaceholderScreen({ module }: { module: keyof typeof placeholderIcons }) {
  const t = useTranslations("app.placeholder");
  const Icon = placeholderIcons[module];
  return (
    <>
      <PageTitle title={t(`${module}Title`)} sub={t(`${module}Body`)} />
      <EmptyState icon={<Icon size={32} />} title={t("status")} body={t("roadmap")} />
    </>
  );
}

/* ---------- Settings ---------- */
export function SettingsScreen() {
  const t = useTranslations("app");
  const tm = useTranslations("markets");
  const to = useTranslations("onboarding");
  const ta = useTranslations("admin");
  const tsoc = useTranslations("social");
  const locale = useLocale();
  const router = useRouter();
  const { ws, user, update } = useWorkspace();
  const b = useMemo(() => (ws ? balance(ws.ledger) : null), [ws]);
  if (!ws || !b) return null;
  const fmt = (n: number) => formatCredits(locale, n);
  const history = ws.ledger.filter((e) => e.status !== "released").slice().reverse();
  return (
    <>
      <PageTitle title={t("settings.title")} />
      <div className="space-y-4">
        <Card className="p-5">
          <h2 className="text-lg font-semibold">{t("settings.credits")}</h2>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div><p className="text-sm text-muted">{t("settings.available")}</p><p className="text-3xl font-semibold">{fmt(b.available)}</p></div>
            <div><p className="text-sm text-muted">{t("settings.used")}</p><p className="text-3xl font-semibold">{fmt(b.used)}</p></div>
          </div>
          <div className="mt-3" role="progressbar" aria-label={t("settings.used")} aria-valuemin={0} aria-valuemax={Math.round(b.available + b.used)} aria-valuenow={Math.round(b.used)}>
            <div className="h-3 overflow-hidden rounded-full bg-subtle"><div className="h-full rounded-full bg-grad-brand transition-[width] duration-500" style={{ width: `${Math.min(100, (b.used / Math.max(1, b.available + b.used)) * 100)}%` }} /></div>
            <p className="mt-1.5 text-sm text-muted">{t("settings.usedOf", { used: fmt(b.used), total: fmt(b.available + b.used) })}</p>
          </div>
          <p className="mt-3 text-sm text-muted">{t("settings.expires", { date: new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(ws.trial.endsAt) })}</p>
          <div className="mt-4 rounded-card border border-line-strong p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h3 className="text-[17px] font-semibold">{t("settings.planTitle", { name: paidPlan.name })}</h3>
              <p className="text-[17px] font-semibold">{t("settings.planPrice", { usd: new Intl.NumberFormat(locale, { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(paidPlan.usd), eur: new Intl.NumberFormat(locale, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(paidPlan.eur) })}</p>
            </div>
            <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{t("settings.planIncludes", { credits: paidPlan.creditsPerMonth, reels: paidPlan.reelsPerMonth })}</p>
            <ul className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {(["research", "thoughts", "script_generation", "realtime_stt", "image_generation", "video_generation"] as const).map((op) => (
                <li key={op} className="flex justify-between gap-3 border-b border-line py-1.5"><span>{t(`ledger.${op}`)}</span><span className="font-mono text-muted">{fmt(operationPricing[op].creditsPerUnit)}</span></li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-muted">{t("settings.billingPending")}</p>
          </div>
          <h3 className="mb-2 mt-5 text-[15px] font-semibold">{t("settings.usageHistory")}</h3>
          <ul className="divide-y divide-line text-[15px]">
            {history.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
                <span>{t(`ledger.${e.operation}`)}<span className="ml-2 text-sm text-muted">{new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(e.ts)}</span></span>
                <span className={`font-mono ${e.credits > 0 ? "text-ok" : ""}`}>{e.credits > 0 ? "+" : ""}{fmt(e.credits)}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="space-y-4 p-5">
          <div>
            <p className="text-[15px] font-medium">{t("settings.interfaceLanguage")}</p>
            <p className="text-sm text-muted">{t("settings.interfaceLanguageHint")}</p>
            <div className="mt-1 flex items-center gap-2"><LanguageSwitcher className="border border-line-strong" /><ThemeToggle /></div>
          </div>
          {ws.business && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("settings.contentLanguage")} htmlFor="set-lang" hint={to("contentLanguageHint")}>
                <select id="set-lang" value={ws.business.contentLanguage} onChange={(e) => update((w) => ({ ...w, business: { ...w.business!, contentLanguage: e.target.value as Locale } }))} className={inputClass}>
                  {locales.map((l) => <option key={l} value={l}>{localeNames[l]}</option>)}
                </select>
              </Field>
              <Field label={t("settings.targetMarket")} htmlFor="set-market" hint={to("targetMarketHint")}>
                <select id="set-market" value={ws.business.targetMarket} onChange={(e) => update((w) => ({ ...w, business: { ...w.business!, targetMarket: e.target.value } }))} className={inputClass}>
                  {targetMarkets.map((m) => <option key={m} value={m}>{tm(m)}</option>)}
                </select>
              </Field>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 text-lg font-semibold">{tsoc("title")}</h2>
          <SocialConnect />
        </Card>

        <Card className="p-5">
          <h2 className="text-lg font-semibold">{t("settings.data")}</h2>
          <p className="mt-1 text-[15px] text-muted">{ws.user.name} · {ws.user.email}</p>
          <Button variant="secondary" className="mt-3" onClick={async () => { await logout(); router.replace("/login"); }}><LogOut size={18} aria-hidden="true" />{t("settings.logout")}</Button>
          <p className="mt-3 text-[15px] text-muted">{t("settings.deleteWorkspaceBody")}</p>
          {user?.role === "admin" && <Link href="/admin" className="mt-3 block text-[15px] font-semibold text-brand-ink hover:underline">{ta("title")} · {ta("apiKeys")}</Link>}
          <Button variant="danger" className="mt-3" onClick={async () => {
            if (!window.confirm(t("settings.deleteConfirm"))) return;
            await clearTakes();
            await deleteAccount();
            router.replace("/");
          }}><Trash2 size={18} aria-hidden="true" />{t("settings.deleteWorkspace")}</Button>
        </Card>
      </div>
    </>
  );
}
