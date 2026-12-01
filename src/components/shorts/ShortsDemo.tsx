"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowRight, Brain, CalendarCheck, Check, Mic, Pause, PenLine, Play, Pointer, Scissors, Search, Send, Video } from "lucide-react";
import type { BlueprintIcon } from "@/lib/blueprint/types";
import { blueprintIcons } from "@/components/blueprint/icons";
import filmEn from "@/lib/shorts/film.json";
import filmPl from "@/lib/shorts/film.pl.json";
import filmPlTherapist from "@/lib/shorts/film.pl-therapist.json";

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
const pos = (i: number) => {
  const g = GROUPS.find((x) => x.nodes.includes(i))!, k = g.nodes.indexOf(i);
  return { x: g.x + 18 + NW / 2 + (k % 2) * (NW + 17), y: g.y + 62 + NH / 2 + Math.floor(k / 2) * (NH + 10) };
};

type Scene = "title" | "promise" | "teaser" | "approve" | "research" | "content" | "publishing" | "brain" | "cut-typing" | "outro";
type CardId = "site" | "thoughts" | "research" | "script" | "prompter" | "editor" | "calendar" | "comment" | "next";
export type FilmLang = "en" | "pl" | "pl-therapist";
interface Film { end: number; beats: { scene: Scene; text: string; start: number; dur: number; rest?: number; marks?: number[]; caps?: [number, number, string][] }[] }
/** One timeline per language: the picture is the same, the beat lengths follow each voice-over. */
const FILMS: Record<FilmLang, Film> = { en: filmEn as unknown as Film, pl: filmPl as unknown as Film, "pl-therapist": filmPlTherapist as unknown as Film };
const VOICE: Record<FilmLang, string> = { en: "/media/shorts/voice.mp3", pl: "/media/shorts/voice-pl.mp3", "pl-therapist": "/media/shorts/voice-pl-therapist.mp3" };
const sceneEndOf = (f: Film, i: number) => (i + 1 < f.beats.length ? f.beats[i + 1].start : f.end);
const beatAtOf = (f: Film, t: number) => Math.max(0, f.beats.findLastIndex((b) => t >= b.start - 0.1));

/** What each scene shows. Clips index the b-roll list: gesture, hands on head, typing, pointing, laptop. */
const PLAN: Record<Scene, { group?: string; cards?: CardId[]; clip?: number; clipFor?: number; clipAt?: number }> = {
  title: {},
  // What the viewer gets, said to "you" right after the hook.
  promise: { clip: 0, clipFor: 1.2 },
  teaser: {},
  approve: { clip: 1, clipFor: 0.9 },
  // One sentence, one screen per module.
  research: { group: "research", cards: ["research"] },
  content: { group: "content", cards: ["prompter"], clip: 3, clipFor: 1.0 },
  publishing: { group: "publishing", cards: ["calendar"] },
  brain: { cards: ["next"], clip: 4, clipFor: 1.0 },
  // The closing insert reuses the look-at-the-camera clip from a later moment (the typing clip looked artificial).
  "cut-typing": { clip: 0, clipAt: 2.7 },
  outro: {},
};
const slotsOf = (f: Film) => f.beats.flatMap((b, i) => { const p = PLAN[b.scene]; return p.clip === undefined ? [] : [{ from: b.start - 0.1, to: p.clipFor ? b.start - 0.1 + p.clipFor : sceneEndOf(f, i) - 0.1, clip: p.clip, at: p.clipAt ?? 1 }]; });

