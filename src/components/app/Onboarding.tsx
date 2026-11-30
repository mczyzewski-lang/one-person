"use client";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, Check, CircleHelp, Globe, Layers, Loader2, MessageCircle, Mic, Package, Pencil, Plus, Sparkles, Star, TriangleAlert, Users, Video, X, type LucideIcon } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { localeNames, locales, type Locale } from "@/i18n/routing";
import { industries, targetMarkets } from "@/lib/config/site";
import { Button } from "@/components/ui/Button";
import { Badge, Field, inputClass } from "@/components/ui/primitives";
import { Logo } from "@/components/brand/Logo";
import { useWorkspace, flushWorkspace, applyServerLedger, uid, estSeconds, type BrandKit, type BusinessProfile, type ContentItem } from "@/lib/store/workspace";
import { loadSamples, samplesToItems } from "@/lib/store/samples";
import { track } from "@/lib/analytics/events";
import { SocialConnect } from "./SocialConnect";

const TOTAL = 5;
const fonts: Record<BrandKit["font"], string> = { sans: "var(--font-sans)", serif: "Georgia, 'Times New Roman', serif", mono: "var(--font-mono)" };

interface SiteInfo { url: string; host: string; title: string | null; description: string | null; image: string | null; screenshot: string | null; themeColor: string | null; brand?: { primary: string | null; accent: string | null; font: "sans" | "serif" | "mono" } | null }

/**
 * Preview of the user's website in a small browser frame: a real screenshot
 * taken on the server; if that is unavailable, the page's share image
 * (og:image); otherwise a neutral placeholder.
 */
function SiteCard({ site, url, loading, compact, alt }: { site: SiteInfo | null; url: string; loading: boolean; compact?: boolean; alt: string }) {
  const [broken, setBroken] = useState(false);
  const picture = site?.screenshot ?? (broken ? null : site?.image ?? null);
  const host = site?.host ?? url.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  return (
    <div className={`overflow-hidden rounded-card border border-line-strong bg-surface ${compact ? "flex items-stretch" : ""}`}>
      {!compact && (
        <div className="flex items-center gap-2 border-b border-line bg-subtle px-3 py-2">
          <span className="flex gap-1.5" aria-hidden="true"><i className="size-2.5 rounded-full bg-line-strong" /><i className="size-2.5 rounded-full bg-line-strong" /><i className="size-2.5 rounded-full bg-line-strong" /></span>
          <span className="min-w-0 flex-1 truncate rounded-full bg-surface px-3 py-1 text-[13px] text-muted">{host}</span>
        </div>
      )}
      <div className={compact ? "relative w-28 shrink-0 bg-subtle" : `relative bg-subtle ${site?.screenshot ? "aspect-[1280/800]" : "aspect-[1200/630]"}`}>
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote image from the customer's own site
          <img src={picture} alt={alt} referrerPolicy="no-referrer" onError={() => setBroken(true)} className="absolute inset-0 size-full object-cover object-top" />
        ) : (
          <div className="absolute inset-0 grid place-items-center text-muted">
            {loading ? <Loader2 size={28} className="animate-spin" aria-hidden="true" /> : <Globe size={compact ? 24 : 36} aria-hidden="true" />}
          </div>
        )}
      </div>
      {(site?.title || site?.description) && (
        <div className="min-w-0 p-3">
          {site.title && <p className="truncate font-semibold">{site.title}</p>}
          {site.description && <p className="mt-0.5 line-clamp-2 text-sm text-muted">{site.description}</p>}
          {compact && <p className="mt-0.5 truncate text-[13px] text-muted">{host}</p>}
        </div>
      )}
    </div>
  );
}

