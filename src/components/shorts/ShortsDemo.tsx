"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Brain, Check, Mic, Pause, Play } from "lucide-react";
import type { BlueprintIcon } from "@/lib/blueprint/types";
import { blueprintIcons } from "@/components/blueprint/icons";
import film from "@/lib/shorts/film.json";

export interface DemoNode { id: string; icon: BlueprintIcon; name: string; summary: string; output: string }
export interface DemoClip { id: string; src: string; poster: string }

/** Design tokens of the film (ours, shared by every scene). */
const C = { bg: "#ffffff", ink: "#12122b", muted: "#6b6b80", line: "#dcdcea", brand: "#5b2ee5", soft: "#efeafe", ok: "#1f9d55" };
const W = 1080, H = 1920, NW = 206, NH = 112, GW = 465, GH = 322;
const BRAIN = { x: 540, y: 590 };
/** Group panels of the map; each holds the real departments (by index in the blueprint order). */
const GROUPS = [
  { id: "research", label: "Research", x: 60, y: 700, nodes: [0, 1] },
  { id: "content", label: "Content Studio", x: 555, y: 700, nodes: [2, 3, 4] },
  { id: "publishing", label: "Publishing & Community", x: 60, y: 1046, nodes: [5, 6] },
  { id: "growth", label: "Growth", x: 555, y: 1046, nodes: [7] },
];
const INPUTS = ["Your website", "Your thoughts", "Your results"];
const pos = (i: number) => {
  const g = GROUPS.find((x) => x.nodes.includes(i))!, k = g.nodes.indexOf(i);
  return { x: g.x + 18 + NW / 2 + (k % 2) * (NW + 17), y: g.y + 62 + NH / 2 + Math.floor(k / 2) * (NH + 10) };
};

type Scene = "title" | "teaser" | "overview" | "approve" | "research" | "cut-point" | "content" | "publishing" | "cut-laptop" | "brain" | "cut-typing" | "outro";
type CardId = "site" | "thoughts" | "research" | "script" | "prompter" | "editor" | "calendar" | "comment" | "next";
const BEATS = film.beats as { scene: Scene; text: string; start: number; dur: number }[];
const END = film.end;
const sceneEnd = (i: number) => (i + 1 < BEATS.length ? BEATS[i + 1].start : END);
const beatAt = (t: number) => Math.max(0, BEATS.findLastIndex((b) => t >= b.start - 0.1));

/** What each scene shows. Clips index the b-roll list: gesture, hands on head, typing, pointing, laptop. */
const PLAN: Record<Scene, { group?: string; cards?: CardId[]; clip?: number; clipFor?: number }> = {
  title: {},
  teaser: { cards: ["thoughts", "script", "prompter"] },
  overview: { clip: 0, clipFor: 1.2 },
  approve: { clip: 1, clipFor: 1.5 },
  research: { group: "research", cards: ["site", "thoughts", "research"] },
  "cut-point": { clip: 3 },
  content: { group: "content", cards: ["script", "prompter", "editor"] },
  publishing: { group: "publishing", cards: ["calendar", "comment"] },
  "cut-laptop": { clip: 4 },
  brain: { cards: ["next"] },
  "cut-typing": { clip: 2 },
  outro: {},
};
export const SLOTS = BEATS.flatMap((b, i) => { const p = PLAN[b.scene]; return p.clip === undefined ? [] : [{ from: b.start - 0.1, to: p.clipFor ? b.start - 0.1 + p.clipFor : sceneEnd(i) - 0.1, clip: p.clip }]; });

/** The jobs a social media team is made of; crossed out in the hook. */
const ROLES = ["Strategist", "Researcher", "Scriptwriter", "Video editor", "Designer", "Publisher", "Community manager", "Analyst"];
const SCOPE = ["Research", "Scripts", "Recording", "Editing", "Publishing"];
/** Each module ends on what the owner gets, not on a feature. */
const OUTCOME: Record<string, string> = { research: "You know what to record", content: "Filmed without memorizing", publishing: "Posted when you approve" };
/** Words the captions put in the accent colour. */
const KEY = new Set(["zero", "employees", "approve", "research", "content", "publishing", "teleprompter", "fact", "source", "never", "better", "brain", "TEAM"]);

