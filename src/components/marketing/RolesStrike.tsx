"use client";
import { useEffect, useRef, useState } from "react";

/**
 * The eight jobs of a social media team, crossed out one after another once the
 * section scrolls into view, while the "people to hire" counter runs down to 0.
 */
export function RolesStrike({ roles, you, counter }: { roles: string[]; you: string; counter: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [struck, setStruck] = useState(0);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setStruck(roles.length); return; }
      timer = setInterval(() => setStruck((n) => { if (n + 1 >= roles.length) clearInterval(timer); return Math.min(roles.length, n + 1); }), 850);
    }, { threshold: 0.5 });
    io.observe(el);
    return () => { io.disconnect(); clearInterval(timer); };
  }, [roles.length]);
  const left = roles.length - struck;
  return (
    <div ref={root}>
      <ul className="mt-8 flex flex-wrap justify-center gap-2.5 sm:gap-3">
        {roles.map((r, i) => {
          const done = i < struck;
          return (
            <li key={r} className={`relative rounded-full border px-4 py-2.5 text-lg font-medium transition-colors duration-700 sm:px-5 sm:text-xl ${done ? "border-line bg-surface text-ink/75" : "border-line-strong bg-surface text-ink"}`}>
              {r}
              <span aria-hidden="true" className={`absolute inset-x-3 top-1/2 h-[2px] origin-left rounded-full bg-danger transition-transform duration-700 ease-out ${done ? "scale-x-100" : "scale-x-0"}`} />
            </li>
          );
        })}
      </ul>
      <div className={`mx-auto mt-8 flex w-fit items-center gap-3 rounded-full bg-grad-brand py-2 pl-2 pr-6 text-white transition-transform duration-500 ${left === 0 ? "scale-105" : ""}`}>
        <span className="grid size-12 place-items-center rounded-full bg-white/20 text-[15px] font-bold">{you}</span>
        <span className="text-lg font-semibold tabular-nums sm:text-xl" aria-live="off">{counter.includes("0") ? counter.replace("0", String(left)) : counter}</span>
      </div>
    </div>
  );
}
