import { setRequestLocale } from "next-intl/server";
import { AppShell } from "@/components/app/AppShell";

export const metadata = { robots: { index: false, follow: false }, title: "One-Person AI" };

export default async function ShellLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <AppShell>{children}</AppShell>;
}
