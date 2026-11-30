# Blueprint Engine

One data model, many renderers. A blueprint is never hand-built in a page.

## Data model (`src/lib/blueprint/types.ts`)
```ts
BlueprintDoc   { id, version, product, order: string[], nodes: BlueprintNode[], edges: BlueprintEdge[] }
BlueprintNode  { id, icon, i18nKey, grid: { col, row } }
BlueprintEdge  { from, to, kind: "flow" | "feedback" }
BlueprintVariant { id, examples?: Record<nodeId, string> }   // industry / personalized overrides
```
The document is language-neutral JSON. Text lives in `messages/<locale>.json` under
`blueprint.nodes.<i18nKey>`: `name, summary, input, output, example, work[], analyzes[], feeds, feature`.

`resolveBlueprint(doc, t, variant?)` → `ResolvedBlueprint`: ordered, localized nodes plus all UI labels.
It validates that `order` and `edges` reference existing nodes. **Every renderer takes only a
`ResolvedBlueprint`.**

## Current blueprint
`social-media-team`: Niche Intelligence → Content Strategy → Scriptwriting → Smart Recording Studio →
AI Video Editing → Publishing → Community Management → Performance Intelligence → (feedback) Niche
Intelligence.

## Renderers
| Renderer | File | Status |
|---|---|---|
| Desktop interactive map (loop, animated flows, travelling signals, detail panel) | `DesktopMap.tsx` + `BlueprintExplorer.tsx` | ✅ |
| Mobile vertical flow (expandable modules, "Next" step, loop-back, large targets) | `BlueprintExplorer.tsx` | ✅ |
| Full diagram on mobile (pannable sheet) | `BlueprintExplorer.tsx` | ✅ |
| Static preview (home card, hero) | `BlueprintMini.tsx` | ✅ |
| Industry variants (examples swapped per industry) | variant in `[industry]/page.tsx` | ✅ |
| Personalized blueprint (from the user's business) | variant produced in onboarding | ⬜ |
| Static graphic / PDF | — | ⬜ |
| Animated video 9:16 and 16:9 in five languages (Remotion) | — | ⬜ |

The blueprint page is public and ungated. Registration is only asked for personalization.

## Adding things
- **A language:** add the locale to `src/i18n/routing.ts` and a `messages/<locale>.json`.
- **An industry variant:** add the industry to `src/lib/config/site.ts` and its copy to
  `messages/*.json → industries.<key>`.
- **A new blueprint (e.g. Marketing Team):** add a `BlueprintDoc` to `blueprints`, its strings under a
  namespace, and render with `getResolvedBlueprint(locale, id)`.
- **Zoom/pan or auto-layout:** swap `DesktopMap` for a React Flow / ELK renderer; the model is unchanged.

## Video engine plan (Phase 5)
A Remotion composition takes `{ resolvedBlueprint, headline, cta, format: "9:16" | "16:9", creativeId }`:
big headline → full diagram → zoom into each node in `order` → loop closes → CTA with the localized
landing URL (`/<locale>/social-media-team?cid=<creativeId>`). Five language versions render from one
project by resolving the same document with five translators. Rendering runs on dedicated workers.

## Production storage
`blueprints`, `blueprint_localizations` (per locale and variant) and `marketing_creatives` tables let an
admin edit blueprints and marketing copy without a deploy. Until then the files in the repo are the source.

## Analytics
`Blueprint Opened`, `Blueprint Module Expanded {module}`, `Blueprint Completed` (all eight viewed).