const ease = (p: number) => { const x = Math.min(1, Math.max(0, p)); return x * x * (3 - 2 * x); };
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

/** Camera for a scene at its local time: position on the map, zoom and tilt of the board. */
function target(i: number, local: number) {
  const b = BEATS[i], p = PLAN[b.scene], span = sceneEnd(i) - b.start;
  if (p.group) { const g = GROUPS.find((x) => x.id === p.group)!; return { x: g.x + GW / 2 + (g.x < 300 ? 40 : -40), y: g.y + GH / 2 - 60, s: 1.75 + 0.06 * (local / span), rx: 16 }; }
  if (b.scene === "overview") return { x: W / 2, y: lerp(560, 1260, local / span), s: 1.5, rx: 26 };
  if (b.scene === "approve") return { x: 330, y: 1400, s: 1.75, rx: 12 };
  if (b.scene === "brain") return { x: W / 2, y: 760, s: 1.45 + 0.05 * (local / span), rx: 14 };
  if (b.scene === "teaser") return { x: W / 2, y: H / 2 + 40, s: 1.04, rx: 10 };
  return { x: W / 2, y: H / 2, s: 1, rx: 0 };
}

/** Captions: one to three words at a time, timed across the beat by text length. */
function captionAt(t: number) {
  const i = beatAt(t), b = BEATS[i];
  if (t < b.start || t > b.start + b.dur + 0.15) return "";
  const chunks: string[] = [];
  let cur: string[] = [];
  for (const w of b.text.split(" ")) { cur.push(w); if (cur.length === 3 || /[.,:?!]$/.test(w)) { chunks.push(cur.join(" ")); cur = []; } }
  if (cur.length) chunks.push(cur.join(" "));
  const total = chunks.reduce((n, c) => n + c.length + 2, 0);
  let acc = 0;
  const at = ((t - b.start) / b.dur) * total;
  for (const c of chunks) { acc += c.length + 2; if (at <= acc) return c; }
  return chunks[chunks.length - 1];
}

const card = "w-[78%] rounded-[14px] border border-[#dcdcea] bg-white p-3 text-left text-[#12122b] shadow-[0_18px_40px_-12px_rgba(18,18,43,0.45)]";
const tag = (tone: "ok" | "brand" | "muted") => `inline-block rounded-full px-1.5 py-0.5 text-[8.5px] font-bold ${tone === "ok" ? "bg-[#e3f6ea] text-[#167a40]" : tone === "brand" ? "bg-[#efeafe] text-[#5b2ee5]" : "bg-[#f0f0f5] text-[#6b6b80]"}`;
const bar = (w: string, tone = "#e6e6ef") => <span className="block h-[5px] rounded-full" style={{ width: w, background: tone }} />;

