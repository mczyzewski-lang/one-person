import type { MetadataRoute } from "next";
import { locales } from "@/i18n/routing";
import { industries, siteUrl } from "@/lib/config/site";

const paths = ["", "/social-media-team", "/social-media-team/blueprint", ...industries.map((i) => `/social-media-team/${i.slug}`), "/pricing"];

/** Multilingual sitemap: every public URL in every language, cross-linked with hreflang alternates. */
export default function sitemap(): MetadataRoute.Sitemap {
  return paths.flatMap((p) =>
    locales.map((l) => ({
      url: `${siteUrl}/${l}${p}`,
      changeFrequency: "weekly" as const,
      priority: p === "" || p === "/social-media-team" ? 1 : 0.7,
      alternates: { languages: Object.fromEntries(locales.map((x) => [x, `${siteUrl}/${x}${p}`])) },
    })),
  );
}
