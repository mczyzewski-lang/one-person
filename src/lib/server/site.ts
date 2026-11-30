import "server-only";
import { lookup } from "node:dns/promises";
import net from "node:net";

/**
 * Fetches a customer's public website for analysis.
 * The URL comes from a user, so this is an SSRF surface: only http(s), only
 * public IP addresses (checked on every redirect hop), bounded size and time.
 * The returned text is UNTRUSTED content — it is passed to the model as data only.
 */
export interface SitePreview {
  url: string;
  host: string;
  title: string | null;
  description: string | null;
  image: string | null;
  themeColor: string | null;
  headings: string[];
  text: string;
}

export class SiteFetchError extends Error {}

export function isPrivate(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return isPrivate(v.slice(7));
  return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb");
}

export async function assertPublic(u: URL) {
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new SiteFetchError("protocol");
  if (u.username || u.password) throw new SiteFetchError("credentials");
  if (u.port && !["80", "443"].includes(u.port)) throw new SiteFetchError("port");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (/^(localhost|.*\.(local|internal|lan|home))$/i.test(host)) throw new SiteFetchError("private_host");
  const addrs = net.isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) throw new SiteFetchError("dns");
  if (addrs.some((a) => isPrivate(a.address))) throw new SiteFetchError("private_address");
}

export function normalizeUrl(input: string): URL | null {
  const raw = input.trim();
  if (!raw || raw.length > 300) return null;
  try { return new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { return null; }
}

const decode = (s: string) =>
  s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
const clean = (s: string | undefined | null) => (s ? decode(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim() : "");

function meta(html: string, names: string[]): string | null {
  for (const n of names) {
    const tag = html.match(new RegExp(`<meta[^>]+(?:name|property)=["']${n}["'][^>]*>`, "i"))?.[0];
    const content = tag?.match(/content=["']([^"']*)["']/i)?.[1];
    if (content) return clean(content);
  }
  return null;
}

export function extract(html: string, url: URL): SitePreview {
  const head = html.slice(0, 200_000);
  const body = html.replace(/<(script|style|noscript|svg|template|iframe)\b[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ");
  const headings = [...body.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)].map((m) => clean(m[1])).filter((h) => h.length > 2).slice(0, 30);
  const imageRaw = meta(head, ["og:image", "twitter:image"]);
  let image: string | null = null;
  try { if (imageRaw) { const i = new URL(imageRaw, url); if (i.protocol === "https:") image = i.toString(); } } catch {}
  const color = meta(head, ["theme-color"]);
  return {
    url: url.toString(), host: url.hostname.replace(/^www\./, ""),
    title: clean(head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]) || meta(head, ["og:title"]) || null,
    description: meta(head, ["description", "og:description"]),
    image, themeColor: color && /^#[0-9a-f]{6}$/i.test(color) ? color : null,
    headings, text: clean(body.replace(/<\/(p|div|li|h[1-6]|section|br|tr)>/gi, ". ")).slice(0, 12_000),
  };
}

const g = globalThis as unknown as { __opSites?: Map<string, { at: number; data: SitePreview }> };

export async function fetchSite(input: string): Promise<SitePreview> {
  let url = normalizeUrl(input);
  if (!url) throw new SiteFetchError("invalid_url");
  const cache = (g.__opSites ??= new Map());
  const hit = cache.get(url.toString());
  if (hit && Date.now() - hit.at < 300_000) return hit.data;
  const key = url.toString();
  let res: Response | null = null;
  for (let hop = 0; hop < 4; hop++) {
    await assertPublic(url);
    res = await fetch(url, {
      redirect: "manual", signal: AbortSignal.timeout(10_000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; SiteProfileBot/1.0)", Accept: "text/html,application/xhtml+xml", "Accept-Language": "*" },
    }).catch(() => null);
    if (!res) throw new SiteFetchError("unreachable");
    const loc: string | null = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!loc) break;
    url = new URL(loc, url);
    res = null;
  }
  if (!res || !res.ok) throw new SiteFetchError("status");
  if (!/html/i.test(res.headers.get("content-type") ?? "")) throw new SiteFetchError("not_html");
  // Read at most 1.5 MB.
  const reader = res.body?.getReader();
  if (!reader) throw new SiteFetchError("empty");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < 1_500_000) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  reader.cancel().catch(() => {});
  const data = extract(new TextDecoder("utf-8").decode(Buffer.concat(chunks)), url);
  if (cache.size > 200) cache.clear();
  cache.set(key, { at: Date.now(), data });
  return data;
}
