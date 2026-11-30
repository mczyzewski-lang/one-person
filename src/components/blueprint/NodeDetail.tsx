import { ArrowRight, Check } from "lucide-react";
import type { ResolvedBlueprint, ResolvedNode } from "@/lib/blueprint/types";

/** Shared detail view of one department; used by the desktop map and the mobile flow. */
export function NodeDetail({ node, labels }: { node: ResolvedNode; labels: ResolvedBlueprint["labels"] }) {
  const h = "mb-2 text-[13px] font-semibold uppercase tracking-[0.1em] text-muted";
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="md:col-span-2 flex flex-wrap items-center gap-2 text-[15px]">
        <span className="rounded-full border border-line bg-subtle px-3 py-1"><span className="text-muted">{labels.input}: </span>{node.input}</span>
        <ArrowRight size={16} className="shrink-0 text-brand-ink" aria-hidden="true" />
        <span className="rounded-full border border-transparent bg-brand-soft px-3 py-1"><span className="text-muted">{labels.output}: </span>{node.output}</span>
      </div>
      <div>
        <h4 className={h}>{labels.whatItDoes}</h4>
        <ul className="space-y-2">
          {node.work.map((w) => (
            <li key={w} className="flex gap-2 text-[15px] leading-snug"><Check size={18} className="mt-0.5 shrink-0 text-brand-ink" aria-hidden="true" />{w}</li>
          ))}
        </ul>
      </div>
      <div>
        <h4 className={h}>{labels.analyzes}</h4>
        <ul className="space-y-2">
          {node.analyzes.map((w) => (
            <li key={w} className="flex gap-2 text-[15px] leading-snug"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-muted" aria-hidden="true" />{w}</li>
          ))}
        </ul>
      </div>
      <div className="rounded-control border border-line bg-subtle p-4 md:col-span-2">
        <h4 className={h}>{labels.example}</h4>
        <p className="text-[15px] leading-relaxed">{node.example}</p>
      </div>
      <div>
        <h4 className={h}>{labels.feeds}</h4>
        <p className="text-[15px] leading-relaxed">{node.feeds}</p>
      </div>
      <div>
        <h4 className={h}>{labels.inApp}</h4>
        <p className="text-[15px] leading-relaxed">{node.feature}</p>
      </div>
    </div>
  );
}
