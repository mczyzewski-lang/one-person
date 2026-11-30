import "server-only";
import { assertPublic } from "./site";

/**
 * Real screenshot of a customer's website, taken with a headless Chromium
 * that ships inside the app (@sparticuz/chromium + puppeteer-core).
 *
 * Safety: the URL comes from a user, and a page can load anything. Every
 * request the page makes (documents, redirects, images, scripts, XHR) is
 * checked with the same public-address guard as the HTML fetch, so the browser
 * cannot be used to reach internal services. One capture at a time, hard time
 * limit, browser closed after every capture.
 *
 * If Chromium cannot start on the host, `captureScreenshot` returns null and
 * the UI falls back to the site's share image. Set SCREENSHOTS=0 to turn it off.
 */
type Allow = (url: URL) => Promise<boolean>;
const defaultAllow: Allow = (u) => assertPublic(u).then(() => true, () => false);

let busy = false;
export interface SiteBrand { primary: string | null; accent: string | null; font: "sans" | "serif" | "mono" }
const g = globalThis as unknown as { __opShots?: Map<string, { at: number; data: Buffer }>; __opBrands?: Map<string, SiteBrand> };

/** Brand colours and font family read from the rendered page during the last capture of this URL. */
export function brandFor(target: URL): SiteBrand | null {
  return g.__opBrands?.get(target.toString()) ?? null;
}

/**
 * Runs inside the page: weighs the colours actually used on buttons, links,
 * headings, the header and logos (greys are ignored) and reads the body font.
 */
function readBrand(): SiteBrand {
  const score = new Map<string, number>();
  const add = (c: string, w: number) => {
    const m = c.match(/rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/);
    if (!m || (m[4] !== undefined && Number(m[4]) < 0.5)) return;
    const [r, gg, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const max = Math.max(r, gg, b), min = Math.min(r, gg, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    if (sat < 0.3 || max < 50) return;
    const key = [r, gg, b].map((v) => Math.min(255, Math.round(v / 8) * 8)).join(",");
    score.set(key, (score.get(key) ?? 0) + w * (0.5 + sat));
  };
  for (const el of Array.from(document.querySelectorAll("a,button,[class*=btn],[class*=button],[class*=cta],header,nav,h1,h2,h3,[class*=logo]")).slice(0, 1500)) {
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || r.top > 3000) continue;
    const s = getComputedStyle(el);
    add(s.backgroundColor, 2 + Math.min(r.width * r.height, 40000) / 10000);
    add(s.color, 1);
    add(s.borderTopColor, 0.3);
  }
  const hue = (k: string) => { const [r, gg, b] = k.split(",").map(Number); const max = Math.max(r, gg, b), min = Math.min(r, gg, b), d = max - min || 1; return (max === r ? ((gg - b) / d) % 6 : max === gg ? (b - r) / d + 2 : (r - gg) / d + 4) * 60; };
  const hex = (k: string) => "#" + k.split(",").map((v) => Number(v).toString(16).padStart(2, "0")).join("");
  const ranked = [...score.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const primary = ranked[0] ?? null;
  const accent = primary ? ranked.find((k) => { const d = Math.abs(hue(k) - hue(primary)) % 360; return Math.min(d, 360 - d) > 35; }) ?? null : null;
  const family = getComputedStyle(document.body).fontFamily.toLowerCase();
  const first = family.split(",")[0];
  const font = /mono|courier/.test(first) ? "mono" : /serif/.test(first) && !/sans/.test(first) || /georgia|times|garamond|playfair|merriweather|lora/.test(first) ? "serif" : "sans";
  return { primary: primary ? hex(primary) : null, accent: accent ? hex(accent) : null, font };
}

export async function captureScreenshot(target: URL, opts: { allow?: Allow; acceptLanguage?: string } = {}): Promise<Buffer | null> {
  if (process.env.SCREENSHOTS === "0") return null;
  const cache = (g.__opShots ??= new Map());
  const hit = cache.get(target.toString());
  if (hit && Date.now() - hit.at < 600_000) return hit.data;
  const allow = opts.allow ?? defaultAllow;
  if (!(await allow(target))) return null;
  if (busy) return null; // never run several browsers at once on a small server
  busy = true;
  let browser: { close(): Promise<void> } | null = null;
  const work = (async () => {
    // The package unpacks its own system libraries only when it believes it runs on
    // Amazon Linux; they are compatible with common Debian/Ubuntu images, so opt in.
    process.env.AWS_LAMBDA_JS_RUNTIME ??= "nodejs22.x";
    const [{ default: chromium }, { default: puppeteer }] = await Promise.all([import("@sparticuz/chromium"), import("puppeteer-core")]);
    const b = await puppeteer.launch({ args: [...chromium.args, "--hide-scrollbars"], executablePath: await chromium.executablePath(), headless: "shell" });
    browser = b;
    const page = await b.newPage();
    await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await page.setExtraHTTPHeaders({ "Accept-Language": opts.acceptLanguage ?? "en" });
    page.on("dialog", (d) => void d.dismiss().catch(() => {}));
    const verdicts = new Map<string, Promise<boolean>>();
    await page.setRequestInterception(true);
    page.on("request", (req) => {
      void (async () => {
        try {
          const raw = req.url();
          if (raw.startsWith("data:") || raw.startsWith("blob:")) return await req.continue();
          const u = new URL(raw);
          if (req.resourceType() === "media") return await req.abort();
          let ok = verdicts.get(u.origin);
          if (!ok) { ok = allow(u); verdicts.set(u.origin, ok); }
          return (await ok) ? await req.continue() : await req.abort("blockedbyclient");
        } catch { await req.abort().catch(() => {}); }
      })();
    });
    // A slow third-party script must not cost us the picture: on timeout, capture what is there.
    await page.goto(target.toString(), { waitUntil: "networkidle2", timeout: 12_000 }).catch(() => {});
    await new Promise((r) => setTimeout(r, 400));
    const shot = await page.screenshot({ type: "jpeg", quality: 72, clip: { x: 0, y: 0, width: 1280, height: 800 } });
    const brand = await page.evaluate(readBrand).catch(() => null);
    if (brand) (g.__opBrands ??= new Map()).set(target.toString(), brand);
    return Buffer.from(shot);
  })();
  try {
    const data = await Promise.race([work, new Promise<null>((r) => setTimeout(() => r(null), 22_000))]);
    if (data) {
      if (cache.size > 30) cache.clear();
      cache.set(target.toString(), { at: Date.now(), data });
    }
    return data;
  } catch (e) {
    console.warn("[screenshot] failed:", (e as Error).message?.slice(0, 200));
    return null;
  } finally {
    busy = false;
    void work.catch(() => {});
    await (browser as { close(): Promise<void> } | null)?.close().catch(() => {});
  }
}
