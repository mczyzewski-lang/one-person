import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getSessionUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { balance } from "@/lib/credits/ledger";
import type { Workspace } from "@/lib/store/workspace";
import { Link } from "@/i18n/navigation";
import { buttonClass } from "@/components/ui/Button";
import { LogoutButton } from "@/components/app/LogoutButton";
import { localeNames, locales } from "@/i18n/routing";
import { trialOffer, formatCreditsValue } from "@/lib/config/offer";
import { operationPricing } from "@/lib/credits/pricing";
import { Badge, Card, Notice } from "@/components/ui/primitives";
import { AdminKeys, type KeyRow } from "@/components/app/AdminKeys";
import { settingStatuses } from "@/lib/server/settings";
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
  // Administrators only. Everyone else is sent to the login page.
  const me = await getSessionUser().catch(() => null);
  if (!me || me.role !== "admin") redirect(`/${locale}/login`);
  const t = await getTranslations({ locale, namespace: "admin" });
  const ts = await getTranslations({ locale, namespace: "app.settings" });
  const tc = await getTranslations({ locale, namespace: "common" });
  const db = await getDb();
  const rows = await db.query<{ email: string; name: string; role: string; created_at: string | Date; doc: Workspace | string | null }>(
    "select u.email, u.name, u.role, u.created_at, w.doc from app_users u left join app_workspaces w on w.user_id = u.id order by u.created_at desc limit 200");
  const waitlist = Number((await db.query<{ n: number | string }>("select count(*) as n from app_waitlist"))[0]?.n ?? 0);
  const fmtDate = (d: string | number | Date) => new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(d));
  const users = rows.map((r) => {
    const ws = (typeof r.doc === "string" ? JSON.parse(r.doc) : r.doc) as Workspace | null;
    return {
      email: r.email, name: r.name, role: r.role, joined: fmtDate(r.created_at),
      trialEnds: ws ? fmtDate(ws.trial.endsAt) : "—",
      credits: ws ? new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(balance(ws.ledger).available) : "—",
      content: ws ? `${ws.items.length} / ${ws.items.filter((i) => i.takes.length).length}` : "—",
      source: ws?.attribution?.utm_source ? `${ws.attribution.utm_source}${ws.attribution.creative_id ? ` · ${ws.attribution.creative_id}` : ""}` : "—",
    };
  });
  const statuses = await settingStatuses();
  const meta: Record<string, { title: string; use: string; where: string; optional: boolean }> = {
    ELEVENLABS_API_KEY: { title: "ElevenLabs", use: t("keyElevenUse"), where: "elevenlabs.io → Developers → API Keys", optional: false },
    OPENAI_API_KEY: { title: "OpenAI", use: t("keyOpenaiUse"), where: "platform.openai.com → API keys", optional: false },
    UPLOAD_POST_API_KEY: { title: "Upload-Post", use: t("keyUploadPostUse"), where: "app.upload-post.com → API Keys", optional: false },
    OPENAI_MODEL: { title: "OpenAI model", use: t("keyModelUse"), where: "", optional: true },
    ELEVENLABS_TTS_VOICE_ID: { title: "ElevenLabs voice ID", use: t("keyVoiceUse"), where: "", optional: true },
  };
  const keys: KeyRow[] = statuses.map((st) => ({ ...st, ...meta[st.name] }));
  const persistent = !!process.env.DATABASE_URL;
  const providers = [
    ["ElevenLabs (Scribe v2 Realtime, TTS)", statuses.find((x) => x.name === "ELEVENLABS_API_KEY")?.source !== "none"],
    ["Upload-Post", statuses.find((x) => x.name === "UPLOAD_POST_API_KEY")?.source !== "none"],
    ["Anthropic", !!process.env.ANTHROPIC_API_KEY],
    ["OpenAI", statuses.find((x) => x.name === "OPENAI_API_KEY")?.source !== "none"],
    ["PostgreSQL (DATABASE_URL)", !!process.env.DATABASE_URL],
    ["Stripe", !!process.env.STRIPE_SECRET_KEY],
    ["PostHog", !!process.env.NEXT_PUBLIC_POSTHOG_KEY],
  ] as const;
  const row = "flex items-center justify-between gap-4 py-2.5 text-[15px]";
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Logo />
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/admin/shorts" className={buttonClass("secondary")}>{t("shorts.link")}</Link>
          <Link href="/app" className={buttonClass("secondary")}>{t("openApp")}</Link>
          <LogoutButton label={ts("logout")} />
        </div>
      </div>
      <h1 className="text-4xl font-semibold">{t("title")}</h1>
      <p className="mt-1 text-muted">{t("loggedInAs", { email: me.email })}</p>
      <Card className="mt-6 min-w-0 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-semibold">{t("users")} <span className="font-normal text-muted">({users.length})</span></h2>
          <p className="text-[15px] text-muted">{t("waitlist")}: {waitlist}</p>
        </div>
        {users.length === 0 ? <p className="mt-3 text-muted">{t("noUsers")}</p> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[15px]">
              <thead className="text-sm text-muted">
                <tr><th className="py-2 font-medium">{t("users")}</th><th className="font-medium">{t("colRole")}</th><th className="font-medium">{t("colJoined")}</th><th className="font-medium">{t("colTrialEnds")}</th><th className="font-medium">{t("colCredits")}</th><th className="font-medium">{t("colContent")}</th><th className="font-medium">{t("colSource")}</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {users.map((u) => (
                  <tr key={u.email}>
                    <td className="py-2.5"><span className="font-medium">{u.name}</span><span className="block text-sm text-muted">{u.email}</span></td>
                    <td><Badge tone={u.role === "admin" ? "brand" : "neutral"}>{u.role}</Badge></td>
                    <td>{u.joined}</td><td>{u.trialEnds}</td><td className="font-mono">{u.credits}</td><td className="font-mono">{u.content}</td><td>{u.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {!persistent && <div className="mt-6"><Notice tone="danger"><strong>{t("dbWarningTitle")}</strong> {t("dbWarning")}</Notice></div>}
      <Card className="mt-6 min-w-0 p-5">
        <h2 className="text-xl font-semibold">{t("apiKeys")}</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">{t("keysIntro")}</p>
        <AdminKeys initial={keys} labels={{ save: tc("save"), remove: tc("delete"), saved: ts("saved"), placeholder: t("keyPlaceholder"), inEnv: t("keyInEnv"), inPanel: t("keyInPanel"), notSet: t("notConfigured"), optional: t("keyOptional"), error: tc("errorTitle") }} />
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
