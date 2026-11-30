"use client";
import { useEffect, useRef, useState } from "react";
import { Brain, Pause, Play } from "lucide-react";
import type { BlueprintIcon } from "@/lib/blueprint/types";
import { blueprintIcons } from "@/components/blueprint/icons";

export interface DemoNode { id: string; icon: BlueprintIcon; name: string; summary: string; output: string }
export interface DemoClip { id: string; src: string; poster: string }

/** Design tokens of the film (ours, shared by every scene). */
const C = { bg: "#ffffff", ink: "#12122b", muted: "#6b6b80", line: "#dcdcea", brand: "#5b2ee5", soft: "#efeafe", danger: "#e5484d" };
const W = 1080, H = 1920, NW = 206, NH = 112;
const BRAIN = { x: 540, y: 590 };
/** Group panels of the map; each holds the real departments (by index in the blueprint order). */
const GROUPS = [
  { label: "Research", x: 60, y: 700, nodes: [0, 1] },
  { label: "Content Studio", x: 555, y: 700, nodes: [2, 3, 4] },
  { label: "Publishing & Community", x: 60, y: 1030, nodes: [5, 6] },
  { label: "Growth", x: 555, y: 1030, nodes: [7] },
];
const GW = 465, GH = 300;
const INPUTS = ["Your website", "Your thoughts", "Your results"];
const pos = (i: number) => {
  const g = GROUPS.find((x) => x.nodes.includes(i))!, k = g.nodes.indexOf(i);
  return { x: g.x + 18 + NW / 2 + (k % 2) * (NW + 17), y: g.y + 62 + NH / 2 + Math.floor(k / 2) * (NH + 10) };
};

// Timeline in seconds. Nothing below is placed by hand in the scenes: every scene reads these beats.
const T_INTRO = 2.6, T_ROLES = 6.4, T_B1 = 7.6, STEP = 1.3;
const nodeStart = (i: number) => (i < 5 ? T_B1 + i * STEP : T_B1 + 5 * STEP + 1.2 + (i - 5) * STEP);
const T_B2 = T_B1 + 5 * STEP, T_OUT = nodeStart(7) + STEP, T_B3 = T_OUT + 2.8, T_CTA = T_B3 + 1.2, END = T_CTA + 2.4;
const SLOTS = [{ from: T_ROLES, to: T_B1, clip: 0 }, { from: T_B2, to: T_B2 + 1.2, clip: 1 }, { from: T_B3, to: T_CTA, clip: 2 }];

const ease = (p: number) => { const x = Math.min(1, Math.max(0, p)); return x * x * (3 - 2 * x); };
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

/**
 * Shorts Studio demo: the "system explainer" format, drawn from the real
 * blueprint of the product. One SVG scene driven by a single clock: title
 * plate, pattern interrupt, a camera that travels across the map while pulses
 * run along the edges, pop-up cards, burned-in captions and b-roll inserts.
 * It plays in the browser; nothing is rendered to a file yet.
 */
