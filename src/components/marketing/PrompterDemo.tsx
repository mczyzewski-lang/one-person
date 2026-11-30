"use client";
import { useEffect, useRef, useState } from "react";
import { Mic } from "lucide-react";

/**
 * Illustration of the mobile Recording Studio for the landing page.
 * The script overlay is a scripted animation; the two clips (front-camera view
 * and side view) show an AI-generated person and are labelled as an illustration.
 */
export function PrompterDemo({ script, label, listening, frontCaption, sideCaption }: { script: string; label: string; listening: string; frontCaption: string; sideCaption: string }) {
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
    if (el && b) b.scrollTo({ top: Math.max(0, el.offsetTop - 26), behavior: "smooth" });
  }, [pos]);
  const video = "absolute inset-0 size-full object-cover";
  return (
    <figure className="mx-auto w-full max-w-[560px]">
      <div className="grid grid-cols-[1fr_1.25fr] items-center gap-3 sm:gap-5">
        {/* What the user sees: the script sits right under the camera */}
        <div>
          <div className="relative aspect-[9/18.5] overflow-hidden rounded-[2.2rem] border-[6px] border-[#1b1b2a] bg-[#0d0d16] shadow-card">
            {/* FRONT_CLIP: replaced by the vertical front-camera clip once it is rendered */}
            <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_30%,#3b2a7a_0%,#17142b_55%,#0d0d16_100%)]" />
            <div className="absolute left-1/2 top-[38%] size-20 -translate-x-1/2 rounded-full bg-white/10" />
            <div className="absolute left-1/2 top-[52%] h-44 w-40 -translate-x-1/2 rounded-t-[5rem] bg-white/10" />
            <div className="absolute left-1/2 top-2.5 size-3 -translate-x-1/2 rounded-full bg-black ring-2 ring-white/10" />
            <div className="absolute inset-x-2.5 top-7 rounded-2xl bg-black/55 p-2.5 backdrop-blur-sm">
              <div ref={box} className="h-[84px] overflow-hidden text-[14px] font-semibold leading-[1.45] sm:h-[108px] sm:text-[17px]">
                {words.map((w, i) => (
                  <span key={i} ref={(el) => { refs.current[i] = el; }} className={`transition-colors duration-200 ${i < pos ? "text-white/35" : i === pos ? "text-white" : "text-white/80"}`}>
                    {w}{" "}
                  </span>
                ))}
              </div>
            </div>
            <div className="absolute inset-x-0 bottom-16 flex justify-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-xs font-medium text-white">
                <Mic size={13} className="animate-pulse-soft text-[#a990ff]" aria-hidden="true" />{listening}
              </span>
            </div>
            <div className="absolute bottom-4 left-1/2 grid size-11 -translate-x-1/2 place-items-center rounded-full border-[3px] border-white">
              <span className="size-4 rounded bg-red-500" />
            </div>
          </div>
          <p className="mt-2 text-center text-sm font-medium">{frontCaption}</p>
        </div>
        {/* The same moment from the side: phone in hand, eyes at the lens */}
        <div>
          <div className="relative aspect-[4/3] overflow-hidden rounded-card border border-line bg-subtle shadow-card">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={video} src="/media/prompter-side.jpg" alt="" />
          </div>
          <p className="mt-2 text-center text-sm font-medium">{sideCaption}</p>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xs text-muted">{label}</figcaption>
    </figure>
  );
}
