import { getTranslations, setRequestLocale } from "next-intl/server";
import { pageMetadata } from "@/lib/seo";
import { AuthForm } from "@/components/app/AuthForm";

export async function generateMetadata({ params }: PageProps<"/[locale]/signup">) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return pageMetadata(locale, "/signup", t("signupTitle"), t("signupTitle"), { index: false });
}

export default async function Page({ params }: PageProps<"/[locale]/signup">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <AuthForm mode="signup" />;
}