/** Simplified views of real product screens. The text is sample content, not customer data. */
function UiCard({ id, local }: { id: CardId; local: number }) {
  const head = (label: string) => <p className="mb-2 text-[9px] font-bold uppercase tracking-[0.12em] text-[#6b6b80]">{label}</p>;
  if (id === "site") return (
    <div className={card}>{head("Business profile")}
      <p className="rounded-md bg-[#f4f4f9] px-2 py-1 text-[10px] text-[#6b6b80]">yourbusiness.com</p>
      <div className="mt-2 space-y-1.5">{bar("92%")}{bar("70%")}{bar("84%")}</div>
      <div className="mt-2 flex flex-wrap gap-1">{["Ideal customer", "Tone of voice", "Topics"].map((x) => <span key={x} className={tag("brand")}>{x}</span>)}</div>
    </div>
  );
  if (id === "thoughts") return (
    <div className={card}>{head("Thoughts dump")}
      <div className="flex items-center gap-2.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#e5484d] text-white shadow-[0_0_0_5px_rgba(229,72,77,0.18)]"><Mic size={18} /></span>
        <p className="text-[11px] font-medium leading-snug">Clients keep asking me the same question before they book…</p>
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-[9.5px] text-[#6b6b80]"><span className={tag("brand")}>New</span>saved to your thoughts</p>
    </div>
  );
  if (id === "research") return (
    <div className={card}>{head("Research")}
      {[["What does it cost before the first visit?", "ok", "Fact · source"], ["Three mistakes people make first", "brand", "AI suggestion"], ["How long does it really take?", "ok", "Fact · source"]].map(([q, tone, label]) => (
        <div key={q} className="flex items-center justify-between gap-2 border-t border-[#ececf3] py-1.5 first:border-t-0"><span className="text-[10.5px] font-medium leading-tight">{q}</span><span className={`${tag(tone as "ok")} shrink-0`}>{label}</span></div>
      ))}
    </div>
  );
  if (id === "script") return (
    <div className={card}>{head("Script · hook")}
      <p className="text-[12px] font-bold leading-snug">Don’t book anything before you check these three things.</p>
      <div className="mt-2 space-y-1.5">{bar("96%")}{bar("88%")}{bar("62%")}</div>
      <p className="mt-2"><span className={tag("ok")}>Ready to record</span></p>
    </div>
  );
  if (id === "prompter") {
    const words = "Don’t book anything before you check these three things. First, ask about".split(" "), on = Math.floor(local * 3.2);
    return (
      <div className="flex w-[84%] items-end justify-center gap-2">
        {/* What you see: yourself behind the script, right under the lens */}
        <div className="relative aspect-[9/17] w-[45%] overflow-hidden rounded-[20px] border-[4px] border-[#1b1b2a] bg-[#0d0d16] shadow-[0_18px_40px_-12px_rgba(18,18,43,0.6)]">
          <video data-card-video src="/media/shorts/phone-front.mp4" poster="/media/shorts/phone-front.jpg" muted loop playsInline preload="auto" className="absolute inset-0 size-full object-cover" />
          <span className="absolute left-1/2 top-1.5 size-1.5 -translate-x-1/2 rounded-full bg-black" />
          <p className="absolute inset-x-1.5 top-4 rounded-lg bg-black/75 p-1.5 text-[9.5px] font-semibold leading-[1.35] text-white">{words.map((w, i) => <span key={i} className={i < on ? "text-white/40" : i === on ? "underline decoration-[#a990ff] decoration-2 underline-offset-2" : ""}>{w} </span>)}</p>
          <p className="absolute inset-x-0 bottom-9 flex items-center justify-center gap-1 text-[8.5px] text-white"><span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5"><Mic size={9} className="text-[#a990ff]" />Listening</span></p>
          <span className="absolute bottom-2 left-1/2 grid size-6 -translate-x-1/2 place-items-center rounded-full border-2 border-white"><span className="size-2.5 rounded-sm bg-[#e5484d]" /></span>
        </div>
        {/* The same moment from the side: phone in hand, eyes on the lens */}
        <div className="relative mb-2 aspect-[4/3] w-[34%] overflow-hidden rounded-[10px] border-2 border-white bg-[#0d0d16] shadow-[0_12px_28px_-10px_rgba(18,18,43,0.55)]">
          <video data-card-video src="/media/shorts/phone-side.mp4" poster="/media/shorts/phone-side.jpg" muted loop playsInline preload="auto" className="absolute inset-0 size-full object-cover" />
        </div>
      </div>
    );
  }
  if (id === "editor") return (
    <div className={card}>{head("Editor · timeline")}
      {[["Text", "8%", "34%", "#7c3aed"], ["Captions", "0%", "92%", "#f59e0b"], ["Zooms", "30%", "40%", "#0284c7"], ["Video", "0%", "100%", "#8f7af0"]].map(([l, left, w, c]) => (
        <div key={l} className="mb-1 flex items-center gap-2"><span className="w-11 text-[8.5px] text-[#6b6b80]">{l}</span><span className="relative h-3 flex-1 rounded bg-[#f1f1f6]"><span className="absolute inset-y-0 rounded" style={{ left, width: w, background: c }} /></span></div>
      ))}
    </div>
  );
  if (id === "calendar") return (
    <div className={card}>{head("Publish")}
      <div className="flex flex-wrap gap-1">{["TikTok", "Instagram", "YouTube"].map((x) => <span key={x} className="inline-flex items-center gap-1 rounded-full border border-[#5b2ee5] bg-[#efeafe] px-2 py-0.5 text-[9.5px] font-semibold text-[#5b2ee5]"><Check size={9} />{x}</span>)}</div>
      <p className="mt-2 rounded-md bg-[#f4f4f9] px-2 py-1 text-[10px]">Thursday · 18:30</p>
      <p className="mt-2 flex gap-1.5"><span className="rounded-md bg-[#5b2ee5] px-2 py-1 text-[9.5px] font-bold text-white">Schedule</span><span className={tag("muted")}>Waiting for your approval</span></p>
    </div>
  );
  if (id === "comment") return (
    <div className={card}>{head("Community")}
      <p className="rounded-lg bg-[#f4f4f9] px-2 py-1.5 text-[10.5px]">“Do I need to prepare anything before the first call?”</p>
      <p className="mt-1.5 flex items-center gap-1.5"><span className={tag("brand")}>Question</span><span className="text-[9.5px] text-[#6b6b80]">reply draft ready</span></p>
      <div className="mt-1.5 space-y-1.5">{bar("90%")}{bar("58%")}</div>
      <p className="mt-2"><span className="rounded-md bg-[#12122b] px-2 py-1 text-[9.5px] font-bold text-white">Turn into a video</span></p>
    </div>
  );
  return (
    <div className={card}>{head("Next round")}
      {["Your business", "Your thoughts", "Your results"].map((x) => <p key={x} className="flex items-center gap-1.5 border-t border-[#ececf3] py-1.5 text-[10.5px] font-medium first:border-t-0"><Check size={11} className="text-[#1f9d55]" />{x}</p>)}
      <p className="mt-1"><span className={tag("brand")}>What to record next</span></p>
    </div>
  );
}

/**
 * Shorts Studio demo film: a "system explainer" drawn from the real product
 * blueprint and driven by the voice-over. The map is a board in 3D space
 * (CSS perspective); the camera flies between modules, the rest of the board
 * dims, product screens fly in above the active module, and short b-roll
 * inserts cut in between sections. Every scene reads one clock, so the film
 * can be scrubbed and captured frame by frame.
 */
export function ShortsDemo({ nodes, clips, labels }: { nodes: DemoNode[]; clips: DemoClip[]; labels: { play: string; pause: string } }) {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const videos = useRef<(HTMLVideoElement | null)[]>([]);
  const audio = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    if (!playing) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => { const dt = (now - last) / 1000; last = now; setT((x) => (x + dt >= END ? 0 : x + dt)); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  // The voice-over is one track laid out on the same clock as the picture.
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    if (playing) { if (Math.abs(a.currentTime - t) > 0.3) a.currentTime = t; void a.play().catch(() => {}); } else a.pause();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-sync only when playback starts, stops or loops
  }, [playing, t < 0.05]);

  // Clips inside product cards follow the same clock: they play with the film and stand still when it is paused.
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    stage.current?.querySelectorAll<HTMLVideoElement>("video[data-card-video]").forEach((v) => {
      if (playing) { if (v.paused) void v.play().catch(() => {}); } else { v.pause(); const at = t % 5; if (Math.abs(v.currentTime - at) > 0.04) v.currentTime = at; }
    });
  });

  const slot = SLOTS.findIndex((s) => t >= s.from && t < s.to);
  useEffect(() => {
    videos.current.forEach((v, i) => {
      if (!v) return;
      if (i === SLOTS[slot]?.clip && playing) { v.currentTime = 1; void v.play().catch(() => {}); } else v.pause();
    });
  }, [slot, playing]);

  const i = beatAt(t), beat = BEATS[i], plan = PLAN[beat.scene], local = Math.max(0, t - beat.start);
  const from = i > 0 ? target(i - 1, sceneEnd(i - 1) - BEATS[i - 1].start) : target(0, 0), to = target(i, local), p = ease(local / 0.75);
  const cam = { x: lerp(from.x, to.x, p), y: lerp(from.y, to.y, p), s: lerp(from.s, to.s, p), rx: lerp(from.rx, to.rx, p) };
  const dimAll = beat.scene === "teaser";
  const brainOn = beat.scene === "brain" || beat.scene === "outro";
  const groupOpacity = (id: string) => (dimAll ? 0.3 : plan.group ? (plan.group === id ? 1 : 0.2) : beat.scene === "brain" ? 0.45 : 1);
  const restOpacity = dimAll ? 0.3 : plan.group ? 0.28 : 1;
  const caption = captionAt(t);

  // Cards share the scene's time equally; each flies in, holds, and fades.
  const cardsT = Math.max(0, local - 0.5), each = plan.cards ? (sceneEnd(i) - beat.start - 0.6) / plan.cards.length : 1;
  const ci = plan.cards ? Math.min(plan.cards.length - 1, Math.floor(cardsT / each)) : -1;
  const cl = cardsT - ci * each, inP = ease(cl / 0.35), outP = plan.cards && ci < plan.cards.length - 1 ? ease((each - cl) / 0.2) : 1;

  const dash = { stroke: "#b9b9cc", strokeWidth: 2.5, strokeDasharray: "7 8", strokeDashoffset: -t * 26, fill: "none" } as const;
  const pulse = (n: number, phase: number) => <circle key={`${n}-${Math.floor(phase * 100)}`} r={10} fill={C.brand} filter="url(#glow)" cx={lerp(BRAIN.x, pos(n).x, phase)} cy={lerp(BRAIN.y + 55, pos(n).y - NH / 2, phase)} opacity={Math.sin(Math.PI * phase)} />;
  const active = useMemo(() => GROUPS.find((g) => g.id === plan.group)?.nodes ?? [], [plan.group]);

  return (
    <div data-shorts-end={END} data-shorts-slots={JSON.stringify(SLOTS)}>
      <div ref={stage} className="relative mx-auto aspect-[9/16] w-full max-w-[360px] overflow-hidden rounded-[1.6rem] border border-line-strong bg-white shadow-card" style={{ perspective: 900 }}>
        <div className="absolute inset-0" style={{ background: "radial-gradient(120% 60% at 80% 0%, #efeafe 0%, #ffffff 55%), #fff" }} />
        <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full" style={{ fontFamily: "var(--font-geist-sans), system-ui, sans-serif", transform: `rotateX(${cam.rx}deg)`, transformOrigin: "50% 60%", overflow: "visible" }} aria-hidden="true">
          <defs>
            <filter id="glow" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="5" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
            <pattern id="dots" width="36" height="36" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.6" fill="#e4e4ee" /></pattern>
          </defs>
          <g transform={`translate(${W / 2} ${H / 2}) scale(${cam.s}) translate(${-cam.x} ${-cam.y})`}>
            <rect x={-1400} y={-1400} width={W + 2800} height={H + 2800} fill="url(#dots)" />
            <g opacity={restOpacity}>
              <text x={W / 2} y={170} textAnchor="middle" fontSize={112} fontWeight={800} fill={C.ink} letterSpacing={-3}>ONE-PERSON</text>
              <text x={W / 2} y={278} textAnchor="middle" fontSize={88} fontWeight={800} fill={C.ink} letterSpacing={-2}>SOCIAL MEDIA TEAM</text>
              {INPUTS.map((label, k) => {
                const x = 60 + k * 325;
                return (
                  <g key={label}>
                    <path d={`M${x + 155} 450 V490 H${BRAIN.x} V${BRAIN.y - 55}`} {...dash} />
                    <rect x={x} y={340} width={310} height={110} rx={18} fill={C.bg} stroke={C.line} strokeWidth={2.5} />
                    <text x={x + 22} y={382} fontSize={19} fontWeight={600} fill={C.muted} letterSpacing={1.5}>{`0${k + 1} · INPUT`}</text>
                    <text x={x + 22} y={422} fontSize={30} fontWeight={700} fill={C.ink}>{label}</text>
                  </g>
                );
              })}
              {GROUPS.map((g) => <path key={g.id} d={`M${BRAIN.x} ${BRAIN.y + 55} V670 H${g.x + GW / 2} V${g.y}`} {...dash} />)}
              {GROUPS.slice(0, 2).map((g, k) => <path key={g.id} d={`M${g.x + GW / 2} ${g.y + GH} V${GROUPS[k + 2].y}`} {...dash} />)}
              {GROUPS.slice(2).map((g) => <path key={g.id} d={`M${g.x + GW / 2} ${g.y + GH} V1379 H300 V1390`} {...dash} />)}
              <path d={`M1020 ${GROUPS[3].y + 150} H1050 V310 H30 V${GROUPS[0].y + 150} H60`} stroke={C.brand} strokeOpacity={0.55} strokeWidth={3} strokeDasharray="12 10" strokeDashoffset={-t * 40} fill="none" />
            </g>
            {/* brain */}
            <g transform={`translate(${BRAIN.x} ${BRAIN.y}) scale(${brainOn ? 1 + 0.03 * Math.sin(t * 6) : 1})`} opacity={dimAll ? 0.3 : plan.group ? 0.5 : 1}>
              {brainOn && <rect x={-492} y={-67} width={984} height={134} rx={34} fill="none" stroke={C.brand} strokeWidth={5} opacity={0.5 + 0.4 * Math.sin(t * 6)} />}
              <rect x={-480} y={-55} width={960} height={110} rx={26} fill={C.ink} />
              <Brain x={-250} y={-32} width={64} height={64} color="#fff" strokeWidth={1.7} />
              <text x={-165} y={14} fontSize={42} fontWeight={700} fill="#fff">The Team Brain</text>
            </g>
            {/* group panels with the real departments inside */}
            {GROUPS.map((g) => {
              const on = plan.group === g.id;
              return (
                <g key={g.id} opacity={groupOpacity(g.id)}>
                  <rect x={g.x} y={g.y} width={GW} height={GH} rx={22} fill={on ? "#ffffff" : "#fafafd"} stroke={on ? C.brand : C.line} strokeWidth={on ? 4 : 2.5} filter={on ? "drop-shadow(0 18px 30px rgba(91,46,229,0.28))" : undefined} />
                  <circle cx={g.x + 32} cy={g.y + 33} r={8} fill={C.brand} />
                  <text x={g.x + 52} y={g.y + 42} fontSize={25} fontWeight={700} fill={C.ink}>{g.label}</text>
                  {g.nodes.map((n, k) => {
                    const { x, y } = pos(n), node = nodes[n], Icon = blueprintIcons[node.icon];
                    // Inside the active module the departments light up one after another.
                    const lit = on && Math.floor((local / (sceneEnd(i) - beat.start)) * g.nodes.length) === k;
                    return (
                      <g key={node.id} transform={`translate(${x} ${y}) scale(${lit ? 1.06 : 1})`}>
                        <rect x={-NW / 2} y={-NH / 2} width={NW} height={NH} rx={16} fill={lit ? C.soft : C.bg} stroke={lit ? C.brand : C.line} strokeWidth={lit ? 5 : 2.5} />
                        <rect x={-NW / 2 + 12} y={-NH / 2 + 12} width={42} height={42} rx={12} fill={C.brand} />
                        <Icon x={-NW / 2 + 21} y={-NH / 2 + 21} width={24} height={24} color="#fff" />
                        <text x={NW / 2 - 14} y={-NH / 2 + 34} textAnchor="end" fontSize={17} fontWeight={600} fill={C.muted}>{String(n + 1).padStart(2, "0")}</text>
                        <foreignObject x={-NW / 2 + 12} y={-NH / 2 + 58} width={NW - 22} height={52}><div style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.1, color: C.ink }}>{node.name}</div></foreignObject>
                      </g>
                    );
                  })}
                </g>
              );
            })}
            {active.map((n, k) => pulse(n, (t * 0.8 + k * 0.33) % 1))}
            {/* the operator's cursor travels to the department being described */}
            {active.length > 0 && (() => {
              const seg = (sceneEnd(i) - beat.start) / active.length, k = Math.min(active.length - 1, Math.floor(local / seg)), a = ease((local - k * seg) / 0.35);
              const from = k > 0 ? pos(active[k - 1]) : { x: pos(active[0]).x - 140, y: pos(active[0]).y + 150 }, to = pos(active[k]);
              return <path transform={`translate(${lerp(from.x, to.x, a) + 46} ${lerp(from.y, to.y, a) + 8})`} d="M0 0 L0 34 L9 26 L15 40 L21 37 L15 24 L27 24 Z" fill="#12122b" stroke="#fff" strokeWidth={3} strokeLinejoin="round" />;
            })()}
            {brainOn && nodes.map((_, n) => pulse(n, (t * 0.7 + n * 0.125) % 1))}
            {/* human handoff and a status terminal */}
            <g opacity={beat.scene === "approve" ? 1 : restOpacity}>
              <rect x={60} y={1390} width={480} height={150} rx={22} fill="#f1fbf4" stroke={beat.scene === "approve" ? C.ok : "#bfe5cc"} strokeWidth={beat.scene === "approve" ? 5 : 2.5} />
              <text x={86} y={1438} fontSize={19} fontWeight={600} fill={C.muted} letterSpacing={1.5}>HUMAN HANDOFF</text>
              <text x={86} y={1486} fontSize={34} fontWeight={800} fill={C.ink}>You approve</text>
              <text x={86} y={1518} fontSize={21} fill={C.muted}>Nothing goes live before that</text>
            </g>
            <g opacity={restOpacity}>
              <rect x={570} y={1390} width={450} height={150} rx={22} fill={C.ink} />
              {["$ team status", "scripts      ready", "waiting on   you"].map((line, k) => <text key={line} x={596} y={1436 + k * 38} fontSize={24} fontFamily="ui-monospace, Menlo, monospace" fill={k ? "#b7f0c8" : "#fff"}>{line}</text>)}
            </g>
          </g>
        </svg>
        {/* product screens above the active module */}
        {plan.cards && ci >= 0 && slot < 0 && (
          <div className="pointer-events-none absolute inset-x-0 top-[13%] flex justify-center" style={{ perspective: 700 }}>
            <div className="flex w-full justify-center" style={{ opacity: Math.min(inP, outP), transform: `translateY(${(1 - inP) * 46}px) rotateX(${(1 - inP) * -38}deg) rotateY(${(1 - inP) * (ci % 2 ? -22 : 22)}deg) scale(${0.86 + 0.14 * inP})`, transformOrigin: "50% 100%" }}>
              <UiCard id={plan.cards[ci]} local={cl} />
            </div>
          </div>
        )}
        {beat.scene === "outro" && local > 1.3 && (
          <p className="absolute inset-x-0 top-[84%] flex justify-center" style={{ opacity: ease((local - 1.3) / 0.3) }}><span className="rounded-full bg-[#5b2ee5] px-6 py-2.5 text-[17px] font-extrabold text-white shadow-[0_10px_28px_-8px_rgba(91,46,229,0.8)]">Comment “TEAM”</span></p>
        )}
        {/* hook: the eight jobs of a team, crossed out as "zero employees" lands */}
        {beat.scene === "title" && local > 3.2 && (
          <div className="absolute inset-0 flex flex-col items-center bg-white/95 pt-[22%]" style={{ opacity: Math.min(ease((local - 3.2) / 0.2), ease((sceneEnd(i) - beat.start - local) / 0.2)) }}>
            <p className="mb-4 rounded-full bg-[#12122b] px-4 py-1.5 text-[15px] font-extrabold text-white">employees: {Math.max(0, ROLES.length - Math.max(0, Math.floor((local - 3.45) / 0.17) + 1))}</p>
            <ul className="space-y-1.5 text-center">
              {ROLES.map((r, k) => { const done = local > 3.45 + k * 0.17; return <li key={r} className="relative px-2 text-[19px] font-bold text-[#12122b]" style={{ opacity: done ? 0.5 : 1 }}>{r}{done && <span className="absolute inset-x-0 top-1/2 h-[3px] rounded-full bg-[#e5484d]" />}</li>; })}
            </ul>
          </div>
        )}
        {/* scope: one tick per thing the system handles */}
        {beat.scene === "overview" && slot < 0 && (
          <ul className="absolute inset-x-0 top-[10%] flex flex-wrap justify-center gap-1.5 px-5">
            {SCOPE.map((x, k) => { const at = 1.5 + k * 0.62, a = ease((local - at) / 0.2); return <li key={x} className="inline-flex items-center gap-1 rounded-full bg-[#12122b] px-2.5 py-1 text-[12px] font-bold text-white" style={{ opacity: a, transform: `scale(${0.7 + 0.3 * a})` }}><Check size={12} className="text-[#7ee2a0]" />{x}</li>; })}
          </ul>
        )}
        {/* objection: a stamp on the handoff */}
        {beat.scene === "approve" && slot < 0 && (
          <p className="absolute inset-x-0 top-[30%] flex justify-center" style={{ opacity: ease((local - 1.55) / 0.15), transform: `scale(${1.6 - 0.6 * ease((local - 1.55) / 0.18)}) rotate(-7deg)` }}>
            <span className="rounded-lg border-[3px] border-[#1f9d55] bg-white/90 px-3 py-1 text-[17px] font-extrabold uppercase tracking-wider text-[#1f9d55]">Approved by you</span>
          </p>
        )}
        {/* where we are: module counter and progress */}
        {plan.group && (() => {
          const order = ["research", "content", "publishing"], n = order.indexOf(plan.group), a = ease(local / 0.3);
          return (
            <div className="absolute inset-x-0 top-[4.5%] flex flex-col items-center gap-1.5" style={{ opacity: a }}>
              <p className="rounded-full bg-[#12122b] px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-white">Module {n + 1} / 3</p>
              <p className="flex w-[46%] gap-1">{order.map((o, k) => <span key={o} className="h-1 flex-1 overflow-hidden rounded-full bg-[#dcdcea]"><span className="block h-full rounded-full bg-[#5b2ee5]" style={{ width: `${k < n ? 100 : k === n ? Math.min(100, (local / (sceneEnd(i) - beat.start)) * 100) : 0}%` }} /></span>)}</p>
            </div>
          );
        })()}
        {plan.group && sceneEnd(i) - beat.start - local < 1.9 && (
          <p className="absolute inset-x-0 top-[61%] flex justify-center" style={{ opacity: ease((1.9 - (sceneEnd(i) - beat.start - local)) / 0.2) }}>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1f9d55] px-3.5 py-1.5 text-[14px] font-extrabold text-white shadow-[0_10px_24px_-8px_rgba(31,157,85,0.8)]"><ArrowRight size={15} />{OUTCOME[plan.group]}</span>
          </p>
        )}
        {clips.map((c, k) => (
          <video key={c.id} data-clip={k} ref={(el) => { videos.current[k] = el; }} src={c.src} poster={c.poster} muted playsInline preload="auto" className={`absolute inset-0 size-full object-cover ${SLOTS[slot]?.clip === k ? "opacity-100" : "pointer-events-none opacity-0"}`} />
        ))}
        {/* burned-in caption, in the safe zone above the platform UI */}
        <p className="pointer-events-none absolute inset-x-3 top-[71%] text-center text-[24px] font-extrabold leading-none text-white" style={{ WebkitTextStroke: "5px #000", paintOrder: "stroke fill" }}>
          {caption.split(" ").map((w, k) => { const bare = w.replace(/[^A-Za-z]/g, ""); return <span key={k} style={KEY.has(bare) || KEY.has(bare.toLowerCase()) && bare !== "team" ? { color: "#ffd84d" } : undefined}>{w} </span>; })}
        </p>
      </div>
      <audio ref={audio} src="/media/shorts/voice.mp3" preload="auto" />
      <div className="mx-auto mt-3 flex w-full max-w-[360px] items-center gap-3">
        <button type="button" onClick={() => setPlaying((x) => !x)} aria-label={playing ? labels.pause : labels.play} className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-bg">{playing ? <Pause size={20} /> : <Play size={20} />}</button>
        <input type="range" aria-label={labels.play} min={0} max={END} step={0.05} value={t} onChange={(e) => { setPlaying(false); setT(Number(e.target.value)); }} className="h-8 min-w-0 flex-1 accent-[var(--brand)]" />
        <span className="w-20 shrink-0 text-right font-mono text-sm text-muted">{t.toFixed(1)} / {END.toFixed(1)}</span>
      </div>
    </div>
  );
}
