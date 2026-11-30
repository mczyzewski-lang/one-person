import { describe, expect, it } from "vitest";
import { chunkScript, timeCaptions } from "./render";

const script = "Never buy an apartment before checking these three things. First, look at the plan.";

describe("captions", () => {
  it("chunks by about three words and never across a sentence end", () => {
    const c = chunkScript(script);
    expect(c.map((x) => x.text)).toEqual(["Never buy an", "apartment before checking", "these three things.", "First, look at", "the plan."]);
    expect(c.reduce((n, x) => n + x.words, 0)).toBe(script.split(" ").length);
    expect(c[3].firstWord).toBe(9);
  });
  it("spreads captions evenly inside the trim when there is no timeline", () => {
    const { captions, timed } = timeCaptions(script, [], {}, 2, 12);
    expect(timed).toBe(false);
    expect(captions[0].start).toBe(2);
    expect(captions.at(-1)!.end).toBeCloseTo(12, 5);
    for (let i = 1; i < captions.length; i++) expect(captions[i].start).toBeCloseTo(captions[i - 1].end, 5);
  });
  it("uses the Voice Follow timeline when present and keeps edited text", () => {
    const timeline: [number, number][] = [[500, 0], [900, 2], [1400, 3], [2300, 6], [3100, 8], [5200, 9], [6000, 11], [7000, 13]];
    const { captions, timed } = timeCaptions(script, ["NEVER buy an"], { timeline }, 0, 8);
    expect(timed).toBe(true);
    expect(captions[0]).toMatchObject({ text: "NEVER buy an", start: 0.5, end: 1.4 });
    expect(captions[3].start).toBe(5.2); // the pause before "First," is respected
    expect(captions[2].end).toBeLessThanOrEqual(captions[3].start);
  });
});

import { zoomAt } from "./render";
describe("zoomAt", () => {
  const zooms = [{ id: "z", start: 2, end: 4, from: 1, to: 1.2 }];
  it("is 1 outside any zoom clip", () => { expect(zoomAt(zooms, 1)).toBe(1); expect(zoomAt(undefined, 3)).toBe(1); expect(zoomAt(zooms, 4)).toBe(1); });
  it("eases from the start scale to the end scale", () => { expect(zoomAt(zooms, 2)).toBe(1); expect(zoomAt(zooms, 3)).toBeCloseTo(1.1); expect(zoomAt(zooms, 3.999)).toBeCloseTo(1.2, 2); });
});
