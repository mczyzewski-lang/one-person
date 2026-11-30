import { Check } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { pageMetadata } from "@/lib/seo";
import { formatCreditsValue, trialOffer } from "@/lib/config/offer";
import { ButtonLink } from "@/components/ui/Button";
import { Badge } from "@/components/ui/primitives";

export async function generateMetadata({ params }: PageProps<"/[locale]/pricing">) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return pageMetadata(locale, "/pricing", t("pricingTitle"), t("pricingDescription", { credits: formatCreditsValue(locale), days: trialOffer.durationDays }));
}

/** Plan prices are admin-configured and intentionally not hardcoded. */
export default async function PricingPage({ params }: PageProps<"/[locale]/pricing">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const v = { credits: formatCreditsValue(locale), days: trialOffer.durationDays };
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-20 pt-10 sm:px-6 sm:pt-16">
      <h1 className="text-[40px] font-semibold leading-[1.03] sm:text-6xl">{t("pricing.h1")}</h1>
      <p className="mt-4 max-w-2xl text-lg text-muted sm:text-xl">{t("pricing.sub", v)}</p>
      <div className="mt-10 grid gap-5 lg:grid-cols-2">
        <div className="rounded-card border border-brand bg-surface p-6 shadow-card sm:p-8">
          <Badge tone="brand">{t("pricing.trialCardTitle")}</Badge>
          <p className="mt-4 text-4xl font-semibold">{t("pricing.trialCardPrice", v)}</p>
          <p className="mt-1 text-muted">{t("pricing.trialCardPeriod", v)}</p>
          <ul className="mt-6 space-y-2.5">
            {[1, 2, 3, 4].map((i) => (
              <li key={i} className="flex gap-3"><Check size={20} className="mt-0.5 shrink-0 text-ok" aria-hidden="true" />{t(`smt.trialPoint${i}`, v)}</li>
            ))}
          </ul>
          <ButtonLink href="/signup" size="lg" className="mt-8 w-full">{t("common.startMyTrial")}</ButtonLink>
        </div>
        <div className="rounded-card border border-dashed border-line-strong bg-subtle p-6 sm:p-8">
          <Badge>{t("pricing.plansTitle")}</Badge>
          <p className="mt-4 text-2xl font-semibold">{t("pricing.plansPending")}</p>
          <p className="mt-3 leading-relaxed text-muted">{t("pricing.plansPendingBody")}</p>
        </div>
      </div>
      <h2 className="mt-14 text-2xl font-semibold sm:text-3xl">{t("pricing.howCreditsTitle")}</h2>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2">
        {[1, 2, 3, 4].map((i) => (
          <li key={i} className="rounded-card border border-line bg-surface p-5 text-[17px] leading-snug">{t(`pricing.howCredits${i}`)}</li>
        ))}
      </ul>
    </div>
  );
}
