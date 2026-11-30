import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { IntlMessageFormat } from "intl-messageformat";

const locales = ["en", "es", "de", "pl", "fr"];
const load = (dir: string, l: string) => JSON.parse(fs.readFileSync(path.join(__dirname, "..", dir, `${l}.json`), "utf8"));

function shape(v: unknown, p = ""): string[] {
  if (Array.isArray(v)) return [`${p}[${v.length}]`, ...v.flatMap((x, i) => shape(x, `${p}.${i}`))];
  if (v && typeof v === "object") return Object.entries(v).flatMap(([k, x]) => shape(x, p ? `${p}.${k}` : k));
  return [p];
}
function strings(v: unknown, p = ""): [string, string][] {
  if (typeof v === "string") return [[p, v]];
  if (v && typeof v === "object") return Object.entries(v).flatMap(([k, x]) => strings(x, p ? `${p}.${k}` : k));
  return [];
}
const vars = (s: string) => [...new Set([...s.matchAll(/\{(\w+)\s*[,}]/g)].map((m) => m[1]))].sort().join(",");

describe("translations", () => {
  for (const dir of ["messages", "src/content/samples"]) {
    const en = load(dir, "en");
    for (const l of locales.slice(1)) {
      it(`${dir}/${l}.json has the same keys as en`, () => {
        expect(shape(load(dir, l)).sort()).toEqual(shape(en).sort());
      });
    }
  }
  for (const l of locales) {
    it(`messages/${l}.json: every string is valid ICU and keeps the source placeholders`, () => {
      const en = new Map(strings(load("messages", "en")));
      for (const [key, value] of strings(load("messages", l))) {
        expect(() => new IntlMessageFormat(value, l), `${l}:${key}`).not.toThrow();
        expect(vars(value), `${l}:${key}`).toBe(vars(en.get(key)!));
      }
    });
  }
});
