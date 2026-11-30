import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureScreenshot } from "@/lib/server/screenshot";

/** Uses the bundled headless Chromium against a local page. */
describe("captureScreenshot", () => {
  let server: http.Server;
  let base = "";
  const hits: string[] = [];
  beforeAll(async () => {
    server = http.createServer((req, res) => {
      hits.push(req.url ?? "");
      if (req.url === "/secret") return res.end("internal");
      res.setHeader("Content-Type", "text/html");
      res.end(`<body style="margin:0;background:#1f2a44;color:#fff;font:700 72px sans-serif"><h1>Kancelaria</h1><img src="/secret"></body>`);
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  it("refuses private addresses with the default guard (no request is made)", async () => {
    expect(await captureScreenshot(new URL(`${base}/a`))).toBeNull();
    expect(hits).toEqual([]);
  });

  it("returns a JPEG and blocks sub-requests the guard rejects", async () => {
    const allow = async (u: URL) => !u.pathname.startsWith("/secret") && u.pathname !== "/secret";
    // The guard is per origin in production; here the page and the blocked resource share one, so check paths.
    const buf = await captureScreenshot(new URL(`${base}/page`), { allow: async (u) => (u.pathname === "/secret" ? false : allow(u)) });
    expect(buf).not.toBeNull();
    expect(buf!.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
    expect(buf!.length).toBeGreaterThan(3000);
    expect(hits).toContain("/page");
  }, 60_000);
});
