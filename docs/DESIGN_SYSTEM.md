# Design System

Source of truth in code: `src/app/globals.css` (tokens), `src/components/ui/*`, `src/components/brand/Logo.tsx`.

## Logo
Geometric monogram: digit **1** (left), round **head** (top right), **quarter-circle body** (bottom right).
Traced from the supplied logotype as three SVG shapes on a 320×266 grid in `LogoMark` (the body is wider than the head; equal gaps); `mono` variant uses `currentColor`.
Do not replace it with a generic person icon. Wordmark: "One-Person" in ink, "AI" in muted.

## Color tokens (semantic; light / dark)
| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` | #ffffff | #0a0a12 | page |
| `subtle` | #f7f6fb | #0f0f19 | alternate sections, diagram paper |
| `surface` | #ffffff | #13131d | cards |
| `line` / `line-strong` | #e6e4f0 / #cfcbe0 | #262636 / #3a3a50 | borders |
| `ink` | #12122b | #f4f4fa | text |
| `muted` | #5b5b76 | #a3a3b8 | secondary text |
| `brand` | #5b2ee5 | #6540ee | primary fills |
| `brand-ink` | #5b2ee5 | #a990ff | brand-colored text/icons (contrast-safe) |
| `brand-soft` | #efeafe | #1c1538 | tints |
| `warm` | #f59e6b | same | feedback edge of the loop only |
| `ok` / `warn` / `danger` (+`-soft`) | | | status |

Gradient `--grad-brand` (violet → indigo, from the logo) is reserved for two moments per page at most
(the "after" card and the final CTA) — no decorative gradients elsewhere. No glassmorphism beyond the
sticky header blur and camera overlays.

Theme: follows the system by default; a stored choice sets `data-theme` on `<html>` before paint.

## Typography
Geist Sans (UI + headlines), Geist Mono (step numbers, timers). Headlines: weight 600, tracking −0.025em,
`text-wrap: balance`. Scale: hero 40px mobile → 68–72px desktop; section title 32 → 48px; body 17–20px
marketing, 15–17px app. Minimum text 13px (labels); 12px only inside the phone illustration and nav labels.

## Spacing, radius, elevation
4px grid. Section padding 64px mobile / 96px desktop. Content width 72rem. Radius: 20px cards
(`rounded-card`), 14px controls (`rounded-control`), full for chips. One soft shadow (`shadow-card`),
used on the primary card of a view only.

## Components
`Button`/`ButtonLink` (primary, secondary, ghost, danger; md 44px, lg 52px), `Badge`, `Card`, `Section`,
`SectionHeading`, `Field` + `inputClass`, `Notice`, `EmptyState`, `LanguageSwitcher`, `ThemeToggle`,
`Logo`. Blueprint: `BlueprintExplorer`, `DesktopMap`, `NodeDetail`, `BlueprintMini`.

## Interaction and states
- Touch targets ≥ 44px. Visible focus ring (`:focus-visible`, brand color).
- Hover: border/colour change only; no layout shift.
- Loading: neutral text placeholder; **no fake progress**. Long work shows real job stages.
- Empty: `EmptyState` with one action. Not-yet-available modules say so plainly.
- Error: inline `Field` error text (`role="alert"`), `Notice tone="danger"`, route-level `error.tsx`.
- Labels for mock content: "Demo mode", "Sample content", "Concept preview".

## Motion
CSS only. `rise` (8px, 0.5s) for entering panels, `flow` (moving dashes) for blueprint connections,
`pulse-soft` for live indicators. Everything is disabled under `prefers-reduced-motion`.

## Responsive rules
Mobile-first, designed from 360px. Breakpoints: `sm` 640, `md` 768, `lg` 1024. The blueprint and the
app navigation have *different* mobile designs (vertical flow; bottom navigation), not scaled-down
desktop layouts. Long words may break (`overflow-wrap: anywhere`) so no page scrolls horizontally —
verified at 360 / 390 / 768 / 1440 in all five languages.

## One screen, one goal
Each screen has one dominant action (primary button). Secondary actions are visually quieter.
