import { ArrowRight, BarChart3, Brain, CalendarDays, Check, ChevronDown, Inbox, KanbanSquare, Lightbulb, Mic, PenLine, Scissors, Search, Send, Video, TrendingUp } from "lucide-react";
import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { industries } from "@/lib/config/site";
import { formatCreditsValue, trialOffer } from "@/lib/config/offer";
import { explainerVideos } from "@/lib/config/explainer";
import type { ResolvedBlueprint } from "@/lib/blueprint/types";
import { BlueprintExplorer } from "@/components/blueprint/BlueprintExplorer";
import { BlueprintMini } from "@/components/blueprint/BlueprintMini";
import { ButtonLink } from "@/components/ui/Button";
import { Badge, Section, SectionHeading } from "@/components/ui/primitives";
import { HeroStart } from "./HeroStart";
import { FlowScroller } from "./FlowScroller";
import { RolesStrike } from "./RolesStrike";
import { PrompterDemo } from "./PrompterDemo";
import { VideoExplainer } from "./VideoExplainer";

async function offerValues() {
  const locale = await getLocale();
  return { credits: formatCreditsValue(locale), days: trialOffer.durationDays };
}

/** `photo`: a generated picture of the profession recording on a phone; the team map overlaps its lower edge. */
export async function Hero({ eyebrow, h1, sub, blueprint, photo = "/media/hero/generic.jpg" }: { eyebrow: string; h1: ReactNode; sub: string; blueprint: ResolvedBlueprint; photo?: string }) {
  const t = await getTranslations();
  const locale = await getLocale();
  const v = await offerValues();
  return (
    <section id="hero" className="px-4 pb-10 pt-7 sm:px-6 sm:pb-20 sm:pt-16">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-10 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <p className="mb-3 text-[13px] font-semibold uppercase tracking-[0.14em] text-brand-ink">{eyebrow}</p>
          <h1 className="text-[36px] font-semibold leading-[1.03] sm:text-6xl lg:text-[58px]">{h1}</h1>
          <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted sm:text-xl">{sub}</p>
          {/* Phones have no side column: the photo of the profession sits right under the promise, so the page reads as "this is for me". */}
          {/* eslint-disable-next-line @next/next/no-img-element -- decorative, fixed-size, already compressed */}
          <img src={photo} alt="" width={960} height={720} className="mt-5 aspect-[16/9] w-full rounded-card object-cover object-[50%_25%] shadow-card lg:hidden" />
          <div className="mt-6">
            <HeroStart label={t("smt.heroInputLabel")} placeholder={t("onboarding.websitePlaceholder")} cta={t("smt.heroInputCta")} noSite={t("smt.heroNoSite")} previewNote={t("smt.heroPreviewNote")} />
          </div>
          <ul className="mt-3 space-y-1.5 text-[15px]">
            {[t("smt.heroBullet1"), t("smt.heroBullet2"), t("smt.heroBullet3", v)].map((b) => (
              <li key={b} className="flex items-center gap-2"><Check size={17} className="shrink-0 text-ok" aria-hidden="true" />{b}</li>
            ))}
          </ul>
        </div>
        <Link href="/social-media-team/blueprint" aria-label={t("common.exploreBlueprint")} className="hidden lg:block">
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element -- decorative, fixed-size, already compressed */}
            <img src={photo} alt="" width={960} height={720} className="aspect-[4/3] w-full rounded-[1.6rem] object-cover shadow-card" />
            {/* A sample results view, like an ads dashboard: lines that dip and recover, drawn a little further with every lap. Sample data, labelled as such. */}
            <div className="absolute left-4 top-4 w-[260px] rounded-2xl border border-white/60 bg-white/92 p-3 shadow-card backdrop-blur" aria-hidden="true">
              <p className="flex items-center justify-between gap-2 text-[12px] font-semibold text-[#12122b]"><span className="flex items-center gap-1.5"><TrendingUp size={14} className="text-ok" />{t("smt.heroResults")}</span><span className="rounded-full border border-[#dcdcea] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-[#6b6b80]">{t("smt.heroSample")}</span></p>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {([["heroChart", 12400, "#5b2ee5"], ["heroComments", 86, "#e8930c"], ["heroLeads", 7, "#1f9d55"]] as const).map(([k, n, c]) => (
                  <p key={k} className="rounded-lg border-t-[3px] bg-[#f6f5fb] px-1.5 py-1" style={{ borderColor: c }}>
                    <span className="block text-[9.5px] leading-tight text-[#6b6b80]">{t(`smt.${k}`)}</span>
                    <span className="block text-[15px] font-bold leading-tight text-[#12122b]">{new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(n)}</span>
                  </p>
                ))}
              </div>
              <svg viewBox="0 0 200 64" className="mt-2 w-full" fill="none" strokeLinecap="round" strokeLinejoin="round">
                {[16, 32, 48].map((y) => <path key={y} d={`M0 ${y} H200`} stroke="#e6e4f0" strokeWidth="1" />)}
                <path className="result-line" pathLength={100} d="M2 54 L24 46 L46 49 L68 36 L90 41 L112 27 L134 31 L156 17 L178 21 L198 8" stroke="#5b2ee5" strokeWidth="2.6" />
                <path className="result-line" pathLength={100} d="M2 58 L24 55 L46 50 L68 53 L90 44 L112 46 L134 37 L156 40 L178 30 L198 26" stroke="#e8930c" strokeWidth="2.2" />
                <path className="result-line" pathLength={100} d="M2 60 L24 60 L46 57 L68 58 L90 53 L112 50 L134 52 L156 45 L178 43 L198 38" stroke="#1f9d55" strokeWidth="2.2" />
              </svg>
              <p className="mt-1 text-[10.5px] text-[#6b6b80]">{t("smt.stage4Effect")}</p>
            </div>
          </div>
          <div className="relative -mt-24 px-4 [&>div]:shadow-[0_24px_50px_-18px_rgba(18,18,43,0.45)]"><BlueprintMini blueprint={blueprint} label={t("home.previewLabel")} /></div>
        </Link>
      </div>
    </section>
  );
}