export function ShortsDemo({ nodes, roles, clips, labels }: { nodes: DemoNode[]; roles: string[]; clips: DemoClip[]; labels: { play: string; pause: string; output: string } }) {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const videos = useRef<(HTMLVideoElement | null)[]>([]);
  useEffect(() => {
    if (!playing) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => { const dt = (now - last) / 1000; last = now; setT((x) => (x + dt >= END ? 0 : x + dt)); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const slot = SLOTS.findIndex((s) => t >= s.from && t < s.to);
  useEffect(() => {
    videos.current.forEach((v, i) => {
      if (!v) return;
      if (i === SLOTS[slot]?.clip && playing) { v.currentTime = 0; void v.play().catch(() => {}); } else v.pause();
    });
  }, [slot, playing]);

  // Camera: full map, or pushed in on the node the narration is on.
  const focus = nodes.findIndex((_, i) => t >= nodeStart(i) && t < nodeStart(i) + STEP);
  const camAt = (time: number) => { const i = nodes.findIndex((_, k) => time >= nodeStart(k) && time < nodeStart(k) + STEP); return i < 0 ? { x: W / 2, y: H / 2, s: 1 } : { x: lerp(pos(i).x, W / 2, 0.25), y: pos(i).y + 150, s: 2.1 }; };
  const edges = [T_B1, ...nodes.map((_, i) => nodeStart(i)), T_OUT].filter((x) => x <= t);
  const since = edges[edges.length - 1] ?? 0;
  const a = camAt(since - 0.01), b = camAt(t), p = ease((t - since) / 0.55);
  const cam = { x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), s: lerp(a.s, b.s, p) };

  const roleP = (t - T_INTRO) / (T_ROLES - T_INTRO);
  const struck = t < T_INTRO ? 0 : Math.min(roles.length, Math.floor(roleP * (roles.length + 1.5)));
  const showRoles = t >= T_INTRO && t < T_ROLES;
  const outro = t >= T_OUT;
  const caption = t < 1.4 ? "I built a full" : t < T_INTRO ? "social media team" : t < T_ROLES - 1 ? "for one person" : t < T_B1 ? "Zero employees" : slot === 1 ? "You approve first" : focus >= 0 ? nodes[focus].name : t < T_B3 ? "Every round gets better" : t < T_CTA ? "One person" : "Comment TEAM";

  // A pulse travels from the brain into the department the narration is on.
  const pulse = (i: number, phase: number) => <circle key={`${i}-${phase}`} r={9} fill={C.brand} cx={lerp(BRAIN.x, pos(i).x, phase)} cy={lerp(BRAIN.y + 55, pos(i).y - NH / 2, phase)} opacity={Math.sin(Math.PI * phase)} />;
  const dash = { stroke: "#b9b9cc", strokeWidth: 2.5, strokeDasharray: "7 8", fill: "none" } as const;

  return (
    <div>
      <div className="relative mx-auto aspect-[9/16] w-full max-w-[360px] overflow-hidden rounded-[1.6rem] border border-line-strong bg-white shadow-card">
        <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full" style={{ fontFamily: "var(--font-geist-sans), system-ui, sans-serif" }} aria-hidden="true">
          <rect width={W} height={H} fill={C.bg} />
          <g transform={`translate(${W / 2} ${H / 2}) scale(${cam.s}) translate(${-cam.x} ${-cam.y})`}>
            {/* title plate */}
            <text x={W / 2} y={170} textAnchor="middle" fontSize={112} fontWeight={800} fill={C.ink} letterSpacing={-3}>ONE-PERSON</text>
            <text x={W / 2} y={278} textAnchor="middle" fontSize={88} fontWeight={800} fill={C.brand} letterSpacing={-2}>SOCIAL MEDIA TEAM</text>
            {/* inputs → brain → groups → handoff, joined by dashed connectors */}
            {INPUTS.map((label, i) => {
              const x = 60 + i * 325;
              return (
                <g key={label}>
                  <path d={`M${x + 155} 450 V490 H${BRAIN.x} V${BRAIN.y - 55}`} {...dash} />
                  <rect x={x} y={340} width={310} height={110} rx={18} fill={C.bg} stroke={C.line} strokeWidth={2.5} />
                  <text x={x + 22} y={382} fontSize={19} fontWeight={600} fill={C.muted} letterSpacing={1.5}>{`0${i + 1} · INPUT`}</text>
                  <text x={x + 22} y={422} fontSize={30} fontWeight={700} fill={C.ink}>{label}</text>
                </g>
              );
            })}
            {GROUPS.map((g) => <path key={g.label} d={`M${BRAIN.x} ${BRAIN.y + 55} V670 H${g.x + GW / 2} V${g.y}`} {...dash} />)}
            {GROUPS.slice(0, 2).map((g, i) => <path key={i} d={`M${g.x + GW / 2} ${g.y + GH} V${GROUPS[i + 2].y}`} {...dash} />)}
            {GROUPS.slice(2).map((g) => <path key={g.label} d={`M${g.x + GW / 2} ${g.y + GH} V1362 H300 V1390`} {...dash} />)}
            <path d={`M1020 ${GROUPS[3].y + 150} H1050 V310 H30 V${GROUPS[0].y + 150} H60`} stroke={C.brand} strokeOpacity={0.55} strokeWidth={3} strokeDasharray="12 10" fill="none" />
            {nodes.map((_, i) => (outro ? pulse(i, (t * 0.9 + i * 0.13) % 1) : focus === i && t - nodeStart(i) < 0.7 ? pulse(i, (t - nodeStart(i)) / 0.7) : null))}
            {/* brain */}
            <g transform={`translate(${BRAIN.x} ${BRAIN.y}) scale(${outro ? 1 + 0.04 * Math.sin(t * 6) : 1})`}>
              <rect x={-480} y={-55} width={960} height={110} rx={26} fill={C.ink} />
              <Brain x={-250} y={-32} width={64} height={64} color="#fff" strokeWidth={1.7} />
              <text x={-165} y={14} fontSize={42} fontWeight={700} fill="#fff">The Team Brain</text>
            </g>
            {/* group panels with the real departments inside */}
            {GROUPS.map((g) => (
              <g key={g.label} opacity={focus >= 0 && !g.nodes.includes(focus) ? 0.45 : 1}>
                <rect x={g.x} y={g.y} width={GW} height={GH} rx={22} fill="#fafafd" stroke={C.line} strokeWidth={2.5} />
                <circle cx={g.x + 32} cy={g.y + 33} r={8} fill={C.brand} />
                <text x={g.x + 52} y={g.y + 42} fontSize={25} fontWeight={700} fill={C.ink}>{g.label}</text>
              </g>
            ))}
            {nodes.map((n, i) => {
              const { x, y } = pos(i), on = focus === i, Icon = blueprintIcons[n.icon];
              return (
                <g key={n.id} transform={`translate(${x} ${y}) scale(${on ? 1.07 : 1})`} opacity={focus >= 0 && !on ? 0.45 : 1}>
                  <rect x={-NW / 2} y={-NH / 2} width={NW} height={NH} rx={16} fill={on ? C.soft : C.bg} stroke={on ? C.brand : C.line} strokeWidth={on ? 5 : 2.5} />
                  <rect x={-NW / 2 + 12} y={-NH / 2 + 12} width={42} height={42} rx={12} fill={C.brand} />
                  <Icon x={-NW / 2 + 21} y={-NH / 2 + 21} width={24} height={24} color="#fff" />
                  <text x={NW / 2 - 14} y={-NH / 2 + 34} textAnchor="end" fontSize={17} fontWeight={600} fill={C.muted}>{String(i + 1).padStart(2, "0")}</text>
                  <foreignObject x={-NW / 2 + 12} y={-NH / 2 + 58} width={NW - 22} height={52}><div style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.1, color: C.ink }}>{n.name}</div></foreignObject>
                </g>
              );
            })}
            {/* human handoff and a status terminal */}
            <rect x={60} y={1390} width={480} height={150} rx={22} fill="#f1fbf4" stroke="#bfe5cc" strokeWidth={2.5} />
            <text x={86} y={1438} fontSize={19} fontWeight={600} fill={C.muted} letterSpacing={1.5}>HUMAN HANDOFF</text>
            <text x={86} y={1486} fontSize={34} fontWeight={800} fill={C.ink}>You approve</text>
            <text x={86} y={1518} fontSize={21} fill={C.muted}>Nothing goes live before that</text>
            <rect x={570} y={1390} width={450} height={150} rx={22} fill={C.ink} />
            {["$ team status", "scripts      ready", "waiting on   you"].map((line, i) => <text key={line} x={596} y={1436 + i * 38} fontSize={24} fontFamily="ui-monospace, Menlo, monospace" fill={i ? "#b7f0c8" : "#fff"}>{line}</text>)}
            {/* pop-up card of the focused department */}
            {focus >= 0 && (() => {
              const n = nodes[focus], { y } = pos(focus), k = ease((t - nodeStart(focus) - 0.25) / 0.3);
              return (
                <g transform={`translate(${lerp(pos(focus).x, W / 2, 0.25)} ${y + 200}) scale(${0.72 + 0.08 * k})`} opacity={k}>
                  <rect x={-260} y={-95} width={520} height={190} rx={26} fill={C.bg} stroke={C.line} strokeWidth={2} filter="drop-shadow(0 12px 24px rgba(18,18,43,0.18))" />
                  <foreignObject x={-236} y={-78} width={472} height={160}>
                    <div style={{ fontSize: 23, lineHeight: 1.3, color: C.ink }}>{n.summary}<div style={{ marginTop: 10, fontSize: 16, fontWeight: 700, letterSpacing: 1.5, color: C.brand, textTransform: "uppercase" }}>{labels.output}</div><div style={{ fontWeight: 600 }}>{n.output}</div></div>
                  </foreignObject>
                </g>
              );
            })()}
          </g>
          {/* pattern interrupt: eight jobs crossed out around one person */}
          {showRoles && (
            <g>
              <rect width={W} height={H} fill={C.bg} opacity={0.97} />
              <circle cx={W / 2} cy={430} r={120} fill={C.brand} />
              <text x={W / 2} y={455} textAnchor="middle" fontSize={72} fontWeight={800} fill="#fff">You</text>
              {roles.map((r, i) => {
                const y = 660 + i * 80, done = i < struck;
                return (
                  <g key={r} opacity={done ? 0.55 : 1}>
                    <text x={W / 2} y={y} textAnchor="middle" fontSize={54} fontWeight={700} fill={C.ink}>{r}</text>
                    {done && <line x1={W / 2 - 250} x2={W / 2 + 250} y1={y - 20} y2={y - 20} stroke={C.danger} strokeWidth={8} strokeLinecap="round" />}
                  </g>
                );
              })}
              <text x={W / 2} y={1620} textAnchor="middle" fontSize={64} fontWeight={800} fill={C.brand}>employees: {roles.length - struck}</text>
            </g>
          )}
          {t >= T_CTA && (
            <g opacity={ease((t - T_CTA) / 0.3)}>
              <rect x={170} y={1620} width={740} height={150} rx={75} fill={C.brand} />
              <text x={W / 2} y={1715} textAnchor="middle" fontSize={58} fontWeight={800} fill="#fff">Comment “TEAM”</text>
            </g>
          )}
        </svg>
        {clips.map((c, i) => (
          <video key={c.id} ref={(el) => { videos.current[i] = el; }} src={c.src} poster={c.poster} muted playsInline preload="auto" className={`absolute inset-0 size-full object-cover transition-opacity duration-150 ${SLOTS[slot]?.clip === i ? "opacity-100" : "pointer-events-none opacity-0"}`} />
        ))}
        {/* burned-in caption, in the safe zone above the platform UI */}
        <p className="pointer-events-none absolute inset-x-3 top-[69%] text-center text-[25px] font-extrabold uppercase leading-none tracking-wide text-white" style={{ WebkitTextStroke: "5px #000", paintOrder: "stroke fill" }}>{caption}</p>
      </div>
      <div className="mx-auto mt-3 flex w-full max-w-[360px] items-center gap-3">
        <button type="button" onClick={() => setPlaying((x) => !x)} aria-label={playing ? labels.pause : labels.play} className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-bg">{playing ? <Pause size={20} /> : <Play size={20} />}</button>
        <input type="range" aria-label={labels.play} min={0} max={END} step={0.05} value={t} onChange={(e) => { setPlaying(false); setT(Number(e.target.value)); }} className="h-8 min-w-0 flex-1 accent-[var(--brand)]" />
        <span className="w-20 shrink-0 text-right font-mono text-sm text-muted">{t.toFixed(1)} / {END.toFixed(1)}</span>
      </div>
    </div>
  );
}
