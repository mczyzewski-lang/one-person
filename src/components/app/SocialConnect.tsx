"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ExternalLink, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge, Notice } from "@/components/ui/primitives";
import { track } from "@/lib/analytics/events";

interface Account { platform: string; connected: boolean; displayName: string | null; needsReconnect: boolean }
const NAMES: Record<string, string> = { youtube: "YouTube", instagram: "Instagram", tiktok: "TikTok", facebook: "Facebook", linkedin: "LinkedIn" };

/**
 * Connect social accounts through the publishing partner's hosted page.
 * The page opens in a new tab so the current flow (e.g. onboarding) keeps its
 * state; when the user comes back, the list refreshes by itself.
 */
export function SocialConnect({ onChange }: { onChange?: (connected: number) => void }) {
  const t = useTranslations("social");
  const to = useTranslations("onboarding");
  const locale = useLocale();
  const [state, setState] = useState<{ configured: boolean; accounts: Account[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"error" | "limit" | null>(null);
  const [detail, setDetail] = useState("");
  const lastCount = useRef(0);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/social/accounts", { cache: "no-store" });
      const d = (await r.json()) as { configured: boolean; accounts: Account[] };
      setState(d);
      const n = d.accounts.filter((a) => a.connected).length;
      if (n > lastCount.current) track("Social Account Connected", { count: n });
      lastCount.current = n;
      onChange?.(n);
    } catch { setState((s) => s ?? { configured: false, accounts: [] }); }
  }, [onChange]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load from the server
    void load();
    const onVisible = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => { document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("focus", onVisible); };
  }, [load]);

  const connect = async () => {
    setError(null);
    // Open the tab synchronously (inside the click) so popup blockers allow it, then point it at the link.
    const tab = window.open("", "_blank");
    setBusy(true);
    try {
      const r = await fetch("/api/social/connect-link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ locale, title: "One-Person AI", buttonText: t("closeTab") }) });
      const d = (await r.json().catch(() => ({}))) as { url?: string; error?: string; detail?: string };
      if (!r.ok || !d.url) { tab?.close(); setDetail(d.detail ?? ""); setError(d.error === "profile_limit" ? "limit" : "error"); return; }
      if (tab) tab.location.href = d.url; else window.location.href = d.url;
    } catch { tab?.close(); setError("error"); }
    finally { setBusy(false); }
  };

  if (!state) return <p className="text-muted" aria-busy="true">…</p>;
  if (!state.configured) {
    return (
      <div className="rounded-card border border-dashed border-line-strong bg-subtle p-5">
        <p className="font-semibold">{to("s3Unavailable")}</p>
        <p className="mt-1.5 text-[15px] text-muted">{to("s3UnavailableBody")}</p>
      </div>
    );
  }
  const any = state.accounts.some((a) => a.connected);
  return (
    <div>
      <ul className="divide-y divide-line rounded-card border border-line bg-surface">
        {state.accounts.map((a) => (
          <li key={a.platform} className="flex items-center justify-between gap-3 px-4 py-3">
            <span className="min-w-0">
              <span className="block font-medium">{NAMES[a.platform] ?? a.platform}</span>
              {a.connected && a.displayName && <span className="block truncate text-sm text-muted">{a.displayName}</span>}
            </span>
            <Badge tone={a.needsReconnect ? "warn" : a.connected ? "ok" : "neutral"}>{a.needsReconnect ? t("needsReconnect") : a.connected ? t("connected") : t("notConnected")}</Badge>
          </li>
        ))}
      </ul>
      {error && <div className="mt-3"><Notice tone="danger">{t(error === "limit" ? "limit" : "error")}{detail && <span className="mt-1 block break-words font-mono text-sm">{detail}</span>}</Notice></div>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant={any ? "secondary" : "primary"} onClick={connect} disabled={busy} aria-busy={busy}><ExternalLink size={18} aria-hidden="true" />{any ? t("manage") : t("connect")}</Button>
        <Button variant="ghost" onClick={() => void load()}><RefreshCw size={18} aria-hidden="true" />{t("refresh")}</Button>
      </div>
      <p className="mt-2 text-sm text-muted">{t("hint")}</p>
    </div>
  );
}