/** Everything written on screen, per language. `outcome`: each module ends on what the owner gets, not on a feature. */
const TEXT = {
  en: {
    title: ["ONE-PERSON", "SOCIAL MEDIA TEAM"], titleSize: [112, 88], inputs: ["Your website", "Your thoughts", "Your results"], input: "INPUT", brain: "The Team Brain",
    groups: { research: "Research", content: "Content Studio", publishing: "Publishing & Community", growth: "Growth" } as Record<string, string>,
    handoff: ["HUMAN HANDOFF", "You approve", "Nothing goes live before that"], terminal: ["$ team status", "scripts      ready", "waiting on   you"],
    roles: ["Strategist", "Researcher", "Scriptwriter", "Video editor", "Designer", "Publisher", "Community manager", "Analyst"], employees: "employees",
    scope: ["Research", "Scripts", "Recording", "Editing", "Publishing"], promise: ["Customers from posting", "about 1 hour a week"], rest: "The AI team does the rest:", ctaSub: "video walkthrough + starter AI credits", mini: { title: "3 things before you book", info: ["Price", "Time", "First step"], cap: "check these three" }, easeTitle: "Your part", ease: ["Talk", "Record", "Accept & schedule"], accept: "Accept & schedule", accepted: "Approved & scheduled", module: "Module", cta: "Comment “TEAM”",
    pain: { research: "Don’t know what to record?", content: "Hate memorizing lines?", publishing: "No time to post everywhere?" } as Record<string, string>,
    outcome: { research: "Off your plate: finding topics", content: "Off your plate: memorizing", publishing: "Off your plate: posting by hand" } as Record<string, string>,
    key: ["zero", "employees", "approve", "research", "content", "publishing", "teleprompter", "fact", "source", "never", "better", "brain", "TEAM", "customers", "hour", "minute", "automatically", "isnt", "three", "talk", "record"],
    card: {
      profile: "Business profile", site: "yourbusiness.com", chips: ["Ideal customer", "Tone of voice", "Topics"], thoughts: "Thoughts dump", note: "Clients keep asking me the same question before they book…", fresh: "New", saved: "saved to your thoughts",
      research: "Research", findings: [["What does it cost before the first visit?", "ok", "Fact · source"], ["Three mistakes people make first", "brand", "AI suggestion"], ["How long does it really take?", "ok", "Fact · source"]],
      script: "Script · hook", hook: "Don’t book anything before you check these three things.", ready: "Ready to record", prompter: "Don’t book anything before you check these three things. First, ask about", listening: "Listening",
      editor: "Editor · timeline", tracks: ["Text", "Captions", "Zooms", "Video"], publish: "Publish", when: "Thursday · 18:30", schedule: "Schedule", waiting: "Waiting for your approval",
      community: "Community", comment: "“Do I need to prepare anything before the first call?”", question: "Question", draft: "reply draft ready", toVideo: "Turn into a video",
      next: "Next round", results: "Your results", topics: ["Cost before the first visit", "Three first mistakes", "How long it takes"], best: "Works best", nextTag: "What to record next", nextIdea: "Cost, part two: what is included",
    },
  },
  pl: {
    title: ["JEDNO-OSOBOWY", "ZESPÓŁ SOCIAL MEDIA"], titleSize: [96, 80], inputs: ["Twoja strona", "Twoje myśli", "Twoje wyniki"], input: "WEJŚCIE", brain: "Mózg zespołu",
    groups: { research: "Research", content: "Studio treści", publishing: "Publikacja i społeczność", growth: "Wzrost" } as Record<string, string>,
    handoff: ["DECYZJA CZŁOWIEKA", "Ty zatwierdzasz", "Wcześniej nic nie wychodzi"], terminal: ["$ status zespołu", "scenariusze  gotowe", "czeka na     ciebie"],
    roles: ["Strateg", "Researcher", "Scenarzysta", "Montażysta", "Grafik", "Publikacja", "Opiekun społeczności", "Analityk"], employees: "pracowników",
    scope: ["Research", "Scenariusze", "Nagrywanie", "Montaż", "Publikacja"], promise: ["Klienci z publikacji", "ok. 1 godziny w tygodniu"], rest: "Resztę robi zespół AI:", ctaSub: "instrukcja wideo + budżet na start na tokeny AI", mini: { title: "3 rzeczy, zanim się umówisz", info: ["Cena", "Czas", "Pierwszy krok"], cap: "sprawdź te trzy" }, easeTitle: "Twoja część", ease: ["Mówisz", "Nagrywasz", "Akceptuj i zaplanuj"], accept: "Akceptuj i zaplanuj", accepted: "Zatwierdzone i zaplanowane", module: "Moduł", cta: "Napisz „TEAM”",
    pain: { research: "Nie wiesz, co nagrać?", content: "Nie umiesz mówić z pamięci?", publishing: "Nie masz czasu wrzucać wszędzie?" } as Record<string, string>,
    outcome: { research: "Z głowy: wymyślanie tematów", content: "Z głowy: uczenie się tekstu", publishing: "Z głowy: ręczne wrzucanie" } as Record<string, string>,
    key: ["zero", "pracowników", "pracownika", "zatwierdzisz", "research", "treści", "publikacja", "promptera", "fakt", "źródłem", "pamięć", "poprawia", "mózg", "TEAM", "klientów", "godziny", "minutę", "automatycznie", "Nie", "trzy", "mówisz", "nagrywasz", "zatwierdzasz"],
    card: {
      profile: "Profil firmy", site: "twojafirma.pl", chips: ["Idealny klient", "Ton", "Tematy"], thoughts: "Zrzut myśli", note: "Klienci ciągle pytają mnie o to samo, zanim się umówią…", fresh: "Nowa", saved: "zapisano w twoich myślach",
      research: "Research", findings: [["Ile to kosztuje przed pierwszą wizytą?", "ok", "Fakt · źródło"], ["Trzy błędy na samym początku", "brand", "Sugestia AI"], ["Ile to naprawdę trwa?", "ok", "Fakt · źródło"]],
      script: "Scenariusz · hook", hook: "Nie umawiaj niczego, zanim nie sprawdzisz tych trzech rzeczy.", ready: "Gotowy do nagrania", prompter: "Nie umawiaj niczego, zanim nie sprawdzisz tych trzech rzeczy. Po pierwsze, zapytaj o", listening: "Słucham",
      editor: "Edytor · oś czasu", tracks: ["Tekst", "Napisy", "Zbliżenia", "Wideo"], publish: "Publikacja", when: "Czwartek · 18:30", schedule: "Zaplanuj", waiting: "Czeka na twoją akceptację",
      community: "Społeczność", comment: "„Czy muszę coś przygotować przed pierwszą rozmową?”", question: "Pytanie", draft: "szkic odpowiedzi gotowy", toVideo: "Zamień w film",
      next: "Kolejna runda", results: "Twoje wyniki", topics: ["Koszt przed pierwszą wizytą", "Trzy błędy na start", "Ile to trwa"], best: "Działa najlepiej", nextTag: "Co nagrać dalej", nextIdea: "Koszt, część druga: co jest w cenie",
    },
  },
};
type Tx = (typeof TEXT)["en"];
/** A niche version keeps the film and swaps only what is said about the viewer's own work. Sample content, not client data. */
const THERAPIST: Tx = {
  ...TEXT.pl, promise: ["Klienci znajdują cię sami", TEXT.pl.promise[1]],
  mini: { title: "3 rzeczy przed pierwszą sesją", info: ["Jak wygląda", "Ile trwa", "Co przygotować"], cap: "warto to wiedzieć" },
  pain: { research: "Nie wiesz, o czym mówić?", content: "Stresuje cię kamera?", publishing: "Między sesjami nie masz czasu?" },
  outcome: { research: "Z głowy: wymyślanie tematów", content: "Z głowy: stres przed kamerą", publishing: "Z głowy: ręczne wrzucanie" },
  key: [...TEXT.pl.key, "kamera", "psychoterapeuty"],
  card: {
    ...TEXT.pl.card, site: "twojgabinet.pl",
    findings: [["Jak wygląda pierwsza sesja?", "ok", "Fakt · źródło"], ["Psycholog a psychoterapeuta", "brand", "Sugestia AI"], ["Ile trwa terapia?", "ok", "Fakt · źródło"]],
    hook: "Pierwsza sesja to nie egzamin. Oto, czego możesz się spodziewać.", prompter: "Pierwsza sesja to nie egzamin. Zanim przyjdziesz, warto wiedzieć trzy rzeczy. Po pierwsze,",
    note: "Ludzie przed pierwszą wizytą pytają mnie ciągle o to samo…", comment: "„Czy na pierwszą sesję trzeba się jakoś przygotować?”",
    topics: ["Jak wygląda pierwsza sesja", "Ile trwa terapia", "Psycholog a psychoterapeuta"], nextIdea: "Pierwsza sesja, część druga: o co zapytam",
  },
};
const TEXTS: Record<FilmLang, Tx> = { en: TEXT.en, pl: TEXT.pl, "pl-therapist": THERAPIST };

