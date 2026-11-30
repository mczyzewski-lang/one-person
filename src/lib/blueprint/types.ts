/**
 * Blueprint Engine — shared data model.
 *
 * A blueprint is plain JSON-serializable data. Every renderer (desktop map,
 * mobile flow, static graphic, PDF, Remotion video in 9:16 / 16:9) consumes
 * the same `ResolvedBlueprint`; none of them hardcodes a specific diagram.
 * Text is never stored in the document: nodes reference message keys, so one
 * document renders in every language. See docs/BLUEPRINT_ENGINE.md.
 */
export type BlueprintIcon =
  | "radar" | "lightbulb" | "pen" | "video" | "scissors" | "send" | "messages" | "chart";

export interface BlueprintNode {
  id: string;
  icon: BlueprintIcon;
  /** Namespace (relative to `blueprint.nodes`) holding this node's localized copy. */
  i18nKey: string;
  /** Position on the 4×2 desktop grid; the loop runs clockwise. */
  grid: { col: number; row: number };
}

export interface BlueprintEdge {
  from: string;
  to: string;
  /** `feedback` edges close the loop and are drawn differently. */
  kind: "flow" | "feedback";
}

export interface BlueprintDoc {
  id: string;
  version: number;
  product: string;
  /** Reading order; also the mobile order and the video scene order. */
  order: string[];
  nodes: BlueprintNode[];
  edges: BlueprintEdge[];
}

/** Optional per-variant overrides (industry pages, personalized blueprints). */
export interface BlueprintVariant {
  id: string;
  /** nodeId → replacement example text (already localized). */
  examples?: Record<string, string>;
}

export interface ResolvedNode {
  id: string;
  icon: BlueprintIcon;
  step: number;
  grid: { col: number; row: number };
  name: string;
  summary: string;
  input: string;
  output: string;
  example: string;
  work: string[];
  analyzes: string[];
  feeds: string;
  feature: string;
}

export interface ResolvedBlueprint {
  id: string;
  title: string;
  nodes: ResolvedNode[];
  edges: BlueprintEdge[];
  labels: Record<
    "input" | "output" | "example" | "whatItDoes" | "analyzes" | "feeds" | "inApp" | "expand" | "collapse"
    | "fullscreen" | "exitFullscreen" | "selectHint" | "loopLabel" | "completed",
    string
  >;
  /** Pre-formatted strings that depend on a node name. */
  nextLabels: Record<string, string>;
  loopBackLabel: string;
  stepLabels: Record<string, string>;
}
