"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Brain, RefreshCw } from "lucide-react";
import type { BlueprintIcon } from "@/lib/blueprint/types";
import { blueprintIcons } from "@/components/blueprint/icons";

export interface FlowStep { id: string; icon: BlueprintIcon; name: string; summary: string; output: string }

const TOP = 72; // below the sticky site header
const LEAD = 180; // scroll that passes with the first column resting in place, before the row starts moving
const HOLD = 260; // extra scroll at the end, so the loop panel is seen before the page moves on

/**
 * "How it works" as a pinned, horizontal walk through the eight departments:
 * scrolling down moves the columns left, and the last panel shows the brain
 * feeding the results back into step one. Without JavaScript or with reduced
 * motion it is a plain swipeable row.
 */
export function FlowScroller({ title, sub, steps, outputLabel, brain, loopBack, loopNote }: {
  title: string; sub: string; steps: FlowStep[]; outputLabel: string;
  brain: { title: string; effect: string; body: string }; loopBack: string; loopNote: string;
}) {
  const outer = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLOListElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const o = outer.current, p = pin.current, t = track.current;
    if (!o || !p || !t) return;
    let travel = 0;
    let top = TOP;
    let raf = 0;
    const update = () => {
      raf = 0;
      const progress = travel > 0 ? Math.min(1, Math.max(0, (top - o.getBoundingClientRect().top - LEAD) / travel)) : 0;
      t.style.transform = `translate3d(${-progress * travel}px,0,0)`;
      if (bar.current) bar.current.style.transform = `scaleX(${progress})`;
      // The highlighted column is the one under a marker that travels from the first card to the last.
      const view = t.parentElement!.clientWidth;
      const cards = Array.from(t.children) as HTMLElement[];
      const first = cards[0], last = cards[cards.length - 1];
      const from = first.offsetLeft + first.offsetWidth / 2;
      const marker = from + (Math.max(from, view - last.offsetWidth / 2 - first.offsetLeft) - from) * progress + progress * travel;
      let best = 0;
      cards.forEach((c, i) => { if (Math.abs(c.offsetLeft + c.offsetWidth / 2 - marker) < Math.abs(cards[best].offsetLeft + cards[best].offsetWidth / 2 - marker)) best = i; });
      setActive(best);
    };
    const measure = () => {
      // The swipeable fallback may have snapped the row; the pinned row always starts from its left padding.
      t.parentElement!.scrollLeft = 0;
      travel = Math.max(0, t.scrollWidth - t.parentElement!.clientWidth);
      // Pin only when the pinned block fits under the header; otherwise keep the swipeable row.
      const fits = p.offsetHeight <= window.innerHeight - TOP;
      // Wide screens have no sticky bottom bar, so the pinned block sits in the middle of the viewport.
      top = window.innerWidth >= 1024 ? Math.max(TOP, (window.innerHeight - p.offsetHeight) / 2) : TOP;
      p.style.top = `${top}px`;
      setHeight(fits && travel > 0 ? p.offsetHeight + LEAD + travel + HOLD : null);
      if (!fits) { travel = 0; t.style.transform = ""; }
      update();
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    // Phones fire "resize" when the keyboard opens or the address bar hides. Re-measuring then would
    // change the page height under the visitor, so only a change of width counts.
    let width = window.innerWidth;
    const onResize = () => { if (window.innerWidth !== width) { width = window.innerWidth; measure(); } };
    window.addEventListener("resize", onResize);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onResize); cancelAnimationFrame(raf); };
  }, [steps.length]);

  const pinned = height !== null;
  const edge = "px-4 sm:px-6 lg:px-[max(1.5rem,calc((100vw-72rem)/2+1.5rem))]";
  return (
    <section id="how" ref={outer} style={pinned ? { height } : undefined} className="relative bg-bg">
      <div ref={pin} className="sticky pb-8 pt-8 sm:pb-12 sm:pt-12" style={{ top: TOP }}>
        <div className={edge}>
          <h2 className="text-[28px] font-semibold leading-[1.1] sm:text-5xl">{title}</h2>
          <p className="mt-2 max-w-2xl text-base text-muted sm:mt-3 sm:text-xl">{sub}</p>
          <div className="mt-4 h-1 overflow-hidden rounded-full bg-line" aria-hidden="true">
            <span ref={bar} className="block h-full origin-left scale-x-0 rounded-full bg-brand" />
          </div>
        </div>
        <div className={`mt-4 ${pinned ? "overflow-hidden" : "overflow-x-auto"}`} style={{ scrollbarWidth: "none" }}>
          <ol ref={track} className={`flex w-max items-stretch gap-3 will-change-transform ${edge}`}>
            {steps.map((s, i) => {
              const Icon = blueprintIcons[s.icon];
              const on = !pinned || i === active;
              return (
                <li key={s.id} className={`relative flex w-[74vw] max-w-[300px] shrink-0 snap-start flex-col rounded-card border p-5 transition-[border-color,opacity,box-shadow] duration-300 ${on ? "border-brand bg-surface shadow-card" : "border-line bg-surface opacity-70"}`}>
                  <div className="flex items-center justify-between">
                    <span className={`grid size-12 place-items-center rounded-2xl transition-colors duration-300 ${on ? "bg-brand text-on-brand" : "bg-brand-soft text-brand-ink"}`}><Icon size={23} aria-hidden="true" /></span>
                    <span className="font-mono text-sm text-muted">{String(i + 1).padStart(2, "0")}</span>
                  </div>
                  <h3 className="mt-4 text-xl font-semibold leading-tight">{s.name}</h3>
                  <p className="mt-2 flex-1 text-[15px] leading-relaxed text-muted">{s.summary}</p>
                  <p className="mt-4 border-t border-line pt-3 text-[15px] leading-snug">
                    <span className="block text-xs font-semibold uppercase tracking-[0.1em] text-brand-ink">{outputLabel}</span>
                    {s.output}
                  </p>
                  <ArrowRight size={16} aria-hidden="true" className="absolute -right-[15px] top-9 z-10 rounded-full bg-bg text-brand-ink" />
                </li>
              );
            })}
            <li className={`relative flex w-[82vw] max-w-[360px] shrink-0 snap-start flex-col overflow-hidden rounded-card bg-grad-brand p-5 text-white transition-opacity duration-300 ${!pinned || active >= steps.length ? "" : "opacity-80"}`}>
              <div className="flex items-center gap-3">
                <span className="relative grid size-12 shrink-0 place-items-center rounded-2xl bg-white/20">
                  <span className="absolute inset-0 animate-ping rounded-2xl bg-white/25 [animation-duration:2.4s]" aria-hidden="true" />
                  <Brain size={24} aria-hidden="true" className="relative" />
                </span>
                <h3 className="text-xl font-semibold leading-tight">{brain.title}</h3>
              </div>
              <p className="mt-4 text-lg font-semibold leading-snug">{brain.effect}</p>
              <p className="mt-1.5 flex-1 text-[15px] leading-relaxed text-white/85">{brain.body}</p>
              {/* The loop, replayed: each department lights up in turn, round after round. */}
              <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
                {steps.map((s, i) => {
                  const Icon = blueprintIcons[s.icon];
                  return <span key={s.id} className="grid size-7 flex-1 animate-loop-step place-items-center rounded-lg bg-white/15" style={{ animationDelay: `${i * 0.55}s` }}><Icon size={14} /></span>;
                })}
              </div>
              <p className="mt-3 flex items-center gap-2 text-[15px] font-semibold">
                <RefreshCw size={16} aria-hidden="true" className="animate-spin [animation-duration:4.4s]" />{loopBack}
              </p>
              <p className="text-sm text-white/80">{loopNote}</p>
            </li>
          </ol>
        </div>
      </div>
    </section>
  );
}
