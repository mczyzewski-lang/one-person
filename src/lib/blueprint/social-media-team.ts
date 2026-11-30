import type { BlueprintDoc } from "./types";

/** The One-Person Social Media Team: eight departments in one growth loop. */
export const socialMediaTeamBlueprint: BlueprintDoc = {
  id: "social-media-team",
  version: 1,
  product: "smt",
  order: ["niche", "strategy", "script", "recording", "editing", "publishing", "community", "performance"],
  nodes: [
    { id: "niche", icon: "radar", i18nKey: "niche", grid: { col: 0, row: 0 } },
    { id: "strategy", icon: "lightbulb", i18nKey: "strategy", grid: { col: 1, row: 0 } },
    { id: "script", icon: "pen", i18nKey: "script", grid: { col: 2, row: 0 } },
    { id: "recording", icon: "video", i18nKey: "recording", grid: { col: 3, row: 0 } },
    { id: "editing", icon: "scissors", i18nKey: "editing", grid: { col: 3, row: 1 } },
    { id: "publishing", icon: "send", i18nKey: "publishing", grid: { col: 2, row: 1 } },
    { id: "community", icon: "messages", i18nKey: "community", grid: { col: 1, row: 1 } },
    { id: "performance", icon: "chart", i18nKey: "performance", grid: { col: 0, row: 1 } },
  ],
  edges: [
    { from: "niche", to: "strategy", kind: "flow" },
    { from: "strategy", to: "script", kind: "flow" },
    { from: "script", to: "recording", kind: "flow" },
    { from: "recording", to: "editing", kind: "flow" },
    { from: "editing", to: "publishing", kind: "flow" },
    { from: "publishing", to: "community", kind: "flow" },
    { from: "community", to: "performance", kind: "flow" },
    { from: "performance", to: "niche", kind: "feedback" },
  ],
};

export const blueprints: Record<string, BlueprintDoc> = {
  [socialMediaTeamBlueprint.id]: socialMediaTeamBlueprint,
};
