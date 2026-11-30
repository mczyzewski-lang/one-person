import type { BlueprintDoc, BlueprintVariant, ResolvedBlueprint, ResolvedNode } from "./types";

/** Minimal translator contract (satisfied by next-intl's `t` for the `blueprint` namespace). */
export interface BlueprintTranslator {
  (key: string, values?: Record<string, string | number>): string;
  raw(key: string): unknown;
}

/**
 * Turns a language-neutral blueprint document into a render-ready, localized
 * model. This is the single entry point for every renderer.
 */
export function resolveBlueprint(doc: BlueprintDoc, t: BlueprintTranslator, variant?: BlueprintVariant): ResolvedBlueprint {
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  const nodes: ResolvedNode[] = doc.order.map((id, i) => {
    const n = byId.get(id);
    if (!n) throw new Error(`Blueprint ${doc.id}: unknown node "${id}" in order`);
    const k = `nodes.${n.i18nKey}`;
    return {
      id, icon: n.icon, step: i + 1, grid: n.grid,
      name: t(`${k}.name`), summary: t(`${k}.summary`), input: t(`${k}.input`), output: t(`${k}.output`),
      example: variant?.examples?.[id] ?? t(`${k}.example`),
      work: t.raw(`${k}.work`) as string[], analyzes: t.raw(`${k}.analyzes`) as string[],
      feeds: t(`${k}.feeds`), feature: t(`${k}.feature`),
    };
  });
  for (const e of doc.edges) {
    if (!byId.has(e.from) || !byId.has(e.to)) throw new Error(`Blueprint ${doc.id}: edge ${e.from}→${e.to} references an unknown node`);
  }
  const labelKeys = ["input", "output", "example", "whatItDoes", "analyzes", "feeds", "inApp", "expand", "collapse", "fullscreen", "exitFullscreen", "selectHint", "loopLabel", "completed"] as const;
  const labels = Object.fromEntries(labelKeys.map((k) => [k, t(k)])) as ResolvedBlueprint["labels"];
  const nextLabels: Record<string, string> = {};
  const stepLabels: Record<string, string> = {};
  nodes.forEach((n, i) => {
    const next = nodes[i + 1];
    if (next) nextLabels[n.id] = t("nextModule", { name: next.name });
    stepLabels[n.id] = t("stepOf", { current: n.step, total: nodes.length });
  });
  return { id: doc.id, title: t("title"), nodes, edges: doc.edges, labels, nextLabels, stepLabels, loopBackLabel: t("loopBack", { name: nodes[0].name }) };
}
