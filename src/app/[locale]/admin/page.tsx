import { getTranslations } from "next-intl/server";
import { localeNames, locales } from "@/i18n/routing";
import { trialOffer, formatCreditsValue } from "@/lib/config/offer";
import { operationPricing } from "@/lib/credits/pricing";
import { Badge, Card, Notice } from "@/components/ui/primitives";
import { Logo } from "@/components/brand/Logo";

export const metadata = { robots: { index: false, follow: false }, title: "Admin — OnePerson AI" };
// Reads server environment at request time; never cached, never exposes secret values.
export const dynamic = "force-dynamic";

/**
 * Admin — ARCHITECTURE PREVIEW. Read-only view of the configuration that
 * ships with the code. It is disabled unless ADMIN_PREVIEW=1, because real
 * admin access control (roles + audit log) depends on server-side auth.
 */
export default async function AdminPage({ params }: PageProps<"/[locale]/admin">) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "admin" });
  const tc = await getTranslations({ locale, namespace: "common" });
  if (process.env.ADMIN_PREVIEW !== "1") {
    return <main className="grid flex-1 place-items-center p-10 text-center"><div><Logo /><p className="mt-6 text-muted">{tc("notAvailableYet")}</p></div></main>;
  }
  const providers = [
    ["ElevenLabs (Scribe v2 Realtime, TTS)", !!process.env.ELEVENLABS_API_KEY],
    ["Upload-Post", !!process.env.UPLOAD_POST_API_KEY],
    ["Anthropic", !!process.env.ANTHROPIC_API_KEY],
    ["OpenAI", !!process.env.OPENAI_API_KEY],
    ["Supabase", !!process.env.NEXT_PUBLIC_SUPABASE_URL],
    ["Stripe", !!process.env.STRIPE_SECRET_KEY],
    ["PostHog", !!process.env.NEXT_PUBLIC_POSTHOG_KEY],
  ] as const;
  const row = "flex items-center justify-between gap-4 py-2.5 text-[15px]";
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">
      <div className="mb-6 flex items-center justify-between"><Logo /><Badge tone="warn">{tc("conceptBadge")}</Badge></div>
      <h1 className="text-4xl font-semibold">{t("title")}</h1>
      <div className="mt-4"><Notice tone="warn">{t("notice")}</Notice></div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-2 text-lg font-semibold">{t("trialConfig")}</h2>
          <dl className="divide-y divide-line">
            <div className={row}><dt className="text-muted">{t("duration")}</dt><dd>{t("days", { days: trialOffer.durationDays })}</dd></div>
            <div className={row}><dt className="text-muted">{t("creditsGranted")}</dt><dd>{trialOffer.creditsGranted}</dd></div>
            <div className={row}><dt className="text-muted">{t("marketingValue")}</dt><dd>{formatCreditsValue(locale)}</dd></div>
            <div className={row}><dt className="text-muted">{t("maxCost")}</dt><dd>{formatCreditsValue(locale, trialOffer.maxActualCostUsd)}</dd></div>
            <div className={row}><dt className="text-muted">{t("cardRequired")}</dt><dd>{trialOffer.creditCardRequired ? t("yes") : t("no")}</dd></div>
            <div className={row}><dt className="text-muted">{t("emailVerification")}</dt><dd>{trialOffer.emailVerificationRequired ? t("yes") : t("no")}</dd></div>
          </dl>
        </Card>
        <Card className="p-5">
          <h2 className="mb-2 text-lg font-semibold">{t("providers")}</h2>
          <ul className="divide-y divide-line">
            {providers.map(([name, ok]) => (
              <li key={name} className={row}><span>{name}</span><Badge tone={ok ? "ok" : "neutral"}>{ok ? t("configured") : t("notConfigured")}</Badge></li>
            ))}
          </ul>
          <h2 className="mb-2 mt-5 text-lg font-semibold">{t("languages")}</h2>
          <ul className="flex flex-wrap gap-2">{locales.map((l) => <li key={l}><Badge tone="brand">{localeNames[l]}</Badge></li>)}</ul>
        </Card>
        <Card className="p-5 lg:col-span-2">
          <h2 className="mb-2 text-lg font-semibold">{t("operationPricing")}</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-[15px]">
              <thead className="text-sm text-muted"><tr><th className="py-2 font-medium">{t("operation")}</th><th className="font-medium">{t("unit")}</th><th className="font-medium">{t("creditsPerUnit")}</th><th className="font-medium">{t("estCost")}</th></tr></thead>
              <tbody className="divide-y divide-line">
                {Object.values(operationPricing).map((p) => (
                  <tr key={p.operation}><td className="py-2.5">{p.operation} <span className="text-sm text-muted">· {p.provider} / {p.model}</span></td><td>{p.unit}</td><td className="font-mono">{p.creditsPerUnit}</td><td className="font-mono">${p.estProviderCostUsdPerUnit}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </main>
  );
}
