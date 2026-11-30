import { getTranslations, setRequestLocale } from "next-intl/server";
import { CircleCheck } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { CloseTabButton } from "@/components/app/CloseTabButton";

export const metadata = { robots: { index: false, follow: false }, title: "One-Person AI" };

/** Landing page after the hosted "connect accounts" flow (opened in its own tab). */
export default async function SocialConnectedPage({ params }: PageProps<"/[locale]/social-connected">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("social");
  return (
    <main className="grid flex-1 place-items-center px-4 py-20 text-center">
      <div>
        <Logo />
        <CircleCheck size={48} className="mx-auto mt-10 text-ok" aria-hidden="true" />
        <h1 className="mt-4 text-3xl font-semibold">{t("doneTitle")}</h1>
        <p className="mt-2 text-muted">{t("doneBody")}</p>
        <CloseTabButton label={t("closeTab")} />
      </div>
    </main>
  );
}
