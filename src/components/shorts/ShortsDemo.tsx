"use client";
import { useEffect, useRef, useState } from "react";
import { Brain, Pause, Play } from "lucide-react";
import type { BlueprintIcon } from "@/lib/blueprint/types";
import { blueprintIcons } from "@/components/blueprint/icons";

export interface DemoNode { id: string; icon: BlueprintIcon; name: string; summary: string; output: string }
export interface DemoClip { id: string; src: string; poster: string }

/** Design tokens of the film (ours, shared by every scene). */
const C = { bg: "#ffffff", ink: "#12122b", muted: "#6b6b80", line: "#dcdcea", brand: "#5b2ee5", soft: "#efeafe", danger: "#e5484d" };
const W = 1080, H = 1920, NW = 330, NH = 150;
const ROWS = [520, 720, 920, 1120];
const BRAIN = { x: 540, y: 820 };
const pos = (i: number) => (i < 4 ? { x: 235, y: ROWS[i] } : { x: 845, y: ROWS[7 - i] });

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
  const camAt = (time: number) => { const i = nodes.findIndex((_, k) => time >= nodeStart(k) && time < nodeStart(k) + STEP); return i < 0 ? { x: W / 2, y: H / 2, s: 1 } : { x: lerp(pos(i).x, W / 2, 0.35), y: pos(i).y + 120, s: 1.75 }; };
  const edges = [T_B1, ...nodes.map((_, i) => nodeStart(i)), T_OUT].filter((x) => x <= t);
  const since = edges[edges.length - 1] ?? 0;
  const a = camAt(since - 0.01), b = camAt(t), p = ease((t - since) / 0.55);
  const cam = { x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), s: lerp(a.s, b.s, p) };

  const roleP = (t - T_INTRO) / (T_ROLES - T_INTRO);
  const struck = t < T_INTRO ? 0 : Math.min(roles.length, Math.floor(roleP * (roles.length + 1.5)));
  const showRoles = t >= T_INTRO && t < T_ROLES;
  const outro = t >= T_OUT;
  const caption = t < 1.4 ? "I built a full" : t < T_INTRO ? "social media team" : t < T_ROLES - 1 ? "for one person" : t < T_B1 ? "Zero employees" : slot === 1 ? "You approve first" : focus >= 0 ? nodes[focus].name : t < T_B3 ? "Every round gets better" : t < T_CTA ? "One person" : "Comment TEAM";

  const edgePath = (i: number) => {
    const from = pos(i), to = pos((i + 1) % 8);
    return from.x === to.x ? `M${from.x} ${from.y + (to.y > from.y ? NH / 2 : -NH / 2)} L${to.x} ${to.y + (to.y > from.y ? -NH / 2 : NH / 2)}` : `M${from.x + (to.x > from.x ? NW / 2 : -NW / 2)} ${from.y} L${to.x + (to.x > from.x ? -NW / 2 : NW / 2)} ${to.y}`;
  };
  const pulse = (i: number, phase: number) => {
    const from = pos(i), to = pos((i + 1) % 8);
    return <circle key={`${i}-${phase}`} r={11} fill={C.brand} cx={lerp(from.x, to.x, phase)} cy={lerp(from.y, to.y, phase)} opacity={Math.sin(Math.PI * phase)} />;
  };

  return (
    <div>
      <div className="relative mx-auto aspect-[9/16] w-full max-w-[360px] overflow-hidden rounded-[1.6rem] border border-line-strong bg-white shadow-card">
        <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full" style={{ fontFamily: "var(--font-geist-sans), system-ui, sans-serif" }} aria-hidden="true">
          <rect width={W} height={H} fill={C.bg} />
          <g transform={`translate(${W / 2} ${H / 2}) scale(${cam.s}) translate(${-cam.x} ${-cam.y})`}>
            {/* title plate */}
            <text x={W / 2} y={210} textAnchor="middle" fontSize={118} fontWeight={800} fill={C.ink} letterSpacing={-3}>ONE-PERSON</text>
            <text x={W / 2} y={330} textAnchor="middle" fontSize={92} fontWeight={800} fill={C.brand} letterSpacing={-2}>SOCIAL MEDIA TEAM</text>
            {/* edges, brain links, pulses */}
            {nodes.map((_, i) => <path key={i} d={edgePath(i)} stroke={C.brand} strokeOpacity={i === 7 ? 0.45 : 0.7} strokeWidth={5} strokeDasharray={i === 7 ? "14 12" : undefined} fill="none" />)}
            {nodes.map((_, i) => <line key={i} x1={BRAIN.x} y1={BRAIN.y} x2={pos(i).x + (i < 4 ? NW / 2 : -NW / 2)} y2={pos(i).y} stroke={C.line} strokeWidth={3} strokeDasharray="6 10" />)}
            {nodes.map((_, i) => {
              // The edge into the focused node fires as the camera arrives; in the outro the whole loop runs.
              if (outro) return pulse(i, (t * 0.9 + i * 0.13) % 1);
              return focus === (i + 1) % 8 && t - nodeStart(focus) < 0.7 ? pulse(i, (t - nodeStart(focus)) / 0.7) : null;
            })}
            {/* brain */}
            <g transform={`translate(${BRAIN.x} ${BRAIN.y}) scale(${outro ? 1 + 0.06 * Math.sin(t * 6) : 1})`}>
              <rect x={-105} y={-105} width={210} height={210} rx={44} fill={C.ink} />
              <Brain x={-46} y={-70} width={92} height={92} color="#fff" strokeWidth={1.6} />
              <text y={62} textAnchor="middle" fontSize={30} fontWeight={700} fill="#fff">The Brain</text>
            </g>
            {/* departments */}
            {nodes.map((n, i) => {
              const { x, y } = pos(i), on = focus === i, Icon = blueprintIcons[n.icon];
              return (
                <g key={n.id} transform={`translate(${x} ${y}) scale(${on ? 1.06 : 1})`} opacity={focus >= 0 && !on ? 0.4 : 1}>
                  <rect x={-NW / 2} y={-NH / 2} width={NW} height={NH} rx={28} fill={on ? C.soft : C.bg} stroke={on ? C.brand : C.line} strokeWidth={on ? 6 : 3} />
                  <rect x={-NW / 2 + 22} y={-36} width={72} height={72} rx={20} fill={C.brand} />
                  <Icon x={-NW / 2 + 38} y={-20} width={40} height={40} color="#fff" />
                  <text x={-NW / 2 + 112} y={-30} fontSize={22} fontWeight={600} fill={C.muted}>{String(i + 1).padStart(2, "0")}</text>
                  <foreignObject x={-NW / 2 + 112} y={-22} width={NW - 126} height={90}><div style={{ fontSize: 27, fontWeight: 700, lineHeight: 1.12, color: C.ink }}>{n.name}</div></foreignObject>
                </g>
              );
            })}
            {/* pop-up card of the focused department */}
            {focus >= 0 && (() => {
              const n = nodes[focus], { y } = pos(focus), k = ease((t - nodeStart(focus) - 0.25) / 0.3);
              return (
                <g transform={`translate(${lerp(pos(focus).x, W / 2, 0.35)} ${y + 215}) scale(${0.9 + 0.1 * k})`} opacity={k}>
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
              <rect x={170} y={1500} width={740} height={150} rx={75} fill={C.brand} />
              <text x={W / 2} y={1595} textAnchor="middle" fontSize={58} fontWeight={800} fill="#fff">Comment “TEAM”</text>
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