const ease = (p: number) => { const x = Math.min(1, Math.max(0, p)); return x * x * (3 - 2 * x); };
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

/** Camera for a scene at its local time: position on the map, zoom and tilt of the board. */
function target(f: Film, i: number, local: number) {
  const b = f.beats[i], p = PLAN[b.scene], span = sceneEndOf(f, i) - b.start;
  if (p.group) { const g = GROUPS.find((x) => x.id === p.group)!; return { x: g.x + GW / 2 + (g.x < 300 ? 40 : -40), y: g.y + GH / 2 - 60, s: 1.75 + 0.06 * (local / span), rx: 0 }; }
  if (b.scene === "brain") return { x: W / 2, y: 760, s: 1.45 + 0.05 * (local / span), rx: 0 };
  if (b.scene === "teaser" || b.scene === "promise" || b.scene === "approve") return { x: W / 2, y: H / 2 + 40, s: 1.04, rx: 0 };
  return { x: W / 2, y: H / 2, s: 1, rx: 0 };
}

/**
 * Captions: one to three words at a time. Their times are prepared with the voice-over: sentences are placed
 * between the pauses found in the recording, and words inside a sentence are spread by syllable count.
 */
function captionAt(f: Film, t: number) {
  const b = f.beats[beatAtOf(f, t)];
  return b.caps?.find((c) => t >= c[0] && t < c[1])?.[2] ?? "";
}

const card = "w-[78%] rounded-[14px] border border-[#dcdcea] bg-white p-3 text-left text-[#12122b] shadow-[0_18px_40px_-12px_rgba(18,18,43,0.45)]";
const tag = (tone: "ok" | "brand" | "muted") => `inline-block rounded-full px-1.5 py-0.5 text-[8.5px] font-bold ${tone === "ok" ? "bg-[#e3f6ea] text-[#167a40]" : tone === "brand" ? "bg-[#efeafe] text-[#5b2ee5]" : "bg-[#f0f0f5] text-[#6b6b80]"}`;
const bar = (w: string, tone = "#e6e6ef") => <span className="block h-[5px] rounded-full" style={{ width: w, background: tone }} />;

