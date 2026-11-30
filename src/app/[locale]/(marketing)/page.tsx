import { ArrowRight, Clapperboard, Headset, Landmark, Megaphone, TrendingUp, Workflow } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";
import { industries } from "@/lib/config/site";
import { getResolvedBlueprint } from "@/lib/blueprint/server";
import { BlueprintMini } from "@/components/blueprint/BlueprintMini";
import { Badge } from "@/components/ui/primitives";
import { buttonClass } from "@/components/ui/Button";
import { Waitlist } from "@/components/marketing/Waitlist";
import { TrackView } from "@/components/marketing/TrackView";

export async function generateMetadata({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return pageMetadata(locale, "/", t("homeTitle"), t("homeDescription"));
}

/** Brand homepage: a branded "link in bio". One job — get the visitor to the product they saw. */
export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const blueprint = await getResolvedBlueprint(locale);
  const soon = [
    { key: "marketing", icon: Megaphone, name: t("home.marketingName"), desc: t("home.marketingDesc") },
    { key: "video", icon: Clapperboard, name: t("home.videoName"), desc: t("home.videoDesc") },
    { key: "sales", icon: TrendingUp, name: t("home.salesName"), desc: t("home.salesDesc") },
    { key: "finance", icon: Landmark, name: t("home.financeName"), desc: t("home.financeDesc") },
    { key: "support", icon: Headset, name: t("home.supportName"), desc: t("home.supportDesc") },
    { key: "ops", icon: Workflow, name: t("home.opsName"), desc: t("home.opsDesc") },
  ];
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-20 pt-8 sm:px-6 sm:pt-16">
      <TrackView event="Landing Page Viewed" props={{ page: "home" }} />
      <h1 className="text-[40px] font-semibold leading-[1.02] sm:text-7xl">{t("home.h1")}</h1>
      <p className="mt-4 text-lg text-muted sm:mt-6 sm:text-2xl">{t("home.sub")}</p>

      <h2 className="mb-3 mt-8 text-[13px] font-semibold uppercase tracking-[0.14em] text-muted sm:mt-14">{t("home.choose")}</h2>

      <Link href="/social-media-team" className="group block rounded-card border border-line-strong bg-surface p-4 shadow-card transition-colors hover:border-brand sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-xl font-semibold leading-tight sm:text-2xl">{t("home.smtName")}</h3>
            <p className="mt-1 text-[15px] text-muted sm:text-base">{t("home.smtDesc")}</p>
          </div>
          <Badge tone="ok">{t("common.available")}</Badge>
        </div>
        <div className="mt-4"><BlueprintMini blueprint={blueprint} label={t("home.previewLabel")} /></div>
        <span className={buttonClass("primary", "lg", "mt-4 w-full")}>
          {t("common.exploreBlueprint")}<ArrowRight size={20} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
        </span>
      </Link>

      <div className="mt-4">
        <p className="mb-2 text-[13px] font-semibold uppercase tracking-[0.14em] text-muted">{t("home.builtFor")}</p>
        <ul className="flex flex-wrap gap-2">
          {industries.map((i) => (
            <li key={i.slug}>
              <Link href={`/social-media-team/${i.slug}`} className="inline-flex min-h-10 items-center rounded-full border border-line bg-surface px-3.5 text-[15px] font-medium hover:border-brand hover:text-brand-ink">{t(`industries.${i.key}.name`)}</Link>
            </li>
          ))}
        </ul>
      </div>

      <h2 className="mb-3 mt-8 text-[13px] font-semibold uppercase tracking-[0.14em] text-muted">{t("common.comingSoon")}</h2>
      <ul className="space-y-3">
        {soon.map(({ key, icon: Icon, name, desc }) => (
          <li key={key} className="rounded-card border border-line bg-surface p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl bg-subtle text-muted"><Icon size={20} aria-hidden="true" /></span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <h3 className="text-lg font-semibold leading-tight">{name}</h3>
                  <Badge>{t("common.comingSoon")}</Badge>
                </div>
                <p className="mt-1 text-[15px] text-muted">{desc}</p>
                <Waitlist product={key} productName={name} />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