const DEFAULT_MARKET: Record<string, string> = { en: "US", es: "ES", de: "DE", pl: "PL", fr: "FR" };
const hostOf = (url: string) => url.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/[/?#].*$/, "");

interface CardLabels { edit: string; done: string; add: string; remove: string }

function CardShell({ field, icon: Icon, label, help, editing, onToggle, labels, children }: { field: string; icon: LucideIcon; label: string; help: string; editing: boolean; onToggle: () => void; labels: CardLabels; children: React.ReactNode }) {
  return (
    <section data-field={field} className={`rounded-card border bg-surface p-4 transition-colors ${editing ? "border-brand ring-2 ring-brand/15" : "border-line"}`}>
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-ink"><Icon size={19} aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold leading-tight">{label}</h2>
          <p className="text-sm text-muted">{help}</p>
        </div>
        <button type="button" onClick={onToggle} aria-pressed={editing} className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold ${editing ? "bg-brand text-on-brand" : "bg-subtle text-ink hover:bg-brand-soft"}`}>
          {editing ? <Check size={15} aria-hidden="true" /> : <Pencil size={14} aria-hidden="true" />}{editing ? labels.done : labels.edit}
        </button>
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** A profile field shown as readable text; tap it (or Edit) to change it in place. */
function TextCard({ field, icon, label, help, value, onChange, labels }: { field: string; icon: LucideIcon; label: string; help: string; value: string; onChange: (v: string) => void; labels: CardLabels }) {
  const [editing, setEditing] = useState(false);
  return (
    <CardShell field={field} icon={icon} label={label} help={help} editing={editing} onToggle={() => setEditing(!editing)} labels={labels}>
      {editing ? (
        <textarea aria-label={label} autoFocus rows={3} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputClass} py-3 text-[17px] leading-relaxed`} />
      ) : (
        <button type="button" onClick={() => setEditing(true)} className="block w-full rounded-control text-left text-[17px] leading-relaxed hover:bg-subtle">{value || "—"}</button>
      )}
    </CardShell>
  );
}

