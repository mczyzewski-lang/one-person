"use client";
import { useState } from "react";
import { ArrowRight, Globe } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { track } from "@/lib/analytics/events";

/**
 * The first step of the product, placed on the landing page: the visitor
 * types their website and continues to signup with it already filled in.
 * One small commitment instead of a generic "sign up" button.
 */
export function HeroStart({ label, placeholder, cta, noSite, id = "start" }: { label: string; placeholder: string; cta: string; noSite: string; id?: string }) {
  const router = useRouter();
  const [site, setSite] = useState("");
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    try { if (site.trim()) sessionStorage.setItem("op.site", site.trim().slice(0, 300)); else sessionStorage.removeItem("op.site"); } catch {}
    track("Product Selected", { product: "smt", with_site: !!site.trim(), placement: id });
    router.push("/signup");
  };
  return (
    <form onSubmit={go} className="w-full max-w-xl">
      <label htmlFor={`${id}-site`} className="sr-only">{label}</label>
      <div className="flex flex-col gap-2 rounded-[1.1rem] border border-line-strong bg-surface p-2 shadow-card sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <Globe size={20} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input id={`${id}-site`} type="url" inputMode="url" autoCapitalize="none" autoComplete="url" spellCheck={false} value={site} onChange={(e) => setSite(e.target.value)} placeholder={placeholder}
            className="block min-h-13 w-full rounded-control bg-transparent pl-11 pr-3 text-lg text-ink placeholder:text-muted focus:outline-none" />
        </div>
        <button type="submit" className="inline-flex min-h-13 items-center justify-center gap-2 rounded-control bg-brand px-5 text-[17px] font-semibold text-on-brand hover:bg-brand-strong">
          {cta}<ArrowRight size={19} aria-hidden="true" />
        </button>
      </div>
      <Link href="/signup" onClick={() => { try { sessionStorage.removeItem("op.site"); } catch {} }} className="mt-2 inline-block min-h-11 py-2 text-[15px] font-medium text-muted underline underline-offset-2 hover:text-ink">{noSite}</Link>
    </form>
  );
}
