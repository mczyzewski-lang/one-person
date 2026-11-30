import { getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/ui/Button";
import { Logo } from "@/components/brand/Logo";

export default async function NotFound() {
  const t = await getTranslations("common");
  return (
    <main className="grid flex-1 place-items-center px-4 py-24 text-center">
      <div>
        <Logo />
        <h1 className="mt-8 text-4xl font-semibold">{t("notFoundTitle")}</h1>
        <p className="mt-3 text-muted">{t("notFoundBody")}</p>
        <ButtonLink href="/" className="mt-8">{t("goHome")}</ButtonLink>
      </div>
    </main>
  );
}