/** Simplified views of real product screens. The text is sample content, not customer data. */
function UiCard({ id, local, c }: { id: CardId; local: number; c: Tx["card"] }) {
  const head = (label: string) => <p className="mb-2 text-[9px] font-bold uppercase tracking-[0.12em] text-[#6b6b80]">{label}</p>;
  if (id === "site") return (
    <div className={card}>{head(c.profile)}
      <p className="rounded-md bg-[#f4f4f9] px-2 py-1 text-[10px] text-[#6b6b80]">{c.site}</p>
      <div className="mt-2 space-y-1.5">{bar("92%")}{bar("70%")}{bar("84%")}</div>
      <div className="mt-2 flex flex-wrap gap-1">{c.chips.map((x) => <span key={x} className={tag("brand")}>{x}</span>)}</div>
    </div>
  );
  if (id === "thoughts") return (
    <div className={card}>{head(c.thoughts)}
      <div className="flex items-center gap-2.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#e5484d] text-white shadow-[0_0_0_5px_rgba(229,72,77,0.18)]"><Mic size={18} /></span>
        <p className="text-[11px] font-medium leading-snug">{c.note}</p>
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-[9.5px] text-[#6b6b80]"><span className={tag("brand")}>{c.fresh}</span>{c.saved}</p>
    </div>
  );
  if (id === "research") return (
    <div className={card}>{head(c.research)}
      {c.findings.map(([q, tone, label]) => (
        <div key={q} className="flex items-center justify-between gap-2 border-t border-[#ececf3] py-1.5 first:border-t-0"><span className="text-[10.5px] font-medium leading-tight">{q}</span><span className={`${tag(tone as "ok")} shrink-0`}>{label}</span></div>
      ))}
    </div>
  );
  if (id === "script") return (
    <div className={card}>{head(c.script)}
      <p className="text-[12px] font-bold leading-snug">{c.hook}</p>
      <div className="mt-2 space-y-1.5">{bar("96%")}{bar("88%")}{bar("62%")}</div>
      <p className="mt-2"><span className={tag("ok")}>{c.ready}</span></p>
    </div>
  );
  if (id === "prompter") {
    const words = c.prompter.split(" "), on = Math.floor(local * 3.2);
    return (
      <div className="flex w-[84%] items-end justify-center gap-2">
        {/* What you see: yourself behind the script, right under the lens */}
        <div className="relative aspect-[9/17] w-[45%] overflow-hidden rounded-[20px] border-[4px] border-[#1b1b2a] bg-[#0d0d16] shadow-[0_18px_40px_-12px_rgba(18,18,43,0.6)]">
          <video data-card-video src="/media/shorts/phone-front.mp4" poster="/media/shorts/phone-front.jpg" muted loop playsInline preload="auto" className="absolute inset-0 size-full object-cover" />
          <span className="absolute left-1/2 top-1.5 size-1.5 -translate-x-1/2 rounded-full bg-black" />
          <p className="absolute inset-x-1.5 top-4 rounded-lg bg-black/75 p-1.5 text-[9.5px] font-semibold leading-[1.35] text-white">{words.map((w, i) => <span key={i} className={i < on ? "text-white/40" : i === on ? "underline decoration-[#a990ff] decoration-2 underline-offset-2" : ""}>{w} </span>)}</p>
          <p className="absolute inset-x-0 bottom-9 flex items-center justify-center gap-1 text-[8.5px] text-white"><span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5"><Mic size={9} className="text-[#a990ff]" />{c.listening}</span></p>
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
    <div className={card}>{head(c.editor)}
      {[["8%", "34%", "#7c3aed"], ["0%", "92%", "#f59e0b"], ["30%", "40%", "#0284c7"], ["0%", "100%", "#8f7af0"]].map(([left, w, col], k) => { const l = c.tracks[k]; return (
        <div key={l} className="mb-1 flex items-center gap-2"><span className="w-11 text-[8.5px] text-[#6b6b80]">{l}</span><span className="relative h-3 flex-1 rounded bg-[#f1f1f6]"><span className="absolute inset-y-0 rounded" style={{ left, width: w, background: col }} /></span></div>
      ); })}
    </div>
  );
  if (id === "calendar") return (
    <div className={card}>{head(c.publish)}
      <div className="flex flex-wrap gap-1">{["TikTok", "Instagram", "YouTube"].map((x) => <span key={x} className="inline-flex items-center gap-1 rounded-full border border-[#5b2ee5] bg-[#efeafe] px-2 py-0.5 text-[9.5px] font-semibold text-[#5b2ee5]"><Check size={9} />{x}</span>)}</div>
      <p className="mt-2 rounded-md bg-[#f4f4f9] px-2 py-1 text-[10px]">{c.when}</p>
      <p className="mt-2 flex gap-1.5"><span className="rounded-md bg-[#5b2ee5] px-2 py-1 text-[9.5px] font-bold text-white">{c.schedule}</span><span className={tag("muted")}>{c.waiting}</span></p>
    </div>
  );
  if (id === "comment") return (
    <div className={card}>{head(c.community)}
      <p className="rounded-lg bg-[#f4f4f9] px-2 py-1.5 text-[10.5px]">{c.comment}</p>
      <p className="mt-1.5 flex items-center gap-1.5"><span className={tag("brand")}>{c.question}</span><span className="text-[9.5px] text-[#6b6b80]">{c.draft}</span></p>
      <div className="mt-1.5 space-y-1.5">{bar("90%")}{bar("58%")}</div>
      <p className="mt-2"><span className="rounded-md bg-[#12122b] px-2 py-1 text-[9.5px] font-bold text-white">{c.toVideo}</span></p>
    </div>
  );
  // The brain learns: results come in, the best topic is singled out, and it becomes the next thing to record.
  const widths = [86, 38, 57], pick = ease((local - 1.9) / 0.25), idea = ease((local - 2.7) / 0.3);
  return (
    <div className={card}>{head(c.next)}
      <p className="mb-1 text-[9.5px] font-bold text-[#6b6b80]">{c.results}</p>
      {c.topics.map((x, k) => { const g = ease((local - 0.5 - k * 0.3) / 0.6), top = k === 0; return (
        <div key={x} className="mb-1.5 rounded-lg px-1.5 py-1" style={{ background: top ? `rgba(31,157,85,${0.13 * pick})` : "transparent", opacity: top ? 1 : 1 - 0.45 * pick }}>
          <p className="flex items-center justify-between gap-2 text-[10.5px] font-semibold leading-tight"><span>{x}</span>{top && <span className={`${tag("ok")} shrink-0`} style={{ opacity: pick, transform: `scale(${0.6 + 0.4 * pick})` }}>{c.best}</span>}</p>
          <span className="mt-1 block h-[7px] overflow-hidden rounded-full bg-[#ececf3]"><span className="block h-full rounded-full" style={{ width: `${widths[k] * g}%`, background: top && pick > 0.5 ? "#1f9d55" : "#8f7af0" }} /></span>
        </div>
      ); })}
      <p className="flex justify-center text-[#5b2ee5]" style={{ opacity: ease((local - 2.3) / 0.25), transform: `translateY(${(1 - ease((local - 2.3) / 0.25)) * -8}px)` }}><ArrowDown size={16} strokeWidth={3} /></p>
      <div className="mt-0.5 rounded-xl border-2 border-[#5b2ee5] bg-[#efeafe] px-2 py-1.5" style={{ opacity: idea, transform: `scale(${0.88 + 0.12 * idea})`, boxShadow: `0 0 0 ${4 * Math.max(0, Math.sin((local - 2.7) * 5))}px rgba(91,46,229,0.18)` }}>
        <p className="text-[8.5px] font-extrabold uppercase tracking-[0.1em] text-[#5b2ee5]">{c.nextTag}</p>
        <p className="text-[11px] font-bold leading-tight">{c.nextIdea}</p>
      </div>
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
export function ShortsDemo({ nodes, clips, labels, lang = "en" }: { nodes: DemoNode[]; clips: DemoClip[]; labels: { play: string; pause: string }; lang?: FilmLang }) {
  const F = FILMS[lang], X = TEXTS[lang], BEATS = F.beats, END = F.end;
  const SLOTS = useMemo(() => slotsOf(F), [F]);
  const sceneEnd = (n: number) => sceneEndOf(F, n);
  const KEY = useMemo(() => new Set(X.key), [X]);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const videos = useRef<(HTMLVideoElement | null)[]>([]);
  const audio = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    if (!playing) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => { const dt = (now - last) / 1000; last = now; setT((x) => (x + dt >= F.end ? 0 : x + dt)); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, F]);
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
      if (i === SLOTS[slot]?.clip && playing) { v.currentTime = SLOTS[slot].at; void v.play().catch(() => {}); } else v.pause();
    });
  }, [slot, playing, SLOTS]);

  const i = beatAtOf(F, t), beat = BEATS[i], plan = PLAN[beat.scene], local = Math.max(0, t - beat.start);
  const from = i > 0 ? target(F, i - 1, sceneEnd(i - 1) - BEATS[i - 1].start) : target(F, 0, 0), to = target(F, i, local), p = ease(local / 0.75);
  const cam = { x: lerp(from.x, to.x, p), y: lerp(from.y, to.y, p), s: lerp(from.s, to.s, p), // Text is only sharp when the board is flat, so it tilts during the move and settles flat on arrival.
    rx: p < 1 && Math.hypot(to.x - from.x, to.y - from.y) + Math.abs(to.s - from.s) * 600 > 120 ? 9 * Math.sin(Math.PI * p) : 0 };
  const dimAll = beat.scene === "teaser" || beat.scene === "promise" || beat.scene === "approve";
  const brainOn = beat.scene === "brain" || beat.scene === "outro";
  const groupOpacity = (id: string) => (dimAll ? 0.3 : plan.group ? (plan.group === id ? 1 : 0.2) : beat.scene === "brain" ? 0.45 : 1);
  const restOpacity = dimAll ? 0.3 : plan.group ? 0.28 : 1;
  const caption = captionAt(F, t);

  // Cards share the scene's time equally; each flies in, holds, and fades.
  // In a module the viewer's problem is named first (second sentence of the voice-over); the product screen answers it.
  const painFrom = plan.group ? beat.marks?.[1] : undefined, cardsFrom = plan.group && beat.marks?.[2] ? beat.marks[2] - 0.15 : 0.5;
  const cardsT = Math.max(0, local - cardsFrom), each = plan.cards ? (sceneEnd(i) - beat.start - cardsFrom - 0.1) / plan.cards.length : 1;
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
              <text x={W / 2} y={170} textAnchor="middle" fontSize={X.titleSize[0]} fontWeight={800} fill={C.ink} letterSpacing={-3}>{X.title[0]}</text>
              <text x={W / 2} y={278} textAnchor="middle" fontSize={X.titleSize[1]} fontWeight={800} fill={C.ink} letterSpacing={-2}>{X.title[1]}</text>
              {X.inputs.map((label, k) => {
                const x = 60 + k * 325;
                return (
                  <g key={label}>
                    <path d={`M${x + 155} 450 V490 H${BRAIN.x} V${BRAIN.y - 55}`} {...dash} />
                    <rect x={x} y={340} width={310} height={110} rx={18} fill={C.bg} stroke={C.line} strokeWidth={2.5} />
                    <text x={x + 22} y={382} fontSize={19} fontWeight={600} fill={C.muted} letterSpacing={1.5}>{`0${k + 1} · ${X.input}`}</text>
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
              <text x={-165} y={14} fontSize={42} fontWeight={700} fill="#fff">{X.brain}</text>
            </g>
            {/* group panels with the real departments inside */}
            {GROUPS.map((g) => {
              const on = plan.group === g.id;
              return (
                <g key={g.id} opacity={groupOpacity(g.id)}>
                  <rect x={g.x} y={g.y} width={GW} height={GH} rx={22} fill={on ? "#ffffff" : "#fafafd"} stroke={on ? C.brand : C.line} strokeWidth={on ? 4 : 2.5} filter={on ? "drop-shadow(0 18px 30px rgba(91,46,229,0.28))" : undefined} />
                  <circle cx={g.x + 32} cy={g.y + 33} r={8} fill={C.brand} />
                  <text x={g.x + 52} y={g.y + 42} fontSize={25} fontWeight={700} fill={C.ink}>{X.groups[g.id]}</text>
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
              <text x={86} y={1438} fontSize={19} fontWeight={600} fill={C.muted} letterSpacing={1.5}>{X.handoff[0]}</text>
              <text x={86} y={1486} fontSize={34} fontWeight={800} fill={C.ink}>{X.handoff[1]}</text>
              <text x={86} y={1518} fontSize={21} fill={C.muted}>{X.handoff[2]}</text>
            </g>
            <g opacity={restOpacity}>
              <rect x={570} y={1390} width={450} height={150} rx={22} fill={C.ink} />
              {X.terminal.map((line, k) => <text key={line} x={596} y={1436 + k * 38} fontSize={24} fontFamily="ui-monospace, Menlo, monospace" fill={k ? "#b7f0c8" : "#fff"}>{line}</text>)}
            </g>
          </g>
        </svg>
        {/* product screens above the active module */}
        {plan.cards && ci >= 0 && slot < 0 && local >= cardsFrom && (
          <div className="pointer-events-none absolute inset-x-0 top-[13%] flex justify-center" style={{ perspective: 700 }}>
            <div className="flex w-full justify-center" style={{ opacity: Math.min(inP, outP), transform: `translateY(${(1 - inP) * 46}px) rotateX(${(1 - inP) * -38}deg) rotateY(${(1 - inP) * (ci % 2 ? -22 : 22)}deg) scale(${0.86 + 0.14 * inP})`, transformOrigin: "50% 100%" }}>
              <UiCard id={plan.cards[ci]} local={cl} c={X.card} />
            </div>
          </div>
        )}
        {beat.scene === "outro" && local > 1.3 && (
          <p className="absolute inset-x-0 top-[81%] flex flex-col items-center gap-1.5" style={{ opacity: ease((local - 1.3) / 0.3) }}><span className="rounded-full bg-[#5b2ee5] px-6 py-2.5 text-[17px] font-extrabold text-white shadow-[0_10px_28px_-8px_rgba(91,46,229,0.8)]">{X.cta}</span><span className="rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#12122b] shadow-[0_6px_18px_-6px_rgba(18,18,43,0.4)]">{X.ctaSub}</span></p>
        )}
        {/* hook: the eight jobs of a team, crossed out as "zero employees" lands */}
        {beat.scene === "title" && local > beat.dur - 2.2 && (
          <div className="absolute inset-0 flex flex-col items-center bg-white/95 pt-[22%]" style={{ opacity: Math.min(ease((local - (beat.dur - 2.2)) / 0.2), ease((sceneEnd(i) - beat.start - local) / 0.2)) }}>
            <p className="mb-4 rounded-full bg-[#12122b] px-4 py-1.5 text-[15px] font-extrabold text-white">{X.employees}: {Math.max(0, X.roles.length - Math.max(0, Math.floor((local - (beat.dur - 1.95)) / 0.21) + 1))}</p>
            <ul className="flex flex-col items-center gap-1.5 text-center">
              {X.roles.map((r, k) => {
                // Each job is crossed out by hand: the stroke is drawn left to right, a little uneven, never the same twice.
                const drawn = ease((local - (beat.dur - 1.95 + k * 0.21)) / 0.17), w = [3, -2, 4, -3, 2, -4, 3, -2][k];
                return (
                  <li key={r} className="relative px-3 text-[19px] font-bold text-[#12122b]">
                    <span style={{ opacity: 1 - 0.5 * drawn }}>{r}</span>
                    <svg className="absolute -inset-x-1 top-0 h-full w-[calc(100%+0.5rem)]" viewBox="0 0 100 20" preserveAspectRatio="none" style={{ clipPath: `inset(-20% ${100 - drawn * 100}% -20% 0)` }}>
                      <path d={`M1 ${11 + w * 0.4} C 22 ${9 - w}, 41 ${13 + w}, 60 ${10 - w * 0.6} S 88 ${12 + w * 0.7}, 99 ${9 - w * 0.5}`} fill="none" stroke="#e5484d" strokeWidth={3.2} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                    </svg>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {/* ease: it looks like a lot, the owner's part is three verbs */}
        {beat.scene === "teaser" && (
          <div className="absolute inset-x-0 top-[24%] flex flex-col items-center gap-2.5">
            <p className="rounded-full bg-white px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#5b2ee5] shadow-[0_6px_18px_-6px_rgba(18,18,43,0.4)]" style={{ opacity: ease((local - beat.dur * 0.42) / 0.2) }}>{X.easeTitle}</p>
            {X.ease.map((x, k) => { const a = ease((local - beat.dur * (0.6 + k * 0.13)) / 0.2); return (
              <p key={x} className="flex w-[62%] items-center gap-3 rounded-2xl px-4 py-2.5 text-[20px] font-extrabold leading-[1.05] text-white" style={{ opacity: a, transform: `translateY(${(1 - a) * 14}px) scale(${0.9 + 0.1 * a})`, backgroundImage: "linear-gradient(115deg, #4520c8 0%, #5b2ee5 30%, #7a45ee 62%, #a266f5 100%)", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.28), 0 14px 28px -10px rgba(91,46,229,0.85)" }}>
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white/25 text-[14px]">{k + 1}</span>{x}
              </p>
            ); })}
          </div>
        )}
        {/* promise: the outcome and the time it costs, then what the team takes off the owner's plate */}
        {beat.scene === "promise" && slot < 0 && (() => {
          const rest = beat.rest ?? beat.dur * 0.75, a = ease((local - 1.25) / 0.2), b2 = ease((local - 1.25 - (rest - 1.25) * 0.5) / 0.2), r = ease((local - rest + 0.1) / 0.25);
          const icons = [Search, PenLine, Video, Scissors, Send];
          return (
            <div className="absolute inset-x-0 top-[8%] flex flex-col items-center px-4">
              {/* outcome and price in time; they fold into one line when the team's list arrives */}
              <div className="flex flex-col items-center gap-2.5" style={{ transform: `translateY(${-r * 22}px) scale(${1 - 0.3 * r})`, transformOrigin: "50% 0%" }}>
                <p className="rounded-2xl bg-white px-4 py-2 text-center text-[21px] font-extrabold leading-tight text-[#12122b] shadow-[0_14px_30px_-12px_rgba(18,18,43,0.5)]" style={{ opacity: a * (1 - r), transform: `translateY(${(1 - a) * 14}px)`, marginBottom: -r * 52 }}>{X.promise[0]}</p>
                <p className="rounded-2xl px-5 py-2.5 text-center text-[24px] font-extrabold leading-tight text-white" style={{ opacity: b2, transform: `scale(${0.85 + 0.15 * b2})`, backgroundImage: "linear-gradient(115deg, #4520c8 0%, #5b2ee5 30%, #7a45ee 62%, #a266f5 100%)", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.28), 0 16px 30px -10px rgba(91,46,229,0.9)" }}>{X.promise[1]}</p>
              </div>
              <p className="-mt-1 mb-2 rounded-full bg-white px-3 py-1 text-[13px] font-extrabold uppercase tracking-[0.1em] text-[#5b2ee5] shadow-[0_6px_18px_-6px_rgba(18,18,43,0.4)]" style={{ opacity: r }}>{X.rest}</p>
              <ul className="flex w-[70%] flex-col gap-1.5">
                {X.scope.map((x, k) => { const c = ease((local - rest - 0.1 - k * 0.24) / 0.16), Icon = icons[k]; return (
                  <li key={x} className="flex items-center gap-3 rounded-2xl px-3 py-1.5 text-[19px] font-extrabold leading-none text-white" style={{ opacity: c, transform: `translateX(${(1 - c) * -26}px) scale(${0.9 + 0.1 * c})`, backgroundImage: "linear-gradient(115deg, #4520c8 0%, #5b2ee5 30%, #7a45ee 62%, #a266f5 100%)", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.28), 0 12px 24px -10px rgba(91,46,229,0.9)" }}>
                    <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-white/22"><Icon size={18} strokeWidth={2.4} /></span>{x}
                  </li>
                ); })}
              </ul>
            </div>
          );
        })()}
        {/* objection: the finished film waits in the phone; nothing leaves until the owner taps the green button */}
        {beat.scene === "approve" && slot < 0 && (() => {
          const span = sceneEnd(i) - beat.start, click = span - 0.75, m = local - 0.95, a = ease(m / 0.25), go = ease((local - (click - 0.9)) / 0.8), pressed = local > click && local < click + 0.14, done = local > click + 0.14;
          // The mini film has its own edit: a punch-in, a cut back, a headline, an infographic and captions.
          const cut = m < 0.9 ? 0 : m < 2.0 ? 1 : 2, zoom = [1.02 + 0.03 * m, 1.42, 1.16][cut], flash = Math.max(0, 1 - Math.abs(m - 0.9) / 0.09, 1 - Math.abs(m - 2.0) / 0.09), info = ease((m - 0.95) / 0.25) * (1 - ease((m - 1.95) / 0.15));
          return (
            <div className="absolute inset-x-0 top-[7%] flex flex-col items-center gap-3" style={{ opacity: a }}>
              <div className="relative aspect-[9/16] w-[47%] overflow-hidden rounded-[22px] border-[4px] border-[#1b1b2a] bg-[#0d0d16] shadow-[0_22px_44px_-12px_rgba(18,18,43,0.7)]" style={{ transform: `translateY(${(1 - a) * 18}px)` }}>
                <video data-card-video src="/media/shorts/phone-front.mp4" poster="/media/shorts/phone-front.jpg" muted loop playsInline preload="auto" className="absolute inset-0 size-full object-cover" style={{ transform: `scale(${zoom}) translateY(${cut === 1 ? 6 : 0}%)` }} />
                <span className="absolute inset-0 bg-white" style={{ opacity: flash * 0.85 }} />
                <p className="absolute inset-x-2 top-3 rounded-lg bg-[#5b2ee5] px-2 py-1 text-center text-[11px] font-extrabold leading-tight text-white" style={{ opacity: ease((m - 0.2) / 0.2), transform: `translateY(${(1 - ease((m - 0.2) / 0.2)) * -10}px)` }}>{X.mini.title}</p>
                <div className="absolute right-1.5 top-[30%] w-[52%] rounded-lg bg-white p-1.5 shadow-[0_8px_18px_-6px_rgba(0,0,0,0.6)]" style={{ opacity: info, transform: `translateX(${(1 - info) * 30}px)` }}>
                  {X.mini.info.map((x, k) => <p key={x} className="flex items-center gap-1 py-[1px] text-[8.5px] font-bold text-[#12122b]"><span className="grid size-3 place-items-center rounded-full bg-[#5b2ee5] text-[7px] text-white">{k + 1}</span>{x}</p>)}
                </div>
                <p className="absolute inset-x-1 bottom-7 text-center text-[11px] font-extrabold leading-none text-white" style={{ WebkitTextStroke: "3px #000", paintOrder: "stroke fill" }}>{X.mini.cap.split(" ").slice(0, 1 + Math.floor(Math.max(0, m) * 1.6) % 3).join(" ")}</p>
                <span className="absolute inset-x-2 bottom-2.5 h-[3px] overflow-hidden rounded-full bg-white/30"><span className="block h-full rounded-full bg-white" style={{ width: `${Math.min(100, Math.max(0, m / (span - 0.95)) * 100)}%` }} /></span>
              </div>
              <p className="relative inline-flex items-center gap-2 whitespace-nowrap rounded-2xl px-5 py-3 text-[18px] font-extrabold leading-none text-white" style={{ transform: `scale(${pressed ? 0.92 : 1})`, backgroundImage: done ? "linear-gradient(115deg, #0f6b33, #16803f 55%, #1f9d55)" : "linear-gradient(115deg, #16803f, #1f9d55 55%, #37c878)", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.28), 0 16px 30px -10px rgba(31,157,85,0.9)" }}>
                {done ? <Check size={19} strokeWidth={3} /> : <CalendarCheck size={18} strokeWidth={2.6} />}{done ? X.accepted : X.accept}
                {done && <span className="absolute inset-0 rounded-2xl border-2 border-[#1f9d55]" style={{ opacity: 1 - ease((local - click - 0.14) / 0.45), transform: `scale(${1 + 0.35 * ease((local - click - 0.14) / 0.45)})` }} />}
                {/* a finger, not a mouse: this is tapped on a phone */}
                <Pointer size={40} strokeWidth={1.8} className="absolute" style={{ left: `${lerp(100, 74, go)}%`, top: `${lerp(260, 58, go)}%`, color: "#12122b", fill: "#fff", filter: "drop-shadow(0 4px 6px rgba(18,18,43,0.45))", transform: `scale(${pressed ? 0.88 : 1})`, opacity: ease((local - (click - 1.0)) / 0.2) }} />
              </p>
            </div>
          );
        })()}
        {plan.group && painFrom !== undefined && slot < 0 && local >= painFrom - 0.1 && local < cardsFrom + 0.2 && (() => {
          const a = Math.min(ease((local - painFrom + 0.1) / 0.18), ease((cardsFrom + 0.2 - local) / 0.2));
          return (
            <p className="absolute inset-x-0 top-[22%] flex justify-center px-5" style={{ opacity: a, transform: `scale(${0.85 + 0.15 * a}) rotate(${(1 - a) * -3}deg)` }}>
              <span className="rounded-2xl border-2 border-[#e5484d] bg-white px-4 py-2.5 text-center text-[21px] font-extrabold leading-[1.1] text-[#12122b] shadow-[0_16px_34px_-12px_rgba(229,72,77,0.6)]">{X.pain[plan.group]}</span>
            </p>
          );
        })()}
        {/* where we are: module counter and progress */}
        {plan.group && (() => {
          const order = ["research", "content", "publishing"], n = order.indexOf(plan.group), a = ease(local / 0.3);
          return (
            <div className="absolute inset-x-0 top-[4.5%] flex flex-col items-center gap-1.5" style={{ opacity: a }}>
              <p className="rounded-full bg-[#12122b] px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-white">{X.module} {n + 1} / 3</p>
              <p className="flex w-[46%] gap-1">{order.map((o, k) => <span key={o} className="h-1 flex-1 overflow-hidden rounded-full bg-[#dcdcea]"><span className="block h-full rounded-full bg-[#5b2ee5]" style={{ width: `${k < n ? 100 : k === n ? Math.min(100, (local / (sceneEnd(i) - beat.start)) * 100) : 0}%` }} /></span>)}</p>
            </div>
          );
        })()}
        {plan.group && sceneEnd(i) - beat.start - local < 1.9 && (
          <p className="absolute inset-x-0 top-[61%] flex justify-center" style={{ opacity: ease((1.9 - (sceneEnd(i) - beat.start - local)) / 0.2) }}>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1f9d55] px-3.5 py-1.5 text-[14px] font-extrabold text-white shadow-[0_10px_24px_-8px_rgba(31,157,85,0.8)]"><ArrowRight size={15} />{X.outcome[plan.group]}</span>
          </p>
        )}
        {clips.map((c, k) => (
          <video key={c.id} data-clip={k} ref={(el) => { videos.current[k] = el; }} src={c.src} poster={c.poster} muted playsInline preload="auto" className={`absolute inset-0 size-full object-cover ${SLOTS[slot]?.clip === k ? "opacity-100" : "pointer-events-none opacity-0"}`} />
        ))}
        {/* burned-in caption, in the safe zone above the platform UI */}
        <p className="pointer-events-none absolute inset-x-3 top-[71%] text-center text-[24px] font-extrabold leading-none text-white" style={{ WebkitTextStroke: "5px #000", paintOrder: "stroke fill" }}>
          {caption.split(" ").map((w, k) => { const bare = w.replace(/[^\p{L}]/gu, ""); return <span key={k} style={KEY.has(bare) || (KEY.has(bare.toLowerCase()) && bare !== "team" && bare !== "zespół") ? { color: "#ffd84d" } : undefined}>{w} </span>; })}
        </p>
      </div>
      <audio ref={audio} src={VOICE[lang]} preload="auto" />
      <div className="mx-auto mt-3 flex w-full max-w-[360px] items-center gap-3">
        <button type="button" onClick={() => setPlaying((x) => !x)} aria-label={playing ? labels.pause : labels.play} className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-bg">{playing ? <Pause size={20} /> : <Play size={20} />}</button>
        <input type="range" aria-label={labels.play} min={0} max={END} step={0.05} value={t} onChange={(e) => { setPlaying(false); setT(Number(e.target.value)); }} className="h-8 min-w-0 flex-1 accent-[var(--brand)]" />
        <span className="w-20 shrink-0 text-right font-mono text-sm text-muted">{t.toFixed(1)} / {END.toFixed(1)}</span>
      </div>
    </div>
  );
}
