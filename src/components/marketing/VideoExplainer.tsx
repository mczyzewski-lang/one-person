"use client";
import { useRef } from "react";
import { Clapperboard } from "lucide-react";
import type { ExplainerVideo } from "@/lib/config/explainer";
import { track } from "@/lib/analytics/events";

export function VideoExplainer({ video, locale, pendingTitle, pendingBody, chaptersLabel, chapters }: {
  video: ExplainerVideo | null; locale: string; pendingTitle: string; pendingBody: string; chaptersLabel: string; chapters: string[];
}) {
  const started = useRef(false);
  if (video) {
    return (
      <video
        controls playsInline preload="none" poster={video.poster}
        className="mx-auto aspect-video w-full max-w-4xl rounded-card border border-line bg-black"
        onPlay={() => { if (!started.current) { started.current = true; track("Video Explainer Started", { locale }); } }}
        onEnded={() => track("Video Explainer Completed", { locale })}
      >
        <source src={video.src} />
        {video.captions && <track kind="captions" src={video.captions} srcLang={locale} default />}
      </video>
    );
  }
  return (
    <div className="mx-auto grid w-full max-w-4xl gap-6 rounded-card border border-dashed border-line-strong bg-subtle p-6 sm:grid-cols-[1.1fr_1fr] sm:p-10">
      <div>
        <span className="mb-4 grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand-ink"><Clapperboard size={24} aria-hidden="true" /></span>
        <h3 className="text-xl font-semibold">{pendingTitle}</h3>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">{pendingBody}</p>
      </div>
      <div>
        <p className="mb-3 text-[13px] font-semibold uppercase tracking-[0.1em] text-muted">{chaptersLabel}</p>
        <ol className="space-y-2 text-[15px]">
          {chapters.map((c, i) => (
            <li key={c} className="flex gap-3"><span className="font-mono text-xs leading-6 text-muted">{String(i + 1).padStart(2, "0")}</span>{c}</li>
          ))}
        </ol>
      </div>
    </div>
  );
}
