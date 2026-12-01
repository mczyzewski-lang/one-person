"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Globe, Loader2 } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { track } from "@/lib/analytics/events";

const looksLikeSite = (v: string) => /^(https?:\/\/)?[^\s./]+(\.[^\s./]+)+(\/\S*)?$/i.test(v.trim()) && v.trim().replace(/^https?:\/\//i, "").split(".").pop()!.replace(/\/.*$/, "").length >= 2;
const hostOf = (v: string) => v.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/[/?#].*$/, "");

/**
 * The first step of the product, placed on the landing page: the visitor
 * types their website and continues to signup with it already filled in.
 * As soon as the address looks complete, a real screenshot of the site appears
 * underneath — a small commitment that already shows the product working.
 */
export function HeroStart({ label, placeholder, cta, noSite, previewNote, id = "start" }: { label: string; placeholder: string; cta: string; noSite: string; previewNote?: string; id?: string }) {
  const router = useRouter();
  const [site, setSite] = useState("");
  const [shot, setShot] = useState<{ host: string; src: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const cache = useRef(new Map<string, string | null>());

  // Debounced preview: only when the address looks finished and the visitor stopped typing.
  useEffect(() => {
    if (!previewNote) return;
    const value = site.trim();
    if (!looksLikeSite(value)) return;
    const host = hostOf(value);
    const timer = setTimeout(async () => {
      if (cache.current.has(host)) { const src = cache.current.get(host); setShot(src ? { host, src } : null); return; }
      setLoading(true);
      try {
        const res = await fetch("/api/site/screenshot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: value }) });
        const src = res.ok ? URL.createObjectURL(await res.blob()) : null;
        cache.current.set(host, src);
        setShot(src ? { host, src } : null);
      } catch { cache.current.set(host, null); }
      finally { setLoading(false); }
    }, 900);
    return () => clearTimeout(timer);
  }, [site, previewNote]);

  const go = (e: React.FormEvent) => {
    e.preventDefault();
    try { if (site.trim()) sessionStorage.setItem("op.site", site.trim().slice(0, 300)); else sessionStorage.removeItem("op.site"); } catch {}
    track("Product Selected", { product: "smt", with_site: !!site.trim(), placement: id });
    router.push("/signup");
  };
  const current = shot && shot.host === hostOf(site) ? shot : null;
  return (
    <form onSubmit={go} noValidate className="w-full max-w-xl">
      <label htmlFor={`${id}-site`} className="sr-only">{label}</label>
      <div className="flex flex-col gap-2 animate-halo rounded-[1.1rem] border-2 border-[var(--halo)] bg-white p-2 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          {loading ? <Loader2 size={20} className="pointer-events-none absolute left-3 top-1/2 -mt-2.5 animate-spin text-[var(--brand)]" aria-hidden="true" />
            : <Globe size={20} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--card-muted)]" aria-hidden="true" />}
          {/* type="text": browsers reject "example.com" in type="url" because it has no https:// */}
          <input id={`${id}-site`} type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" autoComplete="url" spellCheck={false} value={site} onChange={(e) => setSite(e.target.value)} placeholder={placeholder}
            className="block min-h-13 w-full rounded-control bg-transparent pl-11 pr-3 text-lg text-[var(--card-ink)] placeholder:text-[var(--card-muted)] focus:outline-none" />
        </div>
        <button type="submit" className="inline-flex min-h-13 items-center justify-center gap-2 btn-grad rounded-control px-5 text-[17px] font-semibold">
          {cta}<ArrowRight size={19} aria-hidden="true" />
        </button>
      </div>
      {current && (
        <div className="mt-3 animate-rise overflow-hidden rounded-card border border-line-strong bg-surface shadow-card">
          <div className="flex items-center gap-2 border-b border-line bg-subtle px-3 py-1.5">
            <span className="flex gap-1.5" aria-hidden="true"><i className="size-2 rounded-full bg-line-strong" /><i className="size-2 rounded-full bg-line-strong" /><i className="size-2 rounded-full bg-line-strong" /></span>
            <span className="min-w-0 flex-1 truncate rounded-full bg-surface px-3 py-0.5 text-[13px] text-muted">{current.host}</span>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- screenshot rendered by our own server */}
          <img src={current.src} alt={current.host} className="block aspect-[1280/800] w-full object-cover object-top" />
          <p className="px-3 py-2 text-[15px] font-medium">{previewNote}</p>
        </div>
      )}
      <Link href="/signup" onClick={() => { try { sessionStorage.removeItem("op.site"); } catch {} }} className="mt-2 inline-block min-h-11 py-2 text-[15px] font-medium text-muted underline underline-offset-2 hover:text-ink">{noSite}</Link>
    </form>
  );
}