/** Pattern interrupt: the eight jobs of a social media team, all crossed out, around one person. */
export async function RolesSection() {
  const t = await getTranslations("smt");
  const roles = t.raw("roles") as string[];
  return (
    <Section className="bg-subtle !py-12 sm:!py-20">
      <div className="mx-auto max-w-3xl text-center">
        <h2 className="text-[32px] font-semibold leading-[1.08] sm:text-5xl">{t("rolesH2")}</h2>
        <p className="mx-auto mt-3 max-w-xl text-lg text-muted">{t("rolesSub")}</p>
        <RolesStrike roles={roles} you={t("rolesYou")} counter={t("rolesCounter")} />
      </div>
    </Section>
  );
}

/** High on the page: the whole system as a scroll-driven walk through the eight departments. */
export async function FlowSection({ blueprint }: { blueprint: ResolvedBlueprint }) {
  const t = await getTranslations();
  return (
    <FlowScroller
      title={t("smt.flowH2")} sub={t("smt.flowSub")} outputLabel={blueprint.labels.output}
      steps={blueprint.nodes.map((n) => ({ id: n.id, icon: n.icon, name: n.name, summary: n.summary, output: n.output }))}
      brain={{ title: t("smt.stage4"), effect: t("smt.stage4Effect"), body: t("smt.stage4Body") }}
      loopBack={blueprint.loopBackLabel} loopNote={t("smt.flowLoop")}
    />
  );
}

const stageIcons = [Search, PenLine, Send, Brain];

/** The system in three modules plus the brain. Each one ends with an outcome, not a feature list. */
export async function StagesSection({ withBlueprintLink = true }: { withBlueprintLink?: boolean }) {
  const t = await getTranslations();
  return (
    <Section id="modules" className="!py-12 sm:!py-20">
      <SectionHeading title={t("smt.stagesH2")} sub={t("smt.stagesApprove")} />
      <ol className="grid gap-3 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => {
          const Icon = stageIcons[i - 1];
          return (
            <li key={i} className={`rounded-card border p-5 ${i === 4 ? "border-transparent bg-brand-soft" : "border-line bg-surface"}`}>
              <div className="flex items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand text-on-brand"><Icon size={21} aria-hidden="true" /></span>
                <div>
                  {i < 4 && <p className="font-mono text-xs text-muted">{String(i).padStart(2, "0")}</p>}
                  <h3 className="text-lg font-semibold leading-tight">{t(`smt.stage${i}`)}</h3>
                </div>
              </div>
              <p className="mt-3 text-[17px] font-semibold leading-snug">{t(`smt.stage${i}Effect`)}</p>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">{t(`smt.stage${i}Body`)}</p>
            </li>
          );
        })}
      </ol>
      <p className="mt-4 max-w-3xl text-sm leading-relaxed text-muted">{t("smt.stagesStatus")}</p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <ButtonLink href="/signup" size="lg">{t("smt.midCta")}</ButtonLink>
        {withBlueprintLink && <ButtonLink href="/social-media-team/blueprint" size="lg" variant="secondary">{t("smt.stagesFull")}</ButtonLink>}
      </div>
    </Section>
  );
}

