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
const g = globalThis as unknown as { __opShots?: Map<string, { at: number; data: Buffer }> };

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
