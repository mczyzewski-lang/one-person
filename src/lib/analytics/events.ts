/** Growth funnel events (docs/GROWTH_ANALYTICS.md). Names are stable identifiers. */
export const EVENTS = [
  "Landing Page Viewed", "Product Selected", "Blueprint Opened", "Blueprint Module Expanded",
  "Blueprint Completed", "Video Explainer Started", "Video Explainer Completed", "Trial Started",
  "Email Verified", "Business Profile Completed", "Brand Kit Created", "Social Account Connected",
  "First Research Completed", "First Idea Approved", "First Script Generated", "Recording Studio Opened",
  "Voice Follow Started", "First Video Recorded", "First Video Edited", "First Video Approved",
  "First Video Published", "Trial Converted To Paid", "Waitlist Joined",
] as const;
export type EventName = (typeof EVENTS)[number];

export interface Attribution {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  /** Unique id of the marketing creative (?cid=...). */
  creative_id?: string;
  landing_path?: string;
  landing_locale?: string;
  referrer?: string;
  first_seen_at?: string;
}

export const ATTRIBUTION_PARAMS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "cid"] as const;
const KEY = "op.attribution";

/** First-touch attribution, stored once per browser. */
export function captureAttribution(locale: string): Attribution | null {
  if (typeof window === "undefined") return null;
  try {
    const existing = window.localStorage.getItem(KEY);
    if (existing) return JSON.parse(existing) as Attribution;
    const q = new URLSearchParams(window.location.search);
    const a: Attribution = {
      landing_path: window.location.pathname,
      landing_locale: locale,
      referrer: document.referrer ? new URL(document.referrer).hostname : undefined,
      first_seen_at: new Date().toISOString(),
    };
    for (const p of ATTRIBUTION_PARAMS) {
      const v = q.get(p);
      if (v) a[p === "cid" ? "creative_id" : p] = v.slice(0, 120);
    }
    window.localStorage.setItem(KEY, JSON.stringify(a));
    return a;
  } catch {
    return null;
  }
}

export function getAttribution(): Attribution | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Attribution) : null;
  } catch {
    return null;
  }
}

type Sink = (event: EventName, props: Record<string, unknown>) => void;
let sink: Sink | null = null;
/** Plug a real analytics client (e.g. PostHog) here. Without one, events are a no-op. */
export function setAnalyticsSink(s: Sink) { sink = s; }

export function track(event: EventName, props: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  const payload = { ...getAttribution(), locale: document.documentElement.lang, ...props };
  if (sink) sink(event, payload);
  else if (process.env.NODE_ENV !== "production") console.debug("[analytics]", event, payload);
}
