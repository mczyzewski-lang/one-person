"use client";
import { useEffect, useRef, useState } from "react";
import { Mic } from "lucide-react";

/**
 * Illustration of the mobile Recording Studio for the landing page.
 * The script overlay is a scripted animation; the front-camera view and the side view show an AI-generated person.
 * `person` swaps the default clips for two stills of the person from that profession's hero photo.
 */
export function PrompterDemo({ script, listening, frontCaption, sideCaption, person, motion = true }: { script: string; listening: string; frontCaption: string; sideCaption: string; person?: string; motion?: boolean }) {
  // Clips of that profession's person when they exist; stills of the same person until then.
  const clip = (view: "front" | "side") => (person ? `/media/prompter/${person}-${view}` : `/media/prompter-${view}`);
  const still = Boolean(person) && !motion;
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
    if (el && b) b.scrollTo({ top: Math.max(0, el.offsetTop), behavior: "smooth" });
  }, [pos]);
  // Some phones stop a muted autoplaying clip after the first pass or when it leaves the screen;
  // restart both clips whenever the demo is visible and whenever one of them ends.
  const stage = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const vids = Array.from(el.querySelectorAll("video"));
    const play = (v: HTMLVideoElement) => { v.muted = true; void v.play().catch(() => {}); };
    const onEnded = (e: Event) => { const v = e.currentTarget as HTMLVideoElement; v.currentTime = 0; play(v); };
    vids.forEach((v) => v.addEventListener("ended", onEnded));
    const io = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) vids.forEach((v) => { if (v.paused) play(v); }); }, { threshold: 0.2 });
    io.observe(el);
    return () => { io.disconnect(); vids.forEach((v) => v.removeEventListener("ended", onEnded)); };
  }, []);
  const video = "absolute inset-0 size-full object-cover";
  return (
    <figure ref={stage} className="mx-auto w-full max-w-[560px]">
      <div className="grid grid-cols-[1.2fr_1fr] items-center sm:grid-cols-[1fr_1.25fr] gap-3 sm:gap-5">
        {/* What the user sees: the script sits right under the camera */}
        <div>
          <div className="relative aspect-[9/18.5] overflow-hidden rounded-[2.2rem] border-[6px] border-[var(--device-bezel)] bg-[var(--device-screen)] shadow-card">
            {still
              // eslint-disable-next-line @next/next/no-img-element -- decorative, fixed-size, already compressed
              ? <img className={`${video} animate-[breathe_7s_ease-in-out_infinite]`} src={`${clip("front")}.jpg`} alt="" loading="lazy" />
              : <video key={clip("front")} className={video} src={`${clip("front")}.mp4`} poster={`${clip("front")}.jpg`} autoPlay muted loop playsInline preload="metadata" aria-hidden="true" />}
            <div className="absolute left-1/2 top-2.5 size-3 -translate-x-1/2 rounded-full bg-black ring-2 ring-white/10" />
            <div className="absolute inset-x-1.5 top-6 rounded-xl bg-black/80 px-2.5 py-2 shadow-lg ring-1 ring-white/15 backdrop-blur-sm">
              <div ref={box} className="relative h-[63px] overflow-hidden text-[15px] font-semibold leading-[21px] sm:h-[75px] sm:text-[18px] sm:leading-[25px]">
                {words.map((w, i) => (
                  <span key={i} ref={(el) => { refs.current[i] = el; }} className={`transition-colors duration-200 ${i < pos ? "text-white/45" : i === pos ? "text-white underline decoration-[var(--prompter-mark)] decoration-2 underline-offset-4" : "text-white"}`}>
                    {w}{" "}
                  </span>
                ))}
              </div>
            </div>
            <div className="absolute inset-x-0 bottom-16 flex justify-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-xs font-medium text-white">
                <Mic size={13} className="animate-pulse-soft text-[var(--prompter-mark)]" aria-hidden="true" />{listening}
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
            {still
              // eslint-disable-next-line @next/next/no-img-element -- decorative, fixed-size, already compressed
              ? <img className={video} src={`${clip("side")}.jpg`} alt="" loading="lazy" />
              : <video key={clip("side")} className={video} src={`${clip("side")}.mp4`} poster={`${clip("side")}.jpg`} autoPlay muted loop playsInline preload="metadata" aria-hidden="true" />}
          </div>
          <p className="mt-2 text-center text-sm font-medium">{sideCaption}</p>
        </div>
      </div>
    </figure>
  );
}
