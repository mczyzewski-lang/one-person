import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { MessageCircleQuestion, Quote, Sparkles } from "lucide-react";
import { routing } from "@/i18n/routing";
import { industries } from "@/lib/config/site";
import { pageMetadata } from "@/lib/seo";
import { getResolvedBlueprint } from "@/lib/blueprint/server";
import { BlueprintSection, FinalCta, FlowSection, Hero, PrompterSection, RolesSection, StagesSection, TrialSection, WhoFor } from "@/components/marketing/sections";
import { Section, SectionHeading } from "@/components/ui/primitives";
import { StickyCta } from "@/components/marketing/StickyCta";
import { TrackView } from "@/components/marketing/TrackView";
import { formatCreditsValue, trialOffer } from "@/lib/config/offer";

export const dynamicParams = false;

export function generateStaticParams() {
  return routing.locales.flatMap((locale) => industries.map((i) => ({ locale, industry: i.slug })));
}

export async function generateMetadata({ params }: PageProps<"/[locale]/social-media-team/[industry]">) {
  const { locale, industry } = await params;
  const def = industries.find((i) => i.slug === industry);
  if (!def) return {};
  const t = await getTranslations({ locale, namespace: `industries.${def.key}` });
  const ts = await getTranslations({ locale, namespace: "smt" });
  return pageMetadata(locale, `/social-media-team/${industry}`, `${ts("h1")} ${t("for")} — One-Person AI`, t("sub"));
}

/**
 * Industry landing. Each industry has its own problems, objections, outcomes
 * and examples (messages: industries.<key>); the blueprint is rendered through
 * a variant that swaps in industry examples.
 */
export default async function IndustryPage({ params }: PageProps<"/[locale]/social-media-team/[industry]">) {
  const { locale, industry } = await params;
  const def = industries.find((i) => i.slug === industry);
  if (!def) notFound();
  setRequestLocale(locale);
  const t = await getTranslations();
  const ti = await getTranslations(`industries.${def.key}`);
  const problems = ti.raw("problems") as string[];
  const outcomes = ti.raw("outcomes") as string[];
  const objections = ti.raw("objections") as { q: string; a: string }[];
  const ideas = ti.raw("ideas") as string[];
  const hooks = ti.raw("hooks") as string[];
  const questions = ti.raw("questions") as string[];
  const blueprint = await getResolvedBlueprint(locale, "social-media-team", {
    id: def.key,
    examples: { strategy: ideas[0], script: hooks[0], community: questions[0] },
  });
  return (
    <>
      <TrackView event="Landing Page Viewed" props={{ page: "industry", industry: def.key }} />
      <Hero eyebrow={ti("h1")} h1={<><span className="block">{ti("you")}</span><span className="block text-brand-ink">{t("smt.youTeam")}</span></>} sub={ti("sub")} blueprint={blueprint} photo={`/media/hero/${def.slug}.jpg`} />
      <FlowSection blueprint={blueprint} />
      <RolesSection />

      <Section className="bg-subtle">
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <h2 className="mb-6 text-3xl font-semibold sm:text-4xl">{t("industries.problemsH2")}</h2>
            <ul className="space-y-3">
              {problems.map((p) => (
                <li key={p} className="rounded-card border border-line bg-surface p-5 text-[17px] leading-snug">{p}</li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="mb-6 text-3xl font-semibold sm:text-4xl">{t("industries.outcomesH2")}</h2>
            <ul className="space-y-3">
              {outcomes.map((o) => (
                <li key={o} className="rounded-card bg-brand-soft p-5 text-[17px] font-medium leading-snug">{o}</li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      <Section>
        <SectionHeading title={t("industries.ideasH2")} sub={t("industries.ideasNote")} />
        <div className="grid gap-4 lg:grid-cols-3">
          {[
            { icon: Sparkles, label: t("industries.ideasLabel"), items: ideas },
            { icon: Quote, label: t("industries.hooksLabel"), items: hooks },
            { icon: MessageCircleQuestion, label: t("industries.questionsLabel"), items: questions },
          ].map(({ icon: Icon, label, items }) => (
            <div key={label} className="rounded-card border border-line bg-surface p-6">
              <h3 className="mb-4 flex items-center gap-2 text-[15px] font-semibold text-muted"><Icon size={18} className="shrink-0 text-brand-ink" aria-hidden="true" />{label}</h3>
              <ul className="space-y-3">
                {items.map((x) => (
                  <li key={x} className="border-l-2 border-brand pl-3 text-[17px] leading-snug">{x}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>

      <StagesSection />
      <PrompterSection person={def.slug} script={ti.has("prompterRest") ? `${(ti.raw("hooks") as string[])[0]} ${ti("prompterRest")}` : undefined} />
      <BlueprintSection blueprint={blueprint} title={t("industries.blueprintH2")} />

      <Section className="bg-subtle">
        <SectionHeading title={t("industries.objectionsH2")} />
        <dl className="grid gap-4 lg:grid-cols-3">
          {objections.map((o) => (
            <div key={o.q} className="rounded-card border border-line bg-surface p-6">
              <dt className="text-lg font-semibold leading-snug">“{o.q}”</dt>
              <dd className="mt-3 text-[15px] leading-relaxed text-muted">{o.a}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <TrialSection />
      <WhoFor exclude={def.slug} />
      <div className="pt-16"><FinalCta /></div>
      <StickyCta label={t("smt.stickyCta")} note={t("common.trialMicrocopy", { credits: formatCreditsValue(locale), days: trialOffer.durationDays })} />
    </>
  );
}
