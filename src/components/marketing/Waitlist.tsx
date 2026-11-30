"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { getAttribution, track } from "@/lib/analytics/events";
import { inputClass } from "@/components/ui/primitives";

/**
 * Waitlist for products that are not available yet.
 * Addresses are stored server-side (app_waitlist) and listed in the admin panel.
 */
export function Waitlist({ product, productName }: { product: string; productName: string }) {
  const t = useTranslations("home");
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "invalid" | "done">("idle");
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="min-h-11 rounded-control px-1 text-[15px] font-semibold text-brand-ink hover:underline">
        {t("waitlistCta")}
      </button>
    );
  }
  if (state === "done") return <p className="text-[15px] text-muted" role="status">{t("waitlistDone")}</p>;
  return (
    <form
      noValidate
      className="mt-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return setState("invalid");
        void fetch("/api/waitlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, product, locale: document.documentElement.lang, attribution: getAttribution() }) }).catch(() => {});
        track("Waitlist Joined", { product });
        setState("done");
      }}
    >
      <label htmlFor={`wl-${product}`} className="mb-1.5 block text-sm font-medium">{t("waitlistTitle", { product: productName })}</label>
      <div className="flex gap-2">
        <input id={`wl-${product}`} type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => { setEmail(e.target.value); setState("idle"); }} placeholder={t("waitlistEmail")} className={`${inputClass} !min-h-11 min-w-0 flex-1`} />
        <button type="submit" className="min-h-11 shrink-0 rounded-control bg-ink px-4 text-[15px] font-semibold text-bg">{t("waitlistSubmit")}</button>
      </div>
      {state === "invalid" && <p className="mt-1.5 text-sm text-danger" role="alert">{t("waitlistInvalid")}</p>}
    </form>
  );
}