/** A list field (customer problems, content pillars): rows or chips, with add and remove while editing. */
function ListCard({ field, icon, label, help, items, onChange, labels, chips }: { field: string; icon: LucideIcon; label: string; help: string; items: string[]; onChange: (v: string[]) => void; labels: CardLabels; chips?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const add = () => { if (draft.trim()) { onChange([...items, draft.trim()]); setDraft(""); } };
  const shown = items.filter((x) => x.trim());
  return (
    <CardShell field={field} icon={icon} label={label} help={help} editing={editing} onToggle={() => { if (editing) add(); setEditing(!editing); }} labels={labels}>
      {!editing && (chips ? (
        <ul className="flex flex-wrap gap-2">{shown.map((x, i) => <li key={i} className="rounded-full bg-brand-soft px-3 py-1 text-[15px] font-medium text-brand-ink">{x}</li>)}</ul>
      ) : (
        <ul className="space-y-2">{shown.map((x, i) => <li key={i} className="flex gap-2.5 text-[17px] leading-snug"><span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-brand" aria-hidden="true" />{x}</li>)}</ul>
      ))}
      {editing && (
        <div className="space-y-2">
          {items.map((x, i) => (
            <div key={i} className="flex gap-2">
              <input aria-label={`${label} ${i + 1}`} value={x} onChange={(e) => onChange(items.map((y, j) => (j === i ? e.target.value : y)))} className={`${inputClass} !min-h-11 min-w-0 flex-1`} />
              <button type="button" aria-label={`${labels.remove}: ${x}`} onClick={() => onChange(items.filter((_, j) => j !== i))} className="grid size-11 shrink-0 place-items-center rounded-control text-muted hover:bg-subtle hover:text-danger"><X size={18} /></button>
            </div>
          ))}
          <div className="flex gap-2">
            <input aria-label={labels.add} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} placeholder={labels.add} className={`${inputClass} !min-h-11 min-w-0 flex-1`} />
            <button type="button" aria-label={labels.add} onClick={add} className="grid size-11 shrink-0 place-items-center rounded-control bg-subtle hover:bg-brand-soft"><Plus size={18} /></button>
          </div>
        </div>
      )}
    </CardShell>
  );
}

function StageRow({ state, label }: { state: "pending" | "active" | "done" | "failed"; label: string }) {
  return (
    <li className={`flex items-start gap-3 text-[17px] ${state === "pending" ? "text-muted" : ""}`}>
      <span className="mt-0.5 grid size-6 shrink-0 place-items-center">
        {state === "active" && <Loader2 size={20} className="animate-spin text-brand-ink" aria-hidden="true" />}
        {state === "done" && <Check size={20} className="text-ok" aria-hidden="true" />}
        {state === "failed" && <TriangleAlert size={20} className="text-warn" aria-hidden="true" />}
        {state === "pending" && <span className="size-2 rounded-full bg-line-strong" />}
      </span>
      <span className={state === "active" ? "font-medium" : ""}>{label}</span>
    </li>
  );
}

/** Short onboarding that ends with a script the user can record immediately. */
export function Onboarding() {
  const t = useTranslations();
  const locale = useLocale() as Locale;
  const router = useRouter();
  const { ws, update } = useWorkspace();
  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [biz, setBiz] = useState({ name: "", website: "", industry: "other", contentLanguage: locale, targetMarket: DEFAULT_MARKET[locale] ?? "US", description: "" });
  const [hasSite, setHasSite] = useState(true);
  const [showLang, setShowLang] = useState(false);
  // A website typed on the landing page is carried into the first step.
  useEffect(() => {
    try {
      const carried = sessionStorage.getItem("op.site");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time prefill from the landing page
      if (carried) setBiz((b) => (b.website ? b : { ...b, website: carried }));
    } catch {}
  }, []);
  const [profile, setProfile] = useState<BusinessProfile | null>(null);
  const [brand, setBrand] = useState<BrandKit>({ primary: "#5b2ee5", accent: "#f59e6b", font: "sans", captionStyle: "bold" });
  const [items, setItems] = useState<ContentItem[]>([]);
  const [connected, setConnected] = useState(0);
  const [stage, setStage] = useState<"fetch" | "organize" | "confirm">("confirm");
  const [site, setSite] = useState<SiteInfo | null>(null);
  const [siteFailed, setSiteFailed] = useState(false);
  const [summary, setSummary] = useState("");
  const [basedOn, setBasedOn] = useState<"website" | "description" | "template">("template");

  // Set when this screen itself completes onboarding, so the "already onboarded"
  // redirect below does not override the navigation to the Recording Studio.
  const leaving = useRef(false);
  useEffect(() => {
    if (leaving.current) return;
    if (ws === null) router.replace("/login");
    else if (ws?.onboarded) router.replace("/app");
  }, [ws, router]);

  if (!ws) return <p className="p-8 text-center text-muted">{t("common.loading")}</p>;

  const next = () => { setErrors({}); setStep((s) => Math.min(TOTAL, s + 1)); window.scrollTo({ top: 0 }); };

  const submitBusiness = async () => {
    const e: Record<string, string> = {};
    const website = hasSite ? biz.website.trim() : "";
    if (hasSite && !/^(https?:\/\/)?[^\s.]+\.[^\s]{2,}$/i.test(website)) e.website = t("onboarding.errWebsite");
    if (!hasSite && !biz.name.trim()) e.name = t("onboarding.errBusinessName");
    if (!hasSite && biz.description.trim().length < 15) e.description = t("onboarding.errDescription");
    setErrors(e);
    if (Object.keys(e).length) return;
    setSite(null); setSiteFailed(false); setSummary(""); setProfile(null);
    setStage(website ? "fetch" : "organize");
    next();
    // 1) Read the website (real request; the preview card shows what came back).
    let siteOk = false;
    if (website) {
      try {
        const r = await fetch("/api/site/preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: website, language: biz.contentLanguage }) });
        if (r.ok) {
          const data = (await r.json()) as SiteInfo;
          setSite(data);
          siteOk = true;
          // Brand Kit starts from the colours and font the website really uses.
          const fromSite = data.brand;
          const primary = fromSite?.primary ?? data.themeColor;
          if (primary || fromSite) setBrand((bk) => ({ ...bk, primary: primary ?? bk.primary, accent: fromSite?.accent ?? bk.accent, font: fromSite?.font ?? bk.font }));
        } else setSiteFailed(true);
      } catch { setSiteFailed(true); }
      setStage("organize");
    }
    // 2) Let the AI organize it into a profile and first scripts; fall back to the industry template.
    try {
      const r = await fetch("/api/ai/business-profile", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ website: siteOk ? website : "", businessName: biz.name, industry: biz.industry === "other" ? "" : biz.industry, contentLanguage: biz.contentLanguage, targetMarket: biz.targetMarket, description: biz.description }),
      });
      const data = (await r.json().catch(() => ({}))) as Partial<BusinessProfile> & { businessName?: string; industry?: string; summary?: string; basedOn?: "website" | "description"; ledger?: never; scripts?: { title: string; format: "hook" | "qa"; question: string; script: string }[] };
      applyServerLedger(data.ledger);
      if (!r.ok || !data.icp || !data.scripts?.length) throw new Error("fallback");
      setProfile({ icp: data.icp, services: data.services ?? "", usp: data.usp ?? "", problems: data.problems ?? [], tone: data.tone ?? "", pillars: data.pillars ?? [] });
      setSummary(data.summary ?? "");
      setBiz((bz) => ({ ...bz, name: bz.name.trim() || data.businessName?.trim() || hostOf(website), industry: data.industry && (data.industry === "other" || industries.some((i) => i.key === data.industry)) ? data.industry : bz.industry }));
      setBasedOn(data.basedOn ?? "description");
      const now = new Date().toISOString();
      setItems(data.scripts.map((sc) => ({ id: uid(), title: sc.title, format: sc.format, question: sc.format === "qa" && sc.question ? sc.question : undefined, script: sc.script, language: biz.contentLanguage, status: "readyToRecord", source: "ai", createdAt: now, takes: [] })));
    } catch {
      const set = await loadSamples(biz.contentLanguage, biz.industry);
      setProfile(set.profile);
      setItems(samplesToItems(set, biz.contentLanguage));
      setBasedOn("template");
      setBiz((bz) => ({ ...bz, name: bz.name.trim() || hostOf(website) }));
    }
    setStage("confirm");
  };

  const finish = (recordId?: string) => {
    leaving.current = true;
    update((w) => ({ ...w, onboarded: true, business: { ...biz, website: hasSite ? biz.website.trim() : "", name: biz.name.trim() || hostOf(biz.website) || "—" }, profile, brandKit: brand, items: [...items, ...w.items] }));
    track("Business Profile Completed", { industry: biz.industry, content_language: biz.contentLanguage, target_market: biz.targetMarket });
    track("Brand Kit Created");
    track("First Script Generated", { source: "sample" });
    void flushWorkspace();
    router.push(recordId ? `/app/record?ids=${recordId}` : "/app");
  };

  const labels = { edit: t("onboarding.editField"), done: t("onboarding.doneEditing"), add: t("onboarding.addItem"), remove: t("onboarding.removeItem") };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-4 pb-10 sm:px-6">
      <header className="flex h-16 items-center justify-between">
        <Logo size={26} />
        <span className="text-sm text-muted">{t("onboarding.stepLabel", { current: step, total: TOTAL })}</span>
      </header>
      <div className="mb-8 h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={1} aria-valuemax={TOTAL} aria-valuenow={step}>
        <div className="h-full rounded-full bg-brand transition-all duration-300" style={{ width: `${(step / TOTAL) * 100}%` }} />
      </div>
      {step > 1 && !(step === 2 && stage !== "confirm") && (
        <button type="button" onClick={() => setStep(step - 1)} className="-ml-1 mb-3 inline-flex min-h-11 items-center gap-1 self-start text-[15px] text-muted hover:text-ink">
          <ArrowLeft size={18} aria-hidden="true" />{t("common.back")}
        </button>
      )}

      {step === 1 && (
        <form className="animate-rise" noValidate onSubmit={(e) => { e.preventDefault(); void submitBusiness(); }}>
          <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">{t("onboarding.s1Title")}</h1>
          <p className="mt-2 text-lg text-muted">{t("onboarding.s1Sub")}</p>
          <div className="mt-8 space-y-5">
            {hasSite ? (
              <Field label={t("onboarding.websiteLabel")} htmlFor="biz-web" error={errors.website}>
                <div className="relative">
                  <Globe size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
                  <input id="biz-web" type="text" inputMode="url" autoComplete="url" autoCapitalize="none" spellCheck={false} placeholder={t("onboarding.websitePlaceholder")} value={biz.website} onChange={(e) => setBiz({ ...biz, website: e.target.value })} className={`${inputClass} !min-h-14 pl-12 text-lg`} />
                </div>
              </Field>
            ) : (
              <>
                <Field label={t("onboarding.businessName")} htmlFor="biz-name" error={errors.name}>
                  <input id="biz-name" autoComplete="organization" value={biz.name} onChange={(e) => setBiz({ ...biz, name: e.target.value })} className={inputClass} />
                </Field>
                <Field label={t("onboarding.whatYouDo")} htmlFor="biz-desc" hint={t("onboarding.whatYouDoHint")} error={errors.description}>
                  <textarea id="biz-desc" rows={4} value={biz.description} onChange={(e) => setBiz({ ...biz, description: e.target.value })} className={`${inputClass} py-3`} />
                </Field>
              </>
            )}
          </div>
          <Button type="submit" size="lg" className="mt-6 w-full"><Sparkles size={20} aria-hidden="true" />{t("onboarding.startAnalysis")}</Button>
          <button type="button" onClick={() => { setHasSite(!hasSite); setErrors({}); }} className="mx-auto mt-3 block min-h-11 px-2 text-[15px] font-semibold text-brand-ink hover:underline">
            {hasSite ? t("onboarding.noWebsite") : t("onboarding.haveWebsite")}
          </button>
          <div className="mt-6 border-t border-line pt-4 text-center text-[15px] text-muted">
            {t("onboarding.contentIn", { language: localeNames[biz.contentLanguage], market: t(`markets.${biz.targetMarket}`) })}{" "}
            <button type="button" onClick={() => setShowLang(!showLang)} aria-expanded={showLang} className="min-h-11 px-1 font-semibold text-ink underline underline-offset-2">{t("onboarding.change")}</button>
          </div>
          {showLang && (
            <div className="mt-2 grid gap-4 sm:grid-cols-2">
              <Field label={t("onboarding.contentLanguage")} htmlFor="biz-lang" hint={t("onboarding.contentLanguageHint")}>
                <select id="biz-lang" value={biz.contentLanguage} onChange={(e) => setBiz({ ...biz, contentLanguage: e.target.value as Locale })} className={inputClass}>
                  {locales.map((l) => <option key={l} value={l}>{localeNames[l]}</option>)}
                </select>
              </Field>
              <Field label={t("onboarding.targetMarket")} htmlFor="biz-market" hint={t("onboarding.targetMarketHint")}>
                <select id="biz-market" value={biz.targetMarket} onChange={(e) => setBiz({ ...biz, targetMarket: e.target.value })} className={inputClass}>
                  {targetMarkets.map((m) => <option key={m} value={m}>{t(`markets.${m}`)}</option>)}
                </select>
              </Field>
            </div>
          )}
        </form>
      )}

      {step === 2 && stage !== "confirm" && (
        <div className="animate-rise" aria-live="polite">
          <h1 className="text-3xl font-semibold sm:text-4xl">{t("onboarding.analyzing")}</h1>
          <p className="mt-2 text-lg text-muted">{t("onboarding.analyzingWait")}</p>
          {hasSite && biz.website.trim() && <div className="mt-6"><SiteCard site={site} url={biz.website} loading={stage === "fetch"} alt={t("onboarding.previewAlt", { host: site?.host ?? biz.website })} /></div>}
          <ul className="mt-6 space-y-3">
            {hasSite && biz.website.trim() ? (
              <StageRow state={stage === "fetch" ? "active" : siteFailed ? "failed" : "done"}
                label={stage === "fetch" ? t("onboarding.stageFetch") : siteFailed ? t("onboarding.stageFetchFail") : t("onboarding.stageFetchDone", { title: site?.title ?? site?.host ?? "" })} />
            ) : <StageRow state="done" label={t("onboarding.stageNoSite")} />}
            <StageRow state={stage === "organize" ? "active" : "pending"} label={t("onboarding.stageOrganize")} />
          </ul>
        </div>
      )}

      {step === 2 && stage === "confirm" && profile && (
        <div className="animate-rise">
          <h1 className="text-3xl font-semibold sm:text-4xl">{t("onboarding.s2Title")}</h1>
          <p className="mt-2 text-lg text-muted">{t("onboarding.s2Sub")}</p>
          <div className="mt-6 rounded-card border border-line bg-subtle p-4">
            <Badge tone={basedOn === "template" ? "warn" : "ok"}>{t(basedOn === "website" ? "onboarding.basedOnWebsite" : basedOn === "description" ? "onboarding.basedOnDescription" : "onboarding.basedOnTemplate")}</Badge>
            {site && basedOn === "website" && <div className="mt-3"><SiteCard site={site} url={biz.website} loading={false} compact alt={t("onboarding.previewAlt", { host: site.host })} /></div>}
            {summary && <p className="mt-3 text-[17px] leading-relaxed"><span className="font-semibold">{t("onboarding.summary")}: </span>{summary}</p>}
          </div>
          <div className="mt-4 space-y-3">
            <div className="rounded-card border border-line bg-surface p-4">
              <p className="mb-3 text-[13px] font-semibold uppercase tracking-[0.1em] text-muted">{t("onboarding.basics")}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("onboarding.businessName")} htmlFor="p-name">
                  <input id="p-name" value={biz.name} onChange={(e) => setBiz({ ...biz, name: e.target.value })} className={inputClass} />
                </Field>
                <Field label={t("onboarding.industry")} htmlFor="p-industry">
                  <select id="p-industry" value={biz.industry} onChange={(e) => setBiz({ ...biz, industry: e.target.value })} className={inputClass}>
                    {industries.map((i) => <option key={i.key} value={i.key}>{t(`industries.${i.key}.name`)}</option>)}
                    <option value="other">{t("onboarding.industryOther")}</option>
                  </select>
                </Field>
              </div>
            </div>
            <TextCard field="icp" icon={Users} label={t("onboarding.icp")} help={t("onboarding.icpHelp")} value={profile.icp} onChange={(v) => setProfile({ ...profile, icp: v })} labels={labels} />
            <TextCard field="services" icon={Package} label={t("onboarding.services")} help={t("onboarding.servicesHelp")} value={profile.services} onChange={(v) => setProfile({ ...profile, services: v })} labels={labels} />
            <TextCard field="usp" icon={Star} label={t("onboarding.usp")} help={t("onboarding.uspHelp")} value={profile.usp} onChange={(v) => setProfile({ ...profile, usp: v })} labels={labels} />
            <ListCard field="problems" icon={CircleHelp} label={t("onboarding.problems")} help={t("onboarding.problemsHelp")} items={profile.problems} onChange={(v) => setProfile({ ...profile, problems: v })} labels={labels} />
            <TextCard field="tone" icon={MessageCircle} label={t("onboarding.tone")} help={t("onboarding.toneHelp")} value={profile.tone} onChange={(v) => setProfile({ ...profile, tone: v })} labels={labels} />
            <ListCard field="pillars" chips icon={Layers} label={t("onboarding.pillars")} help={t("onboarding.pillarsHelp")} items={profile.pillars} onChange={(v) => setProfile({ ...profile, pillars: v })} labels={labels} />
          </div>
          <Button size="lg" className="mt-8 w-full" onClick={next}><Check size={20} aria-hidden="true" />{t("onboarding.confirmProfile")}</Button>
        </div>
      )}

      {step === 3 && (
        <div className="animate-rise">
          <h1 className="text-3xl font-semibold sm:text-4xl">{t("onboarding.s3Title")}</h1>
          <p className="mt-2 text-lg text-muted">{t("onboarding.s3Sub")}</p>
          <div className="mt-6"><SocialConnect onChange={setConnected} /></div>
          <Button size="lg" variant={connected ? "primary" : "secondary"} className="mt-8 w-full" onClick={next}>{connected ? t("common.continue") : t("common.skip")}</Button>
        </div>
      )}

      {step === 4 && (
        <div className="animate-rise">
          <h1 className="text-3xl font-semibold sm:text-4xl">{t("onboarding.s4Title")}</h1>
          <p className="mt-2 text-lg text-muted">{t("onboarding.s4Sub")}</p>
          <div className="mt-8 grid gap-8 sm:grid-cols-[1fr_200px]">
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                {(["primary", "accent"] as const).map((k) => (
                  <Field key={k} label={t(k === "primary" ? "onboarding.primaryColor" : "onboarding.accentColor")} htmlFor={`bk-${k}`}>
                    <input id={`bk-${k}`} type="color" value={brand[k]} onChange={(e) => setBrand({ ...brand, [k]: e.target.value })} className="h-12 w-full cursor-pointer rounded-control border border-line-strong bg-surface p-1" />
                  </Field>
                ))}
              </div>
              <Field label={t("onboarding.font")} htmlFor="bk-font">
                <select id="bk-font" value={brand.font} onChange={(e) => setBrand({ ...brand, font: e.target.value as BrandKit["font"] })} className={inputClass}>
                  <option value="sans">Sans</option><option value="serif">Serif</option><option value="mono">Mono</option>
                </select>
              </Field>
              <fieldset>
                <legend className="mb-1.5 text-[15px] font-medium">{t("onboarding.captionStyle")}</legend>
                <div className="grid grid-cols-3 gap-2">
                  {(["clean", "bold", "highlight"] as const).map((s) => (
                    <button key={s} type="button" aria-pressed={brand.captionStyle === s} onClick={() => setBrand({ ...brand, captionStyle: s })}
                      className={`min-h-12 rounded-control border px-2 text-[15px] font-medium ${brand.captionStyle === s ? "border-brand bg-brand-soft text-brand-ink" : "border-line-strong bg-surface"}`}>
                      {t(`onboarding.caption${s[0].toUpperCase()}${s.slice(1)}` as "onboarding.captionClean")}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
            <figure className="mx-auto w-[200px]">
              <div className="relative aspect-[9/16] overflow-hidden rounded-3xl border-4 border-[#1b1b2a] bg-[radial-gradient(120%_80%_at_50%_30%,#4a4a66_0%,#1c1c2b_60%,#0d0d16_100%)]" style={{ fontFamily: fonts[brand.font] }}>
                <div className="absolute left-1/2 top-[34%] size-16 -translate-x-1/2 rounded-full bg-white/15" />
                <div className="absolute left-1/2 top-[49%] h-40 w-32 -translate-x-1/2 rounded-t-[4rem] bg-white/15" />
                <p className="absolute inset-x-3 top-5 rounded-lg px-2 py-1.5 text-center text-[13px] font-bold leading-tight text-white" style={{ background: brand.primary }}>{t("onboarding.previewHook")}</p>
                <p className="absolute inset-x-3 bottom-8 text-center text-[13px] leading-tight text-white" style={{ fontWeight: brand.captionStyle === "clean" ? 500 : 800, textShadow: "0 1px 4px rgb(0 0 0 / .8)", textTransform: brand.captionStyle === "bold" ? "uppercase" : "none" }}>
                  {brand.captionStyle === "highlight"
                    ? <span className="rounded px-1 py-0.5 text-black [box-decoration-break:clone]" style={{ background: brand.accent }}>{t("onboarding.previewCaption")}</span>
                    : t("onboarding.previewCaption")}
                </p>
              </div>
              <figcaption className="mt-2 text-center text-sm text-muted">{t("onboarding.livePreview")}</figcaption>
            </figure>
          </div>
          <Button size="lg" className="mt-8 w-full" onClick={next}>{t("common.continue")}</Button>
        </div>
      )}

      {step === 5 && (
        <div className="animate-rise">
          <h1 className="text-3xl font-semibold sm:text-4xl">{t("onboarding.s5Title")}</h1>
          <p className="mt-2 text-lg text-muted">{t("onboarding.s5Sub")}</p>
          <ul className="mt-6 space-y-3">
            {items.map((it) => (
              <li key={it.id} className="rounded-card border border-line bg-surface p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="brand">{it.format === "qa" ? t("app.content.formatQa") : t("app.content.formatHook")}</Badge>
                  <span className="text-sm text-muted">{t("app.content.duration", { seconds: estSeconds(it.script) })}</span>
                </div>
                <h2 className="mt-2 text-xl font-semibold leading-tight">{it.title}</h2>
                {it.question && <p className="mt-2 flex gap-2 text-[15px] font-medium"><Mic size={18} className="mt-0.5 shrink-0 text-brand-ink" aria-hidden="true" />{it.question}</p>}
                <p className="mt-2 line-clamp-3 text-[15px] leading-relaxed text-muted">{it.script}</p>
                <Button className="mt-4 w-full sm:w-auto" onClick={() => finish(it.id)}><Video size={18} aria-hidden="true" />{t("onboarding.recordThis")}</Button>
              </li>
            ))}
          </ul>
          <Button variant="secondary" size="lg" className="mt-6 w-full" onClick={() => finish()}>{t("onboarding.goToApp")}</Button>
        </div>
      )}
    </div>
  );
}
