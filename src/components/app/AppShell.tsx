"use client";
import { useEffect, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { BarChart3, CalendarDays, Check, ChevronDown, Coins, Home, Inbox, LayoutList, Lightbulb, MessagesSquare, MoreHorizontal, Search, Settings, Video, X } from "lucide-react";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { LogoMark } from "@/components/brand/Logo";
import { useWorkspace, trialDaysLeft, trialExpired, type Workspace } from "@/lib/store/workspace";
import { balance } from "@/lib/credits/ledger";
import { Notice } from "@/components/ui/primitives";

const NAV = [
  { href: "/app", key: "home", icon: Home },
  { href: "/app/research", key: "research", icon: Search },
  { href: "/app/thoughts", key: "thoughts", icon: Lightbulb },
  { href: "/app/content", key: "content", icon: LayoutList },
  { href: "/app/studio", key: "studio", icon: Video },
  { href: "/app/calendar", key: "calendar", icon: CalendarDays },
  { href: "/app/community", key: "community", icon: Inbox },
  { href: "/app/analytics", key: "analytics", icon: BarChart3 },
  { href: "/app/settings", key: "settings", icon: Settings },
] as const;
const MOBILE_MAIN = ["home", "content", "studio"];

export function formatCredits(locale: string, n: number) {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(n);
}

/** App frame: sidebar on desktop, bottom navigation on mobile, credits always visible. */
export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations("app");
  const tc = useTranslations("common");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const { ws } = useWorkspace();
  const [more, setMore] = useState(false);

  useEffect(() => {
    if (ws === null) router.replace("/login");
    else if (ws && !ws.onboarded) router.replace("/onboarding");
  }, [ws, router]);

  if (!ws || !ws.onboarded) return <p className="p-10 text-center text-muted" aria-busy="true">…</p>;

  const isActive = (href: string) => (href === "/app" ? pathname === "/app" : pathname.startsWith(href));
  const credits = <CreditsPill ws={ws} locale={locale} label={t("credits", { count: Math.round(balance(ws.ledger).available * 10) / 10 })} />;

  return (
    <div className="flex min-h-dvh flex-1">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-subtle p-4 lg:flex">
        <Link href="/app" className="mb-3 flex items-center gap-2 px-2 text-lg font-semibold"><LogoMark size={28} />One-Person <span className="text-muted">AI</span></Link>
        <details className="group relative mb-4">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 rounded-control border border-line-strong bg-surface px-2 shadow-sm transition-colors hover:border-brand group-open:border-brand [&::-webkit-details-marker]:hidden">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-grad-brand text-white"><MessagesSquare size={17} aria-hidden="true" /></span>
            <span className="min-w-0 flex-1 text-[14px] font-semibold leading-tight" title={t("teams.label")}>{t("teams.smt")}</span>
            <ChevronDown size={16} className="shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <ul className="absolute inset-x-0 top-full z-10 mt-1 rounded-control border border-line bg-surface p-1 shadow-card">
            <li className="flex min-h-10 items-center justify-between gap-2 rounded-lg bg-brand-soft px-2.5 text-[15px] font-semibold text-brand-ink">{t("teams.smt")}<Check size={16} aria-hidden="true" /></li>
            {(["marketing", "video", "sales", "finance", "support", "ops"] as const).map((k) => (
              <li key={k} className="flex min-h-10 items-center justify-between gap-2 px-2.5 text-[15px] text-muted">
                <span className="min-w-0 py-1.5 leading-tight">{t(`teams.${k}`)}</span><span className="shrink-0 rounded-full border border-line px-1.5 py-0.5 text-[10px] uppercase tracking-wide">{tc("comingSoon")}</span>
              </li>
            ))}
          </ul>
        </details>
        <nav className="flex-1 space-y-1">
          {NAV.map(({ href, key, icon: Icon }) => (
            <Link key={key} href={href} aria-current={isActive(href) ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-control px-3 text-[15px] font-medium ${isActive(href) ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"}`}>
              <Icon size={19} aria-hidden="true" />{t(`nav.${key}`)}
            </Link>
          ))}
        </nav>
        <div className="space-y-2 rounded-card border border-line bg-surface p-3">
          {credits}
          <p className="px-1 text-sm text-muted">{trialExpired(ws) ? t("trialExpired") : t("trialDaysLeft", { days: trialDaysLeft(ws) })}</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-bg/90 px-4 backdrop-blur lg:hidden">
          <Link href="/app" aria-label="One-Person AI"><LogoMark size={28} /></Link>
          {credits}
        </header>
        <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-6 sm:px-6 lg:pb-12 lg:pt-10">
          {trialExpired(ws) && (
            <div className="mb-6"><Notice tone="warn"><strong>{t("trialExpired")}.</strong> {t("trialExpiredBody")}</Notice></div>
          )}
          {children}
        </main>

        <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label={t("nav.more")}>
          {NAV.filter((n) => MOBILE_MAIN.includes(n.key)).map(({ href, key, icon: Icon }) => (
            <Link key={key} href={href} aria-current={isActive(href) ? "page" : undefined}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium ${isActive(href) ? "text-brand-ink" : "text-muted"}`}>
              <Icon size={22} aria-hidden="true" />{t(`nav.${key}`)}
            </Link>
          ))}
          <button type="button" onClick={() => setMore(true)} aria-expanded={more} className="flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-muted">
            <MoreHorizontal size={22} aria-hidden="true" />{t("nav.more")}
          </button>
        </nav>

        {more && (
          <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label={t("nav.more")}>
            <button type="button" className="absolute inset-0 bg-black/50" aria-label={t("nav.more")} onClick={() => setMore(false)} />
            <div className="absolute inset-x-0 bottom-0 animate-rise rounded-t-3xl border-t border-line bg-bg p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <div className="mb-2 flex items-center justify-between">
                <p className="px-2 text-sm text-muted">{trialExpired(ws) ? t("trialExpired") : t("trialDaysLeft", { days: trialDaysLeft(ws) })}</p>
                <button type="button" onClick={() => setMore(false)} className="grid size-11 place-items-center" aria-label="×"><X size={22} /></button>
              </div>
              {NAV.filter((n) => !MOBILE_MAIN.includes(n.key)).map(({ href, key, icon: Icon }) => (
                <Link key={key} href={href} onClick={() => setMore(false)} className="flex min-h-13 items-center gap-3 rounded-control px-3 text-[17px] font-medium hover:bg-subtle">
                  <Icon size={21} className="text-muted" aria-hidden="true" />{t(`nav.${key}`)}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function CreditsPill({ label }: { ws: Workspace; locale: string; label: string }) {
  return (
    <Link href="/app/settings" className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-surface px-3.5 text-[15px] font-semibold">
      <Coins size={17} className="text-brand-ink" aria-hidden="true" />{label}
    </Link>
  );
}

export function PageTitle({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-3xl font-semibold sm:text-4xl">{title}</h1>
        {sub && <p className="mt-1.5 text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
