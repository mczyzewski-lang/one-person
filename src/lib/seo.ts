import type { Metadata } from "next";
import { locales, defaultLocale } from "@/i18n/routing";
import { siteUrl } from "@/lib/config/site";

/** Canonical + hreflang alternates for a locale-agnostic path such as "/pricing". */
export function pageMetadata(locale: string, path: string, title: string, description: string, opts: { index?: boolean } = {}): Metadata {
  const clean = path === "/" ? "" : path;
  const languages: Record<string, string> = Object.fromEntries(locales.map((l) => [l, `${siteUrl}/${l}${clean}`]));
  languages["x-default"] = `${siteUrl}/${defaultLocale}${clean}`;
  const url = `${siteUrl}/${locale}${clean}`;
  return {
    title,
    description,
    alternates: { canonical: url, languages },
    openGraph: { title, description, url, siteName: "One-Person AI", locale, type: "website" },
    twitter: { card: "summary_large_image", title, description },
    robots: opts.index === false ? { index: false, follow: false } : undefined,
  };
}
