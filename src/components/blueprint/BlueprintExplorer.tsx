"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Maximize2, RotateCcw, X } from "lucide-react";
import type { ResolvedBlueprint } from "@/lib/blueprint/types";
import { track } from "@/lib/analytics/events";
import { blueprintIcons } from "./icons";
import { DesktopMap } from "./DesktopMap";
import { NodeDetail } from "./NodeDetail";

/**
 * Interactive blueprint. Renders the desktop map from `lg` up and a dedicated
 * vertical flow on smaller screens — the mobile view is its own design, not a
 * scaled-down map. Both consume the same resolved blueprint.
 */
export function BlueprintExplorer({ blueprint, page = false }: { blueprint: ResolvedBlueprint; page?: boolean }) {
  const [selected, setSelected] = useState<string>(blueprint.nodes[0].id);
  const [open, setOpen] = useState<string | null>(null);
  const [visited, setVisited] = useState<Set<string>>(() => new Set());
  const [fullscreen, setFullscreen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const completedRef = useRef(false);

  useEffect(() => {
    if (page) track("Blueprint Opened", { blueprint: blueprint.id });
  }, [page, blueprint.id]);

  const markVisited = useCallback((id: string) => {
    track("Blueprint Module Expanded", { blueprint: blueprint.id, module: id });
    setVisited((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev).add(id);
      if (next.size === blueprint.nodes.length && !completedRef.current) {
        completedRef.current = true;
        track("Blueprint Completed", { blueprint: blueprint.id });
      }
      return next;
    });
  }, [blueprint.id, blueprint.nodes.length]);

  const select = (id: string) => { setSelected(id); markVisited(id); };

  const toggle = (id: string, scroll = false) => {
    const next = open === id ? null : id;
    setOpen(next);
    if (next) {
      markVisited(next);
      if (scroll) requestAnimationFrame(() => document.getElementById(`bp-${blueprint.id}-${next}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  };

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (fullscreen && !d.open) d.showModal();
    if (!fullscreen && d.open) d.close();
  }, [fullscreen]);

  const current = blueprint.nodes.find((n) => n.id === selected) ?? blueprint.nodes[0];
  const CurrentIcon = blueprintIcons[current.icon];

  return (
    <div>
      {/* Desktop */}
      <div className="hidden lg:block">
        <div className="rounded-card border border-line bg-subtle bg-blueprint-grid p-6">
          <DesktopMap blueprint={blueprint} selected={selected} onSelect={select} visited={visited} />
        </div>
        <div key={current.id} className="mt-5 animate-rise rounded-card border border-line bg-surface p-8" aria-live="polite">
          <div className="mb-6 flex items-center gap-4">
            <span className="grid size-12 place-items-center rounded-2xl bg-brand text-on-brand"><CurrentIcon size={24} aria-hidden="true" /></span>
            <div>
              <p className="font-mono text-xs text-muted">{blueprint.stepLabels[current.id]}</p>
              <h3 className="text-2xl font-semibold">{current.name}</h3>
            </div>
            <p className="ml-auto max-w-md text-right text-muted">{current.summary}</p>
          </div>
          <NodeDetail node={current} labels={blueprint.labels} />
        </div>
      </div>

      {/* Mobile and tablet */}
      <div className="lg:hidden">
        <button type="button" onClick={() => setFullscreen(true)} className="mb-5 inline-flex min-h-11 items-center gap-2 rounded-control border border-line-strong bg-surface px-4 text-[15px] font-medium">
          <Maximize2 size={16} aria-hidden="true" />{blueprint.labels.fullscreen}
        </button>
        <ol className="relative">
          {blueprint.nodes.map((n, i) => {
            const Icon = blueprintIcons[n.icon];
            const isOpen = open === n.id;
            const last = i === blueprint.nodes.length - 1;
            return (
              <li key={n.id} id={`bp-${blueprint.id}-${n.id}`} className="relative scroll-mt-20 pb-4 pl-[60px]">
                {/* rail */}
                <svg className="absolute left-[21px] top-12 h-[calc(100%-44px)] w-1 overflow-visible" aria-hidden="true">
                  <line x1="2" y1="0" x2="2" y2="100%" stroke={last ? "var(--accent-warm)" : "var(--brand)"} strokeOpacity="0.6" strokeWidth="2.5" strokeDasharray="6 6" strokeLinecap="round" className="animate-flow" />
                </svg>
                <span className={`absolute left-0 top-1 grid size-11 place-items-center rounded-2xl ${isOpen || visited.has(n.id) ? "bg-brand text-on-brand" : "bg-brand-soft text-brand-ink"}`}>
                  <Icon size={20} aria-hidden="true" />
                </span>
                <div className={`rounded-card border bg-surface transition-shadow ${isOpen ? "border-brand shadow-card" : "border-line"}`}>
                  <button type="button" onClick={() => toggle(n.id)} aria-expanded={isOpen} aria-controls={`bp-panel-${blueprint.id}-${n.id}`} className="flex w-full items-start gap-3 p-4 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="block font-mono text-xs text-muted">{blueprint.stepLabels[n.id]}</span>
                      <span className="mt-0.5 block text-lg font-semibold leading-tight">{n.name}</span>
                      <span className="mt-1 block text-[15px] leading-snug text-muted">{n.summary}</span>
                    </span>
                    <ChevronDown size={22} aria-hidden="true" className={`mt-1 shrink-0 text-muted transition-transform ${isOpen ? "rotate-180" : ""}`} />
                    <span className="sr-only">{isOpen ? blueprint.labels.collapse : blueprint.labels.expand}</span>
                  </button>
                  {isOpen && (
                    <div id={`bp-panel-${blueprint.id}-${n.id}`} className="animate-rise border-t border-line p-4">
                      <NodeDetail node={n} labels={blueprint.labels} />
                      {blueprint.nextLabels[n.id] && (
                        <button type="button" onClick={() => toggle(blueprint.nodes[i + 1].id, true)} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-control bg-brand-soft px-4 text-[15px] font-semibold text-brand-ink">
                          {blueprint.nextLabels[n.id]}<ChevronDown size={18} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        <button type="button" onClick={() => toggle(blueprint.nodes[0].id, true)} className="ml-[60px] inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-[15px] font-medium">
          <RotateCcw size={16} className="text-warm" aria-hidden="true" />{blueprint.loopBackLabel}
        </button>
      </div>

      {/* Full diagram on small screens: the desktop map in a pannable sheet */}
      <dialog ref={dialogRef} onClose={() => setFullscreen(false)} className="m-0 h-dvh max-h-none w-screen max-w-none bg-bg p-0 text-ink backdrop:bg-black/60">
        {fullscreen && (
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between border-b border-line px-4 py-2">
              <p className="font-semibold">{blueprint.title}</p>
              <button type="button" onClick={() => setFullscreen(false)} aria-label={blueprint.labels.exitFullscreen} className="grid size-11 place-items-center rounded-control hover:bg-subtle"><X size={22} /></button>
            </div>
            <div className="flex-1 overflow-auto bg-subtle bg-blueprint-grid">
              <div className="min-w-[980px] p-6">
                <DesktopMap blueprint={blueprint} selected={selected} visited={visited} onSelect={(id) => { select(id); setOpen(id); setFullscreen(false); requestAnimationFrame(() => document.getElementById(`bp-${blueprint.id}-${id}`)?.scrollIntoView({ block: "start" })); }} />
              </div>
            </div>
          </div>
        )}
      </dialog>
      {visited.size === blueprint.nodes.length && <p className="sr-only" role="status">{blueprint.labels.completed}</p>}
    </div>
  );
}
