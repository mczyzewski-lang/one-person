import { describe, expect, it } from "vitest";
import { commentMatches, normalizeKeyword, rulesOf } from "./automation";
import type { ContentItem, Publication } from "@/lib/store/workspace";

const item = (over: Partial<ContentItem>): ContentItem => ({ id: "a", title: "T", format: "hook", script: "x", language: "pl", status: "readyToRecord", source: "own", createdAt: "", takes: [], ...over });
const pub = (over: Partial<Publication>): Publication => ({ id: "p", itemId: "a", title: "T", description: "", platforms: ["instagram"], scheduledAt: null, createdAt: "", status: "published", requestId: null, jobId: null, results: [], ...over });

describe("comment automations", () => {
  it("normalizes keywords: no accents, upper case, no spaces", () => {
    expect(normalizeKeyword(" zespół ")).toBe("ZESPOL");
    expect(normalizeKeyword("team!")).toBe("TEAM");
  });
  it("matches the keyword only as a whole word", () => {
    expect(commentMatches("Poproszę: Team 🙏", "TEAM")).toBe(true);
    expect(commentMatches("zespół", "ZESPOL")).toBe(true);
    expect(commentMatches("teamwork is great", "TEAM")).toBe(false);
    expect(commentMatches("anything", "a")).toBe(false);
  });
  it("derives the state of a rule from publications", () => {
    const cta = { kind: "comment" as const, keyword: "team", message: "Sent", auto: true };
    expect(rulesOf([item({})], [])).toEqual([]);
    expect(rulesOf([item({ cta })], [])[0].state).toBe("draft");
    expect(rulesOf([item({ cta })], [pub({ results: [{ platform: "instagram", success: true, message: "" }] })])[0].state).toBe("waiting");
    const active = rulesOf([item({ cta })], [pub({ results: [{ platform: "instagram", success: true, message: "", postId: "9" }] })])[0];
    expect(active.state).toBe("active");
    expect(active.posts).toEqual([{ platform: "instagram", postId: "9" }]);
    expect(rulesOf([item({ cta: { ...cta, kind: "dm" } })], [])[0].state).toBe("manual");
  });
});
