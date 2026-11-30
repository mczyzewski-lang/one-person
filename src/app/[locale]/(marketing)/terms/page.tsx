import { getTranslations, setRequestLocale } from "next-intl/server";
import { pageMetadata } from "@/lib/seo";
import { Notice } from "@/components/ui/primitives";

export async function generateMetadata({ params }: PageProps<"/[locale]/terms">) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return pageMetadata(locale, "/terms", t("termsTitle"), t("termsTitle"), { index: false });
}

export default async function LegalPage({ params }: PageProps<"/[locale]/terms">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("legal");
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-20 pt-10 sm:px-6 sm:pt-16">
      <h1 className="text-4xl font-semibold sm:text-5xl">{t("termsH1")}</h1>
      <div className="mt-6"><Notice tone="warn">{t("draftNotice")}</Notice></div>
      <p className="mt-6 text-lg leading-relaxed text-muted">{t("termsIntro")}</p>
      <ul className="mt-6 list-disc space-y-2 pl-6 text-[17px] leading-relaxed">
        {(t.raw("termsPoints") as string[]).map((x) => <li key={x}>{x}</li>)}
      </ul>
    </div>
  );
}
