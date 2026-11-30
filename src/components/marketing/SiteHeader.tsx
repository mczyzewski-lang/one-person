import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Logo } from "@/components/brand/Logo";
import { ButtonLink } from "@/components/ui/Button";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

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
          {[
            ["/social-media-team#how", t("nav.how")],
            ["/social-media-team#who", t("nav.who")],
            ["/pricing", t("nav.pricing")],
            ["/social-media-team#faq", t("nav.faq")],
          ].map(([href, label]) => (
            <Link key={href} href={href} className="rounded-control px-3 py-2 text-[15px] font-medium text-muted hover:text-ink">
              {label}
            </Link>
          ))}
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
