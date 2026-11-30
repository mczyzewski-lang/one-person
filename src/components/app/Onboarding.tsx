"use client";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, Check, Globe, Loader2, Mic, TriangleAlert, Video } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { localeNames, locales, type Locale } from "@/i18n/routing";
import { industries, targetMarkets } from "@/lib/config/site";
import { Button } from "@/components/ui/Button";
import { Badge, Field, inputClass } from "@/components/ui/primitives";
import { Logo } from "@/components/brand/Logo";
import { useWorkspace, flushWorkspace, applyServerLedger, uid, estSeconds, type BrandKit, type BusinessProfile, type ContentItem } from "@/lib/store/workspace";
import { loadSamples, samplesToItems } from "@/lib/store/samples";
import { track } from "@/lib/analytics/events";

const TOTAL = 5;
const fonts: Record<BrandKit["font"], string> = { sans: "var(--font-sans)", serif: "Georgia, 'Times New Roman', serif", mono: "var(--font-mono)" };

interface SiteInfo { url: string; host: string; title: string | null; description: string | null; image: string | null; themeColor: string | null }

/**
 * Preview of the user's website in a small browser frame. It shows the page's
 * own share image (og:image) with its title and description; when the site has
 * no share image, a neutral placeholder is shown instead.
 */
function SiteCard({ site, url, loading, compact, alt }: { site: SiteInfo | null; url: string; loading: boolean; compact?: boolean; alt: string }) {
  const [broken, setBroken] = useState(false);
  const host = site?.host ?? url.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  return (
    <div className={`overflow-hidden rounded-card border border-line-strong bg-surface ${compact ? "flex items-stretch" : ""}`}>
      {!compact && (
        <div className="flex items-center gap-2 border-b border-line bg-subtle px-3 py-2">
          <span className="flex gap-1.5" aria-hidden="true"><i className="size-2.5 rounded-full bg-line-strong" /><i className="size-2.5 rounded-full bg-line-strong" /><i className="size-2.5 rounded-full bg-line-strong" /></span>
          <span className="min-w-0 flex-1 truncate rounded-full bg-surface px-3 py-1 text-[13px] text-muted">{host}</span>
        </div>
      )}
      <div className={compact ? "relative w-28 shrink-0 bg-subtle" : "relative aspect-[1200/630] bg-subtle"}>
        {site?.image && !broken ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote image from the customer's own site
          <img src={site.image} alt={alt} referrerPolicy="no-referrer" onError={() => setBroken(true)} className="absolute inset-0 size-full object-cover" />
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
  const [biz, setBiz] = useState({ name: "", website: "", industry: "realEstate", contentLanguage: locale, targetMarket: "", description: "" });
  const [profile, setProfile] = useState<BusinessProfile | null>(null);
  const [brand, setBrand] = useState<BrandKit>({ primary: "#5b2ee5", accent: "#f59e6b", font: "sans", captionStyle: "bold" });
  const [items, setItems] = useState<ContentItem[]>([]);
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
    if (!biz.name.trim()) e.name = t("onboarding.errBusinessName");
    if (!biz.targetMarket) e.market = t("onboarding.errMarket");
    setErrors(e);
    if (Object.keys(e).length) return;
    const website = biz.website.trim();
    setSite(null); setSiteFailed(false); setSummary(""); setProfile(null);
    setStage(website ? "fetch" : "organize");
    next();
    // 1) Read the website (real request; the preview card shows what came back).
    let siteOk = false;
    if (website) {
      try {
        const r = await fetch("/api/site/preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: website }) });
        if (r.ok) {
          const data = (await r.json()) as SiteInfo;
          setSite(data);
          siteOk = true;
          if (data.themeColor) setBrand((bk) => ({ ...bk, primary: data.themeColor as string }));
        } else setSiteFailed(true);
      } catch { setSiteFailed(true); }
      setStage("organize");
    }
    // 2) Let the AI organize it into a profile and first scripts; fall back to the industry template.
    try {
      const r = await fetch("/api/ai/business-profile", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ website: siteOk ? website : "", businessName: biz.name, industry: biz.industry, contentLanguage: biz.contentLanguage, targetMarket: biz.targetMarket, description: biz.description }),
      });
      const data = (await r.json().catch(() => ({}))) as Partial<BusinessProfile> & { summary?: string; basedOn?: "website" | "description"; ledger?: never; scripts?: { title: string; format: "hook" | "qa"; question: string; script: string }[] };
      applyServerLedger(data.ledger);
      if (!r.ok || !data.icp || !data.scripts?.length) throw new Error("fallback");
      setProfile({ icp: data.icp, services: data.services ?? "", usp: data.usp ?? "", problems: data.problems ?? [], tone: data.tone ?? "", pillars: data.pillars ?? [] });
      setSummary(data.summary ?? "");
      setBasedOn(data.basedOn ?? "description");
      const now = new Date().toISOString();
      setItems(data.scripts.map((sc) => ({ id: uid(), title: sc.title, format: sc.format, question: sc.format === "qa" && sc.question ? sc.question : undefined, script: sc.script, language: biz.contentLanguage, status: "readyToRecord", source: "ai", createdAt: now, takes: [] })));
    } catch {
      const set = await loadSamples(biz.contentLanguage, biz.industry);
      setProfile(set.profile);
      setItems(samplesToItems(set, biz.contentLanguage));
      setBasedOn("template");
    }
    setStage("confirm");
  };

  const finish = (recordId?: string) => {
    leaving.current = true;
    update((w) => ({ ...w, onboarded: true, business: { ...biz, name: biz.name.trim() }, profile, brandKit: brand, items: [...items, ...w.items] }));
    track("Business Profile Completed", { industry: biz.industry, content_language: biz.contentLanguage, target_market: biz.targetMarket });
    track("Brand Kit Created");
    track("First Script Generated", { source: "sample" });
    void flushWorkspace();
    router.push(recordId ? `/app/record?ids=${recordId}` : "/app");
  };

  const profileField = (key: "icp" | "services" | "usp" | "tone", label: string) => profile && (
    <Field label={label} htmlFor={`p-${key}`}>
      <textarea id={`p-${key}`} rows={2} value={profile[key]} onChange={(e) => setProfile({ ...profile, [key]: e.target.value })} className={`${inputClass} py-3`} />
    </Field>
  );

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
        <div className="animate-rise">
          <h1 className="text-3xl font-semibold sm:text-4xl">{t("onboarding.s1Title")}</h1>
          <p className="mt-2 text-lg text-muted">{t("onboarding.s1Sub")}</p>
          <div className="mt-8 space-y-5">
            <Field label={t("onboarding.businessName")} htmlFor="biz-name" error={errors.name}>
              <input id="biz-name" autoComplete="organization" value={biz.name} onChange={(e) => setBiz({ ...biz, name: e.target.value })} className={inputClass} />
            </Field>
            <Field label={t("onboarding.website")} htmlFor="biz-web" hint={t("onboarding.websiteHint")}>
              <input id="biz-web" type="url" inputMode="url" autoComplete="url" placeholder="https://" value={biz.website} onChange={(e) => setBiz({ ...biz, website: e.target.value })} className={inputClass} />
            </Field>
            <Field label={t("onboarding.industry")} htmlFor="biz-ind">
              <select id="biz-ind" value={biz.industry} onChange={(e) => setBiz({ ...biz, industry: e.target.value })} className={inputClass}>
                {industries.map((i) => <option key={i.key} value={i.key}>{t(`industries.${i.key}.name`)}</option>)}
                <option value="other">{t("onboarding.industryOther")}</option>
              </select>
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={t("onboarding.contentLanguage")} htmlFor="biz-lang" hint={t("onboarding.contentLanguageHint")}>
                <select id="biz-lang" value={biz.contentLanguage} onChange={(e) => setBiz({ ...biz, contentLanguage: e.target.value as Locale })} className={inputClass}>
                  {locales.map((l) => <option key={l} value={l}>{localeNames[l]}</option>)}
                </select>
              </Field>
              <Field label={t("onboarding.targetMarket")} htmlFor="biz-market" hint={t("onboarding.targetMarketHint")} error={errors.market}>
                <select id="biz-market" value={biz.targetMarket} onChange={(e) => setBiz({ ...biz, targetMarket: e.target.value })} className={inputClass}>
                  <option value="" disabled>—</option>
                  {targetMarkets.map((m) => <option key={m} value={m}>{t(`markets.${m}`)}</option>)}
                </select>
              </Field>
            </div>
            <Field label={t("onboarding.description")} htmlFor="biz-desc" hint={t("onboarding.descriptionHint")}>
              <textarea id="biz-desc" rows={3} value={biz.description} onChange={(e) => setBiz({ ...biz, description: e.target.value })} className={`${inputClass} py-3`} />
            </Field>
          </div>
          <Button size="lg" className="mt-8 w-full" onClick={submitBusiness}>{t("common.continue")}</Button>
        </div>
      )}

      {step === 2 && stage !== "confirm" && (
        <div className="animate-rise" aria-live="polite">
          <h1 className="text-3xl font-semibold sm:text-4xl">{t("onboarding.analyzing")}</h1>
          <p className="mt-2 text-lg text-muted">{t("onboarding.analyzingWait")}</p>
          {biz.website.trim() && <div className="mt-6"><SiteCard site={site} url={biz.website} loading={stage === "fetch"} alt={t("onboarding.previewAlt", { host: site?.host ?? biz.website })} /></div>}
          <ul className="mt-6 space-y-3">
            {biz.website.trim() ? (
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
          <div className="mt-6 space-y-5">
            {profileField("icp", t("onboarding.icp"))}
            {profileField("services", t("onboarding.services"))}
            {profileField("usp", t("onboarding.usp"))}
            <Field label={t("onboarding.problems")} htmlFor="p-problems">
              <textarea id="p-problems" rows={4} value={profile.problems.join("\n")} onChange={(e) => setProfile({ ...profile, problems: e.target.value.split("\n") })} className={`${inputClass} py-3`} />
            </Field>
            {profileField("tone", t("onboarding.tone"))}
            <div>
              <p className="mb-2 text-[15px] font-medium">{t("onboarding.pillars")}</p>
              <ul className="flex flex-wrap gap-2">{profile.pillars.map((p) => <li key={p}><Badge tone="brand">{p}</Badge></li>)}</ul>
            </div>
          </div>
          <Button size="lg" className="mt-8 w-full" onClick={next}><Check size={20} aria-hidden="true" />{t("onboarding.confirmProfile")}</Button>
        </div>
      )}

      {step === 3 && (
        <div className="animate-rise">
          <h1 className="text-3xl font-semibold sm:text-4xl">{t("onboarding.s3Title")}</h1>
          <p className="mt-2 text-lg text-muted">{t("onboarding.s3Sub")}</p>
          <div className="mt-6 rounded-card border border-dashed border-line-strong bg-subtle p-5">
            <p className="font-semibold">{t("onboarding.s3Unavailable")}</p>
            <p className="mt-1.5 text-[15px] text-muted">{t("onboarding.s3UnavailableBody")}</p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {["YouTube", "Instagram", "TikTok", "Facebook", "LinkedIn"].map((p) => <li key={p}><Badge>{p}</Badge></li>)}
            </ul>
          </div>
          <Button size="lg" className="mt-8 w-full" onClick={next}>{t("common.skip")}</Button>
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
