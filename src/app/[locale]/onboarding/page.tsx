import { setRequestLocale } from "next-intl/server";
import { Onboarding } from "@/components/app/Onboarding";

export const metadata = { robots: { index: false, follow: false }, title: "One-Person AI" };

export default async function OnboardingPage({ params }: PageProps<"/[locale]/onboarding">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Onboarding />;
}
