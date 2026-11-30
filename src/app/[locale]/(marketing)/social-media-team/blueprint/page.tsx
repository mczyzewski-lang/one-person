import { getTranslations, setRequestLocale } from "next-intl/server";
import { pageMetadata } from "@/lib/seo";
import { getResolvedBlueprint } from "@/lib/blueprint/server";
import { formatCreditsValue, trialOffer } from "@/lib/config/offer";
import { BlueprintExplorer } from "@/components/blueprint/BlueprintExplorer";
import { ButtonLink } from "@/components/ui/Button";
import { VideoSection } from "@/components/marketing/sections";

export async function generateMetadata({ params }: PageProps<"/[locale]/social-media-team/blueprint">) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return pageMetadata(locale, "/social-media-team/blueprint", t("blueprintTitle"), t("blueprintDescription"));
}

/** Public, ungated blueprint. Registration is only needed to personalize it. */
export default async function BlueprintPage({ params }: PageProps<"/[locale]/social-media-team/blueprint">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const blueprint = await getResolvedBlueprint(locale);
  const v = { credits: formatCreditsValue(locale), days: trialOffer.durationDays };
  return (
    <>
      <section className="px-4 pb-14 pt-8 sm:px-6 sm:pt-14">
        <div className="mx-auto w-full max-w-6xl">
          <p className="mb-3 text-[13px] font-semibold uppercase tracking-[0.14em] text-brand-ink">{t("blueprint.loopLabel")}</p>
          <h1 className="max-w-4xl text-[38px] font-semibold uppercase leading-[1.02] sm:text-7xl">{t("blueprint.pageH1")}</h1>
          <p className="mb-8 mt-4 max-w-2xl text-lg text-muted sm:mb-12 sm:text-xl">{t("blueprint.pageSub")}</p>
          <BlueprintExplorer blueprint={blueprint} page />
          <div className="mt-12 grid items-center gap-6 rounded-card border border-line-strong bg-surface p-6 shadow-card sm:p-10 md:grid-cols-[1fr_auto]">
            <div>
              <h2 className="text-2xl font-semibold sm:text-3xl">{t("blueprint.pageCtaTitle")}</h2>
              <p className="mt-2 max-w-xl text-muted">{t("blueprint.pageCtaBody")}</p>
            </div>
            <div>
              <ButtonLink href="/signup" size="lg" className="w-full">{t("blueprint.pageCta")}</ButtonLink>
              <p className="mt-2 text-center text-sm text-muted">{t("common.trialMicrocopy", v)}</p>
            </div>
          </div>
        </div>
      </section>
      <VideoSection />
    </>
  );
}
