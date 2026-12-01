import { setRequestLocale } from "next-intl/server";
import { AppShell } from "@/components/app/AppShell";
import { Splash } from "@/components/brand/Splash";

export const metadata = { robots: { index: false, follow: false }, title: "One-Person AI" };

export default async function ShellLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <>
      <Splash />
      <AppShell>{children}</AppShell>
    </>
  );
}
