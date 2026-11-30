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
  const dark = new Map<string, number>();
  const exact = new Map<string, string>();
  // Colours that show up on almost every site without being its brand: default link blue and social buttons.
  const COMMON = [[24, 119, 242], [37, 211, 102], [255, 0, 0], [29, 161, 242], [10, 102, 194], [225, 48, 108]];
  const parse = (c: string) => { const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/); return !m || (m[4] !== undefined && Number(m[4]) < 0.5) ? null : [Number(m[1]), Number(m[2]), Number(m[3])]; };
  const add = (c: string, w: number) => {
    const rgb = parse(c);
    if (!rgb) return;
    const [r, gg, b] = rgb, max = Math.max(r, gg, b), min = Math.min(r, gg, b), sat = max === 0 ? 0 : (max - min) / max;
    // Near-identical shades share a bucket, but the bucket keeps the first exact colour it saw.
    const bucket = rgb.map((v) => Math.round(v / 8)).join(",");
    const key = exact.get(bucket) ?? rgb.join(",");
    exact.set(bucket, key);
    if (r < 12 && gg < 12 && b > 220) return; // the browser's default link blue is never a brand colour
    if (sat < 0.25 || max < 40) { if (max < 90) dark.set(key, (dark.get(key) ?? 0) + w); return; }
    const common = COMMON.some((x) => Math.abs(x[0] - r) + Math.abs(x[1] - gg) + Math.abs(x[2] - b) < 40);
    score.set(key, (score.get(key) ?? 0) + w * (0.6 + sat) * (common ? 0.15 : 1));
  };
  // 1. What the site itself declares: brand-like CSS variables and the theme colour.
  const probe = document.createElement("span");
  document.body.appendChild(probe);
  const resolve = (value: string) => { probe.style.color = ""; probe.style.color = value; return probe.style.color ? getComputedStyle(probe).color : ""; };
  const rootStyle = getComputedStyle(document.documentElement);
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules).slice(0, 4000)) {
        const st = rule as CSSStyleRule;
        if (!st.selectorText || !/(^|,)\s*(:root|html|body)\s*(,|$)/.test(st.selectorText)) continue;
        for (const name of Array.from(st.style)) {
          if (!name.startsWith("--") || !/(primary|brand|accent|main|theme|cta|button|secondary)/i.test(name) || /(text|foreground|contrast|hover|focus|rgb|shadow|radius|font|size)/i.test(name)) continue;
          const value = rootStyle.getPropertyValue(name).trim();
          if (value) add(resolve(value), /(primary|brand|main|theme)/i.test(name) ? 9 : 5);
        }
      }
    } catch { /* cross-origin stylesheet: not readable */ }
  }
  const theme = document.querySelector('meta[name="theme-color"]')?.getAttribute("content");
  if (theme) add(resolve(theme), 5);
  probe.remove();
  // 2. What the visitor sees: buttons and calls to action count most, then the header, then headings. Plain links count little.
  for (const el of Array.from(document.querySelectorAll("a,button,[class*=btn],[class*=button],[class*=cta],header,nav,h1,h2,h3,[class*=logo] svg *")).slice(0, 1500)) {
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || r.top > 2400 || r.bottom < 0) continue;
    const s = getComputedStyle(el);
    if (s.visibility === "hidden" || s.display === "none" || Number(s.opacity) < 0.3) continue;
    const tagName = el.tagName.toLowerCase();
    const cta = tagName === "button" || /btn|button|cta/i.test(typeof el.className === "string" ? el.className : "");
    const area = Math.min(r.width * r.height, 60000) / 10000;
    add(s.backgroundColor, (cta ? 4 : tagName === "header" || tagName === "nav" ? 3 : 1) + area);
    add(s.color, /^h[1-3]$/.test(tagName) ? 1.5 : cta ? 1 : 0.3);
    if (el instanceof SVGElement) { add(s.fill, 3); add(s.stroke, 1); }
  }
  // 3. The logo, when it can be read (same origin): its dominant colours are the strongest hint there is.
  for (const img of Array.from(document.querySelectorAll<HTMLImageElement>('header img, [class*=logo] img, img[class*=logo], img[alt*=logo i], img[src*=logo i]')).slice(0, 3)) {
    try {
      if (!img.complete || !img.naturalWidth) continue;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 40;
      const ctx = canvas.getContext("2d");
      if (!ctx) continue;
      ctx.drawImage(img, 0, 0, 40, 40);
      const px = ctx.getImageData(0, 0, 40, 40).data;
      for (let i = 0; i < px.length; i += 16) if (px[i + 3] > 200) add(`rgb(${px[i]}, ${px[i + 1]}, ${px[i + 2]})`, 0.06);
    } catch { /* image from another origin: the canvas is not readable */ }
  }
  const rgbOf = (k: string) => k.split(",").map(Number);
  const hue = (k: string) => { const [r, gg, b] = rgbOf(k); const max = Math.max(r, gg, b), min = Math.min(r, gg, b), d = max - min || 1; return (max === r ? ((gg - b) / d) % 6 : max === gg ? (b - r) / d + 2 : (r - gg) / d + 4) * 60; };
  const hex = (rgb: number[]) => "#" + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
  const ranked = [...score.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  // A site that is black, white and grey still has a brand colour: its dark tone.
  const primary = ranked[0] ?? [...dark.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const second = primary ? ranked.find((k) => { const d = Math.abs(hue(k) - hue(primary)) % 360; return k !== primary && Math.min(d, 360 - d) > 35; }) : null;
  // No second colour on the site: use a light tint of the first, so the two always belong together.
  const accent = second ? hex(rgbOf(second)) : primary ? hex(rgbOf(primary).map((v) => v + (255 - v) * 0.62)) : null;
  const family = getComputedStyle(document.body).fontFamily.toLowerCase();
  const first = family.split(",")[0];
  const font = /mono|courier/.test(first) ? "mono" : /serif/.test(first) && !/sans/.test(first) || /georgia|times|garamond|playfair|merriweather|lora/.test(first) ? "serif" : "sans";
  return { primary: primary ? hex(rgbOf(primary)) : null, accent, font };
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
