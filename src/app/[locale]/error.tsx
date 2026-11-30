"use client";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations("common");
  return (
    <main className="grid flex-1 place-items-center px-4 py-24 text-center">
      <div>
        <h1 className="text-3xl font-semibold">{t("errorTitle")}</h1>
        <p className="mt-3 text-muted">{t("errorBody")}</p>
        <Button onClick={reset} className="mt-8">{t("retry")}</Button>
      </div>
    </main>
  );
}
