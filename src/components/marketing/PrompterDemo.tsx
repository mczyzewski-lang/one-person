"use client";
import { useEffect, useRef, useState } from "react";
import { Mic } from "lucide-react";

/**
 * Illustration of the mobile Recording Studio for the landing page.
 * It is a scripted animation (irregular pace with pauses), clearly labelled as
 * an illustration — not a recording of the live product.
 */
export function PrompterDemo({ script, label, listening }: { script: string; label: string; listening: string }) {
  const words = script.split(/\s+/);
  const [pos, setPos] = useState(0);
  const refs = useRef<(HTMLSpanElement | null)[]>([]);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let i = 0;
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      i = i >= words.length - 1 ? 0 : i + 1;
      setPos(i);
      const w = words[i];
      // Natural pace: longer after sentence ends, sometimes a real pause.
      const delay = /[.!?]$/.test(w) ? 900 : /,$/.test(w) ? 480 : 200 + (w.length % 4) * 60;
      timer = setTimeout(step, i === 0 ? 1500 : delay);
    };
    timer = setTimeout(step, 800);
    return () => clearTimeout(timer);
  }, [words.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = refs.current[pos];
    const b = box.current;
    if (el && b) b.scrollTo({ top: Math.max(0, el.offsetTop - 34), behavior: "smooth" });
  }, [pos]);
  return (
    <figure className="mx-auto w-full max-w-[300px]">
      <div className="relative aspect-[9/18.5] overflow-hidden rounded-[2.6rem] border-[6px] border-[#1b1b2a] bg-[#0d0d16] shadow-card">
        {/* camera preview stand-in */}
        <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_30%,#3b2a7a_0%,#17142b_55%,#0d0d16_100%)]" />
        <div className="absolute left-1/2 top-[38%] size-24 -translate-x-1/2 rounded-full bg-white/10" />
        <div className="absolute left-1/2 top-[52%] h-44 w-48 -translate-x-1/2 rounded-t-[5rem] bg-white/10" />
        <div className="absolute left-1/2 top-2.5 size-3 -translate-x-1/2 rounded-full bg-black ring-2 ring-white/10" />
        {/* prompter overlay, right under the camera */}
        <div className="absolute inset-x-3 top-8 rounded-2xl bg-black/55 p-3 backdrop-blur-sm">
          <div ref={box} className="h-[108px] overflow-hidden text-[17px] font-semibold leading-[1.45]">
            {words.map((w, i) => (
              <span key={i} ref={(el) => { refs.current[i] = el; }} className={`transition-colors duration-200 ${i < pos ? "text-white/35" : i === pos ? "text-white" : "text-white/80"}`}>
                {w}{" "}
              </span>
            ))}
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-20 flex justify-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-black/50 px-3 py-1 text-xs font-medium text-white">
            <Mic size={13} className="animate-pulse-soft text-[#a990ff]" aria-hidden="true" />{listening}
          </span>
        </div>
        <div className="absolute bottom-5 left-1/2 grid size-14 -translate-x-1/2 place-items-center rounded-full border-4 border-white">
          <span className="size-5 rounded-md bg-red-500" />
        </div>
      </div>
      <figcaption className="mt-3 text-center text-sm text-muted">{label}</figcaption>
    </figure>
  );
}
