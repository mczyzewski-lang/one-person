import { describe, expect, it } from "vitest";
import { assertPublic, extract, fetchSite, isPrivate, normalizeUrl } from "@/lib/server/site";

describe("website fetching guards (SSRF)", () => {
  it("recognizes private, loopback, link-local and metadata addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd12:3456::1", "fe80::1", "::ffff:10.0.0.1"]) {
      expect(isPrivate(ip), ip).toBe(true);
    }
    for (const ip of ["8.8.8.8", "172.32.0.1", "93.184.216.34", "2606:4700::1111"]) expect(isPrivate(ip), ip).toBe(false);
  });

  it("rejects non-http protocols, credentials, odd ports and internal host names", async () => {
    for (const u of ["ftp://example.com", "file:///etc/passwd", "http://user:pw@example.com", "http://example.com:8080", "http://localhost", "http://127.0.0.1", "http://[::1]", "http://db.railway.internal", "http://169.254.169.254/latest/meta-data"]) {
      await expect(assertPublic(new URL(u)), u).rejects.toThrow();
    }
    await expect(fetchSite("http://127.0.0.1:3000/admin")).rejects.toThrow();
    await expect(fetchSite("javascript:alert(1)")).rejects.toThrow();
  });

  it("normalizes user input", () => {
    expect(normalizeUrl("kancelaria.pl")?.toString()).toBe("https://kancelaria.pl/");
    expect(normalizeUrl("  http://example.com/a ")?.toString()).toBe("http://example.com/a");
    expect(normalizeUrl("")).toBeNull();
  });
});

describe("extract", () => {
  const html = `<!doctype html><html><head><title>Kancelaria Nowak &amp; Wsp&oacute;lnicy</title>
    <meta name="description" content="Pomoc prawna dla firm."><meta property="og:image" content="/img/share.jpg">
    <meta name="theme-color" content="#123abc"><style>.x{color:red}</style><script>ignore("me")</script></head>
    <body><h1>Prawo <em>prostym</em> językiem</h1><p>Prowadzimy sprawy cywilne.</p><h2>Oferta</h2>
    <script>var secret = 1;</script><!-- hidden --><div>Umowy i spory.</div></body></html>`;
  const s = extract(html, new URL("https://www.kancelaria.pl/"));
  it("reads title, description, share image, theme color and headings", () => {
    expect(s.title).toContain("Kancelaria Nowak &");
    expect(s.description).toBe("Pomoc prawna dla firm.");
    expect(s.image).toBe("https://www.kancelaria.pl/img/share.jpg");
    expect(s.themeColor).toBe("#123abc");
    expect(s.headings).toEqual(["Prawo prostym językiem", "Oferta"]);
    expect(s.host).toBe("kancelaria.pl");
  });
  it("keeps visible text and drops scripts, styles and comments", () => {
    expect(s.text).toContain("Prowadzimy sprawy cywilne.");
    expect(s.text).toContain("Umowy i spory.");
    expect(s.text).not.toMatch(/secret|ignore\(|color:red|hidden/);
  });
});
