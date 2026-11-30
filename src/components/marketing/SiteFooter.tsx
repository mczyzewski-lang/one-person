import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Logo } from "@/components/brand/Logo";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { ThemeToggle } from "@/components/ThemeToggle";

export async function SiteFooter() {
  const t = await getTranslations();
  const year = new Date().getFullYear();
  const link = "block py-1.5 text-[15px] text-muted hover:text-ink";
  return (
    <footer className="mt-auto border-t border-line bg-subtle px-4 py-12 sm:px-6">
      <div className="mx-auto grid w-full max-w-6xl gap-10 sm:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <Logo size={26} />
          <p className="mt-3 max-w-xs text-[15px] text-muted">{t("footer.tagline")}</p>
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold">{t("footer.products")}</p>
          <Link href="/social-media-team" className={link}>{t("home.smtName")}</Link>
          <Link href="/social-media-team/blueprint" className={link}>{t("nav.blueprint")}</Link>
          <Link href="/pricing" className={link}>{t("nav.pricing")}</Link>
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold">{t("footer.company")}</p>
          <Link href="/privacy" className={link}>{t("footer.privacy")}</Link>
          <Link href="/terms" className={link}>{t("footer.terms")}</Link>
          <Link href="/login" className={link}>{t("nav.login")}</Link>
        </div>
      </div>
      <div className="mx-auto mt-10 flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-line pt-6">
        <p className="text-sm text-muted">{t("footer.rights", { year })}</p>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <LanguageSwitcher />
        </div>
      </div>
    </footer>
  );
}
