/** Public site configuration. No secrets here. */
export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://one-person.ai").replace(/\/$/, "");

/** URL slug ↔ message key for industry landing pages. Add an industry here + its copy in messages/*.json. */
export const industries = [
  { slug: "real-estate", short: "estate-agent", key: "realEstate", regulated: false },
  { slug: "freelancers", short: "freelancer", key: "freelancers", regulated: false },
  { slug: "lawyers", short: "lawyer", key: "lawyers", regulated: true },
  { slug: "therapists", short: "therapist", key: "therapists", regulated: true },
  { slug: "coaches", short: "coach", key: "coaches", regulated: false },
  { slug: "consultants", short: "consultant", key: "consultants", regulated: false },
  { slug: "local-businesses", short: "local-business", key: "localBusinesses", regulated: false },
  { slug: "solo-founders", short: "solo-founder", key: "soloFounders", regulated: false },
] as const;

export type IndustryKey = (typeof industries)[number]["key"];
export type IndustrySlug = (typeof industries)[number]["slug"];

/** Products under the One-Person AI umbrella. Only `live` products link to a landing page. */
export const products = [
  { key: "smt", href: "/social-media-team", status: "live", icon: "messages" },
  { key: "marketing", href: null, status: "soon", icon: "megaphone" },
  { key: "video", href: null, status: "soon", icon: "clapperboard" },
  { key: "sales", href: null, status: "soon", icon: "trending" },
] as const;

export const targetMarkets = [
  "US", "GB", "CA", "AU", "IE", "ES", "MX", "AR", "CO", "CL", "DE", "AT", "CH", "PL", "FR", "BE", "OTHER",
] as const;
