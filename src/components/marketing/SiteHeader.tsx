import { getTranslations } from "next-intl/server";
import { Check, ChevronDown } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Logo } from "@/components/brand/Logo";
import { ButtonLink } from "@/components/ui/Button";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { industries } from "@/lib/config/site";

const SOON = ["marketing", "video", "sales", "finance", "support", "ops"] as const;
const item = "rounded-control px-3 py-2 text-[15px] font-medium text-muted hover:text-ink";
// A menu that opens on hover and on keyboard focus, with no script: the panel is inside the element that holds the focus.
const panel = "invisible absolute left-0 top-full z-50 w-72 translate-y-1 rounded-card border border-line bg-surface p-2 opacity-0 shadow-card transition group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100";

/**
 * The menu reads left to right as: which team, then everything about that team.
 * The team switcher comes first with Social Media selected (the only team that exists today).
 */
export async function SiteHeader() {
  const t = await getTranslations();
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-bg/85 backdrop-blur-md">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2">
        {t("common.skipToContent")}
      </a>
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-1 px-4 sm:gap-2 sm:px-6">
        <Link href="/" className="mr-auto flex min-h-11 items-center" aria-label="One-Person AI">
          <Logo size={24} />
        </Link>
        <nav aria-label={t("nav.menu")} className="hidden items-center gap-1 md:flex">
          <div className="group relative">
            <Link href="/social-media-team" aria-haspopup="true" className="flex min-h-10 items-center gap-1.5 rounded-control border border-line-strong bg-surface px-3 text-[15px] font-semibold text-ink hover:border-brand">
              {t("app.teams.smt")}<ChevronDown size={16} className="text-muted" aria-hidden="true" />
            </Link>
            <ul className={panel}>
              <li><Link href="/social-media-team" className="flex min-h-10 items-center justify-between gap-2 rounded-lg bg-brand-soft px-2.5 text-[15px] font-semibold text-brand-ink">{t("app.teams.smt")}<Check size={16} aria-hidden="true" /></Link></li>
              {SOON.map((k) => (
                <li key={k} className="flex min-h-10 items-center justify-between gap-2 px-2.5 text-[15px] text-muted">
                  <span className="min-w-0 py-1.5 leading-tight">{t(`app.teams.${k}`)}</span><span className="shrink-0 rounded-full border border-line px-1.5 py-0.5 text-[10px] uppercase tracking-wide">{t("common.comingSoon")}</span>
                </li>
              ))}
            </ul>
          </div>
          <Link href="/social-media-team#how" className={item}>{t("nav.how")}</Link>
          <div className="group relative">
            <Link href="/social-media-team#who" aria-haspopup="true" className={`${item} flex items-center gap-1`}>{t("nav.who")}<ChevronDown size={15} aria-hidden="true" /></Link>
            <ul className={panel}>
              {industries.map((i) => (
                <li key={i.slug}><Link href={`/social-media-team/${i.slug}`} className="flex min-h-10 items-center rounded-lg px-2.5 text-[15px] font-medium text-ink hover:bg-subtle">{t(`industries.${i.key}.name`)}</Link></li>
              ))}
            </ul>
          </div>
          <Link href="/pricing" className={item}>{t("nav.pricing")}</Link>
          <Link href="/social-media-team#faq" className={item}>{t("nav.faq")}</Link>
        </nav>
        <LanguageSwitcher compact />
        <Link href="/login" className="hidden rounded-control px-3 py-2 text-[15px] font-medium text-muted hover:text-ink sm:block">
          {t("nav.login")}
        </Link>
        <ButtonLink href="/signup" className="!min-h-10 min-w-0 max-w-[10.75rem] !px-2.5 text-[13px] leading-tight sm:max-w-none sm:whitespace-nowrap sm:!px-3.5 sm:text-sm">{t("common.startTrial")}</ButtonLink>
      </div>
    </header>
  );
}
