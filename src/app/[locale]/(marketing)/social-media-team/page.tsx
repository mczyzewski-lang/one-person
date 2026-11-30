import { getTranslations, setRequestLocale } from "next-intl/server";
import { pageMetadata } from "@/lib/seo";
import { getResolvedBlueprint } from "@/lib/blueprint/server";
import { formatCreditsValue, trialOffer } from "@/lib/config/offer";
import { BlueprintSection, Faq, FinalCta, FlowSection, Hero, HowItWorks, PrompterSection, RolesSection, StagesSection, TrialSection, WhoFor } from "@/components/marketing/sections";
import { StickyCta } from "@/components/marketing/StickyCta";
import { TrackView } from "@/components/marketing/TrackView";

export async function generateMetadata({ params }: PageProps<"/[locale]/social-media-team">) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return pageMetadata(locale, "/social-media-team", t("smtTitle"), t("smtDescription"));
}

export default async function SocialMediaTeamPage({ params }: PageProps<"/[locale]/social-media-team">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const blueprint = await getResolvedBlueprint(locale);
  return (
    <>
      <TrackView event="Product Selected" props={{ product: "smt" }} />
      <Hero eyebrow={t("smt.eyebrow")} h1={<><span className="block">{t("smt.h1a")}</span><span className="block text-brand-ink">{t("smt.h1b")}</span></>} sub={t("smt.sub")} blueprint={blueprint} />
      <FlowSection blueprint={blueprint} />
      <RolesSection />
      <StagesSection />
      <PrompterSection />
      <BlueprintSection blueprint={blueprint} title={t("smt.blueprintH2")} sub={t("smt.blueprintSub")} />
      <HowItWorks />
      <WhoFor />
      <TrialSection />
      <Faq />
      <FinalCta />
      <StickyCta label={t("smt.stickyCta")} note={t("common.trialMicrocopy", { credits: formatCreditsValue(locale), days: trialOffer.durationDays })} />
    </>
  );
}
