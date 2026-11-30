import type { ResolvedBlueprint } from "@/lib/blueprint/types";
import { blueprintIcons } from "./icons";

/** Static, non-interactive preview of a blueprint (home card, hero). Server-renderable. */
export function BlueprintMini({ blueprint, label }: { blueprint: ResolvedBlueprint; label: string }) {
  const cols = 4;
  return (
    <div role="img" aria-label={label} className="relative rounded-2xl border border-line bg-subtle bg-blueprint-grid p-3 sm:p-4">
      <svg viewBox="0 0 400 200" className="absolute inset-0 size-full p-3 sm:p-4" preserveAspectRatio="none" aria-hidden="true">
        <rect x="50" y="50" width="300" height="100" rx="4" fill="none" stroke="var(--brand)" strokeOpacity="0.55" strokeWidth="2" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" className="animate-flow" />
      </svg>
      <div className="relative grid grid-cols-4 gap-x-2 gap-y-5 sm:gap-x-3 sm:gap-y-6">
        {[0, 1].flatMap((row) =>
          Array.from({ length: cols }, (_, col) => {
            const n = blueprint.nodes.find((x) => x.grid.row === row && x.grid.col === col)!;
            const Icon = blueprintIcons[n.icon];
            return (
              <div key={n.id} className="flex min-w-0 flex-col items-center gap-1.5 rounded-xl border border-line bg-surface px-1 py-2.5 text-center sm:py-3">
                <span className="grid size-8 place-items-center rounded-lg bg-brand-soft text-brand-ink"><Icon size={16} aria-hidden="true" /></span>
                <span className="w-full break-words text-[10.5px] font-medium leading-tight sm:text-xs" style={{ hyphens: "auto" }}>{n.name}</span>
              </div>
            );
          }),
        )}
      </div>
    </div>
  );
}
