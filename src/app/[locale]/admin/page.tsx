import { getTranslations } from "next-intl/server";
import { localeNames, locales } from "@/i18n/routing";
import { trialOffer, formatCreditsValue } from "@/lib/config/offer";
import { operationPricing } from "@/lib/credits/pricing";
import { Badge, Card } from "@/components/ui/primitives";
import { Logo } from "@/components/brand/Logo";

export const metadata = { robots: { index: false, follow: false }, title: "Admin — One-Person AI" };
// Reads server environment at request time; never cached, never exposes secret values.
export const dynamic = "force-dynamic";

/**
 * Admin: where to add API keys and a read-only view of the current
 * configuration. It only ever shows whether a key is set, never its value.
 * Keys are environment variables on purpose: storing secrets through a web
 * form needs server-side auth and an encrypted store, which do not exist yet.
 */
export default async function AdminPage({ params }: PageProps<"/[locale]/admin">) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "admin" });
  const keys = [
    { env: "ELEVENLABS_API_KEY", name: "ElevenLabs", use: t("keyElevenUse"), url: "elevenlabs.io → Developers → API Keys", ok: !!process.env.ELEVENLABS_API_KEY, optional: false },
    { env: "OPENAI_API_KEY", name: "OpenAI", use: t("keyOpenaiUse"), url: "platform.openai.com → API keys", ok: !!process.env.OPENAI_API_KEY, optional: false },
    { env: "OPENAI_MODEL", name: "OpenAI model", use: process.env.OPENAI_MODEL ?? "gpt-4o-mini", url: "", ok: !!process.env.OPENAI_MODEL, optional: true },
    { env: "ELEVENLABS_TTS_VOICE_ID", name: "ElevenLabs voice", use: t("keyElevenUse"), url: "", ok: !!process.env.ELEVENLABS_TTS_VOICE_ID, optional: true },
  ];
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
      <div className="mb-6"><Logo /></div>
      <h1 className="text-4xl font-semibold">{t("title")}</h1>
      <Card className="mt-6 min-w-0 p-5">
        <h2 className="text-xl font-semibold">{t("apiKeys")}</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">{t("keysIntro")}</p>
        <ul className="mt-4 divide-y divide-line">
          {keys.map((k) => (
            <li key={k.env} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
              <div className="min-w-0">
                <p className="font-semibold">{k.name} <code className="ml-1 rounded bg-subtle px-1.5 py-0.5 font-mono text-[13px] font-normal">{k.env}</code></p>
                <p className="text-sm text-muted">{k.use}{k.url ? ` · ${k.url}` : ""}</p>
              </div>
              <Badge tone={k.ok ? "ok" : k.optional ? "neutral" : "warn"}>{k.ok ? t("configured") : k.optional ? t("keyOptional") : t("notConfigured")}</Badge>
            </li>
          ))}
        </ul>
        <ol className="mt-4 list-decimal space-y-3 pl-5 text-[15px] leading-relaxed">
          <li>
            {t("keysLocal")}
            <pre className="mt-2 overflow-x-auto rounded-control bg-subtle p-3 font-mono text-[13px] leading-relaxed">{"ELEVENLABS_API_KEY=...\nOPENAI_API_KEY=...\nOPENAI_MODEL=gpt-4o-mini"}</pre>
          </li>
          <li>{t("keysHosting")}</li>
        </ol>
      </Card>
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="min-w-0 p-5">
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
        <Card className="min-w-0 p-5">
          <h2 className="mb-2 text-lg font-semibold">{t("providers")}</h2>
          <ul className="divide-y divide-line">
            {providers.map(([name, ok]) => (
              <li key={name} className={row}><span>{name}</span><Badge tone={ok ? "ok" : "neutral"}>{ok ? t("configured") : t("notConfigured")}</Badge></li>
            ))}
          </ul>
          <h2 className="mb-2 mt-5 text-lg font-semibold">{t("languages")}</h2>
          <ul className="flex flex-wrap gap-2">{locales.map((l) => <li key={l}><Badge tone="brand">{localeNames[l]}</Badge></li>)}</ul>
        </Card>
        <Card className="min-w-0 p-5 lg:col-span-2">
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