export async function BlueprintSection({ blueprint, title, sub }: { blueprint: ResolvedBlueprint; title: string; sub?: string }) {
  return (
    <Section id="blueprint" className="hidden bg-bg lg:block">
      <SectionHeading title={title} sub={sub} />
      <BlueprintExplorer blueprint={blueprint} />
    </Section>
  );
}

export async function VideoSection() {
  const t = await getTranslations("smt");
  const locale = (await getLocale()) as Locale;
  return (
    <Section className="bg-subtle">
      <SectionHeading title={t("videoH2")} sub={t("videoSub")} center />
      <VideoExplainer
        video={explainerVideos[locale]} locale={locale} pendingTitle={t("videoPending")} pendingBody={t("videoPendingBody")}
        chaptersLabel={t("videoChapters")} chapters={[1, 2, 3, 4, 5, 6, 7, 8].map((i) => t(`videoChapter${i}`))}
      />
    </Section>
  );
}

export async function HowItWorks() {
  const t = await getTranslations("smt");
  return (
    <Section>
      <SectionHeading title={t("howH2")} />
      <ol className="grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-5">
        {[1, 2, 3, 4, 5].map((i) => (
          <li key={i} className="border-t-2 border-line pt-4">
            <span className="font-mono text-sm font-semibold text-brand-ink">{String(i).padStart(2, "0")}</span>
            <h3 className="mt-2 text-xl font-semibold leading-tight">{t(`how${i}Title`)}</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-muted">{t(`how${i}Body`)}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}

export async function BeforeAfter() {
  const t = await getTranslations("smt");
  const before = t.raw("before") as string[];
  return (
    <Section className="bg-subtle">
      <SectionHeading title={t("beforeAfterH2")} />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-card border border-line bg-surface p-6 sm:p-8">
          <h3 className="text-[15px] font-semibold text-muted">{t("beforeTitle")}</h3>
          <ul className="mt-5 flex flex-wrap gap-2">
            {before.map((b) => (
              <li key={b} className="rounded-full border border-line bg-subtle px-3.5 py-1.5 text-[15px] text-muted">{b}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-card bg-grad-brand p-6 text-white sm:p-8">
          <h3 className="text-[15px] font-semibold text-white/80">{t("afterTitle")}</h3>
          <ol className="mt-5 space-y-4">
            {[1, 2, 3].map((i) => (
              <li key={i}>
                <p className="text-3xl font-semibold leading-none sm:text-4xl">{t(`after${i}`)}</p>
                <p className="mt-1.5 text-[15px] text-white/85">{t(`after${i}Body`)}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 border-t border-white/25 pt-4 text-[15px] text-white/85">{t("afterNote")}</p>
        </div>
      </div>
    </Section>
  );
}

/** `person`: industry slug whose generated person (the one from the hero photo) is shown in the demo. */
/** Professions whose prompter demo already has moving clips; the rest show stills of the same person. */
const PROMPTER_CLIPS = new Set(["real-estate", "freelancers", "lawyers", "therapists", "coaches"]);
export async function PrompterSection({ person, script }: { person?: string; script?: string } = {}) {
  const t = await getTranslations("smt");
  return (
    <Section>
      <div className="grid items-center gap-12 lg:grid-cols-2">
        <div>
          <SectionHeading eyebrow={t("prompterEyebrow")} title={t("prompterH2")} sub={t("prompterSub")} />
          <ul className="-mt-4 space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <li key={i} className="flex gap-3 text-lg"><Check size={22} className="mt-0.5 shrink-0 text-brand-ink" aria-hidden="true" />{t(`prompterPoint${i}`)}</li>
            ))}
          </ul>
        </div>
        <PrompterDemo script={script ?? t("prompterDemoScript")} listening={t("prompterListening")} frontCaption={t("prompterFrontCaption")} sideCaption={t("prompterSideCaption")} person={person} motion={!person || PROMPTER_CLIPS.has(person)} />
      </div>
    </Section>
  );
}

export async function WhoFor({ exclude }: { exclude?: string }) {
  const t = await getTranslations();
  return (
    <Section id="who" className="bg-subtle">
      <SectionHeading title={t("smt.whoH2")} sub={t("smt.whoSub")} />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {industries.filter((i) => i.slug !== exclude).map((i) => (
          <li key={i.slug}>
            <Link href={`/social-media-team/${i.slug}`} className="group flex h-full flex-col rounded-card border border-line bg-surface p-5 transition-colors hover:border-brand">
              <h3 className="text-xl font-semibold leading-tight">{t(`industries.${i.key}.you`)}</h3>
              <p className="mt-1.5 flex-1 text-[17px] font-medium leading-snug text-brand-ink">{t("smt.youTeam")}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-[15px] font-semibold text-brand-ink">
                {t("industries.cardCta")}<ArrowRight size={16} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

const previewMeta = [
  { icon: Lightbulb, live: false }, { icon: KanbanSquare, live: true }, { icon: Video, live: true }, { icon: Mic, live: true },
  { icon: Scissors, live: false }, { icon: CalendarDays, live: false }, { icon: Inbox, live: false }, { icon: BarChart3, live: false },
];

export async function ProductPreviews() {
  const t = await getTranslations("smt");
  return (
    <Section>
      <SectionHeading title={t("previewsH2")} sub={t("previewsSub")} />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {previewMeta.map(({ icon: Icon, live }, idx) => (
          <li key={idx} className="rounded-card border border-line bg-surface p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand-ink"><Icon size={20} aria-hidden="true" /></span>
              <Badge tone={live ? "ok" : "neutral"}>{live ? t("statusLive") : t("statusBuilding")}</Badge>
            </div>
            <h3 className="mt-4 text-lg font-semibold leading-tight">{t(`preview${idx + 1}`)}</h3>
            <p className="mt-1.5 text-[15px] leading-snug text-muted">{t(`preview${idx + 1}Body`)}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** The offer, stacked: what the visitor gets for free, then risk reversal, then one action. */
export async function TrialSection() {
  const t = await getTranslations();
  const v = await offerValues();
  const items = [...(t.raw("smt.offer") as string[]), t("smt.offerCredits", v)];
  return (
    <Section id="trial" className="bg-subtle !py-12 sm:!py-20">
      <div className="mx-auto max-w-2xl rounded-card border border-line-strong bg-surface p-6 shadow-card sm:p-10">
        <h2 className="text-center text-[32px] font-semibold leading-[1.1] sm:text-5xl">{t("smt.offerH2")}</h2>
        <ul className="mt-6 divide-y divide-line">
          {items.map((x) => (
            <li key={x} className="flex gap-3 py-3 text-[17px] leading-snug"><Check size={22} className="mt-0.5 shrink-0 text-ok" aria-hidden="true" />{x}</li>
          ))}
        </ul>
        <div className="mt-6 flex justify-center">
          <HeroStart id="offer" label={t("smt.heroInputLabel")} placeholder={t("onboarding.websitePlaceholder")} cta={t("smt.heroInputCta")} noSite={t("smt.heroNoSite")} previewNote={t("smt.heroPreviewNote")} />
        </div>
        <p className="mt-2 text-center text-[15px] font-medium">{t("smt.offerRisk")}</p>
        <p className="mt-2 text-center text-sm text-muted">{t("smt.trialFinePrint")}</p>
      </div>
    </Section>
  );
}

export async function Faq() {
  const t = await getTranslations();
  const items = Array.from({ length: 14 }, (_, i) => ({ q: t(`faq.q${i + 1}`), a: t(`faq.a${i + 1}`) }));
  const jsonLd = {
    "@context": "https://schema.org", "@type": "FAQPage",
    mainEntity: items.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a } })),
  };
  return (
    <Section id="faq">
      <SectionHeading title={t("smt.faqH2")} />
      <div className="max-w-3xl divide-y divide-line border-y border-line">
        {items.map((i) => (
          <details key={i.q} className="group">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-medium [&::-webkit-details-marker]:hidden">
              {i.q}<ChevronDown size={20} aria-hidden="true" className="shrink-0 text-muted transition-transform group-open:rotate-180" />
            </summary>
            <p className="pb-5 pr-8 text-[17px] leading-relaxed text-muted">{i.a}</p>
          </details>
        ))}
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </Section>
  );
}

export async function FinalCta() {
  const t = await getTranslations();
  const v = await offerValues();
  return (
    <section id="final-cta" className="px-4 pb-20 sm:px-6 sm:pb-28">
      <div className="mx-auto w-full max-w-6xl rounded-card bg-grad-brand px-6 py-14 text-center text-white sm:py-20">
        <h2 className="text-[32px] font-semibold leading-[1.1] sm:text-6xl">
          <span className="block text-white/75">{t("smt.finalH2a")}</span>
          <span className="block">{t("smt.finalH2b")}</span>
        </h2>
        <ButtonLink href="/signup" size="lg" variant="secondary" className="mt-9 !border-transparent !bg-white !text-[#12122b]">{t("common.startTrial")}</ButtonLink>
        <p className="mt-3 text-sm text-white/80">{t("common.trialMicrocopy", v)}</p>
      </div>
    </section>
  );
}
