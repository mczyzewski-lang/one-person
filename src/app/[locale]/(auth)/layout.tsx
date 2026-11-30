import { setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Logo } from "@/components/brand/Logo";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

export default async function AuthLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <>
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex min-h-11 items-center" aria-label="One-Person AI"><Logo size={28} /></Link>
        <LanguageSwitcher />
      </header>
      <main id="main" className="flex-1 px-4 pb-16 pt-6 sm:px-6 sm:pt-12">{children}</main>
    </>
  );
}
