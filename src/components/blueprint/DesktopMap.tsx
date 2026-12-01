"use client";
import type { ResolvedBlueprint } from "@/lib/blueprint/types";
import { blueprintIcons } from "./icons";

const W = 1200;
const H = 520;
const COLS = 4;
const NODE_W = 232;
const NODE_H = 164;
const cx = (col: number) => (W / COLS) * (col + 0.5);
const cy = (row: number) => (row === 0 ? 120 : H - 120);

/**
 * Desktop renderer: the whole system as one loop. Node positions come from the
 * blueprint document's grid; edges are derived from its edge list.
 */
export function DesktopMap({ blueprint, selected, onSelect, visited }: {
  blueprint: ResolvedBlueprint;
  selected: string | null;
  onSelect: (id: string) => void;
  visited?: Set<string>;
}) {
  const pos = new Map(blueprint.nodes.map((n) => [n.id, { x: cx(n.grid.col), y: cy(n.grid.row) }]));
  // One continuous path through all edges, used for the travelling signal dots.
  const loop = blueprint.edges
    .map((e, i) => {
      const a = pos.get(e.from)!;
      const b = pos.get(e.to)!;
      return `${i === 0 ? `M${a.x} ${a.y}` : ""} L${b.x} ${b.y}`;
    })
    .join("");
  return (
    <div className="relative w-full" style={{ aspectRatio: `${W} / ${H}` }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full" aria-hidden="true">
        {blueprint.edges.map((e) => {
          const a = pos.get(e.from)!;
          const b = pos.get(e.to)!;
          const feedback = e.kind === "feedback";
          return (
            <line
              key={`${e.from}-${e.to}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke={feedback ? "var(--accent-warm)" : "var(--brand)"} strokeOpacity={feedback ? 0.9 : 0.55}
              strokeWidth="2.5" strokeDasharray="6 6" strokeLinecap="round" className="animate-flow"
            />
          );
        })}
        {[0, 1, 2, 3].map((i) => (
          <circle key={i} r="5" fill="var(--brand-ink)">
            <animateMotion dur="16s" begin={`${-i * 4}s`} repeatCount="indefinite" path={loop} />
          </circle>
        ))}
      </svg>
      {blueprint.nodes.map((n) => {
        const Icon = blueprintIcons[n.icon];
        const p = pos.get(n.id)!;
        const active = selected === n.id;
        return (
          <button
            key={n.id} type="button" onClick={() => onSelect(n.id)} aria-pressed={active}
            className={`absolute flex -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden items-start gap-1.5 rounded-card border p-[1.2%] text-left transition-[border-color,background-color,box-shadow,transform,opacity] duration-200 ${
              active ? "border-brand bg-surface shadow-card ring-2 ring-brand/25" : "border-line bg-surface hover:border-line-strong hover:shadow-card"
            }`}
            style={{ left: `${(p.x / W) * 100}%`, top: `${(p.y / H) * 100}%`, width: `${(NODE_W / W) * 100}%`, height: `${(NODE_H / H) * 100}%` }}
          >
            <span className="flex w-full items-center gap-2">
              <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${active ? "bg-brand text-on-brand" : "bg-brand-soft text-brand-ink"}`}>
                <Icon size={18} aria-hidden="true" />
              </span>
              <span className="ml-auto font-mono text-xs text-muted">{String(n.step).padStart(2, "0")}{visited?.has(n.id) ? " ✓" : ""}</span>
            </span>
            <span className="text-[clamp(13px,1.25vw,16px)] font-semibold leading-tight">{n.name}</span>
            <span className="line-clamp-2 text-[clamp(11px,1vw,13px)] leading-snug text-muted">{n.summary}</span>
          </button>
        );
      })}
    </div>
  );
}
