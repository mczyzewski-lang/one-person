import type { ResolvedBlueprint } from "@/lib/blueprint/types";
import { blueprintIcons } from "./icons";

/**
 * Static, non-interactive preview of a blueprint (home card, hero). Server-renderable.
 * Phones get a 2-column loop with readable labels (down the left, back up the
 * right); wider screens get the 4×2 loop used by the desktop map.
 */
export function BlueprintMini({ blueprint, label }: { blueprint: ResolvedBlueprint; label: string }) {
  const n = blueprint.nodes;
  const half = Math.ceil(n.length / 2);
  // Mobile order: rows of [left, right] where left runs 1→4 and right runs 8→5.
  const mobile = Array.from({ length: half }, (_, r) => [n[r], n[n.length - 1 - r]]).flat();
  const wide = [0, 1].flatMap((row) => Array.from({ length: 4 }, (_, col) => n.find((x) => x.grid.row === row && x.grid.col === col)!));
  const loop = (
    <svg viewBox="0 0 100 100" className="absolute inset-0 size-full p-3 sm:p-4" preserveAspectRatio="none" aria-hidden="true">
      <rect x="14" y="14" width="72" height="72" fill="none" stroke="var(--brand)" strokeOpacity="0.55" strokeWidth="2" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" className="animate-flow" />
    </svg>
  );
  return (
    <div role="img" aria-label={label} className="relative rounded-2xl border border-line bg-subtle bg-blueprint-grid p-3 sm:p-4">
      {loop}
      <div className="relative grid grid-cols-2 gap-x-3 gap-y-2 sm:hidden">
        {mobile.map((x) => {
          const Icon = blueprintIcons[x.icon];
          return (
            <div key={x.id} className="flex min-w-0 items-center gap-2 rounded-xl border border-line bg-surface px-2 py-2">
              <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-ink"><Icon size={15} aria-hidden="true" /></span>
              <span className="min-w-0 text-[12.5px] font-medium leading-tight" style={{ hyphens: "auto", overflowWrap: "break-word" }}>{x.name}</span>
            </div>
          );
        })}
      </div>
      {/* The signal: one dot travels the loop without stopping, and each department lights up as it passes. */}
      <div className="loop-track pointer-events-none absolute inset-3 hidden sm:inset-4 sm:block" aria-hidden="true"><span className="loop-dot" /></div>
      <div className="relative hidden grid-cols-4 gap-x-3 gap-y-6 sm:grid">
        {wide.map((x, i) => {
          const Icon = blueprintIcons[x.icon];
          // Place in the loop: along the top row, then back along the bottom row.
          const step = i < 4 ? i : 4 + (7 - i);
          return (
            <div key={x.id} className="loop-tile flex min-w-0 flex-col items-center gap-1.5 rounded-xl border border-line bg-surface px-1 py-3 text-center" style={{ animationDelay: `${step}s` }}>
              <span className="grid size-8 place-items-center rounded-lg bg-brand-soft text-brand-ink"><Icon size={16} aria-hidden="true" /></span>
              <span className="w-full text-xs font-medium leading-tight" style={{ hyphens: "auto", overflowWrap: "break-word" }}>{x.name}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
