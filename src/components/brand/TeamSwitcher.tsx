import { Check, ChevronDown, MessagesSquare } from "lucide-react";

/**
 * The team switcher, shared by the app sidebar and the site menu so both look and behave the same.
 * Social Media is the only team that exists today; the others are listed as coming soon.
 */
export function TeamSwitcher({ label, current, soon, soonLabel, className = "" }: { label: string; current: string; soon: string[]; soonLabel: string; className?: string }) {
  return (
    <details className={`group relative ${className}`}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 rounded-control border border-line-strong bg-surface px-2 shadow-sm transition-colors hover:border-brand group-open:border-brand [&::-webkit-details-marker]:hidden">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-grad-brand text-white"><MessagesSquare size={17} aria-hidden="true" /></span>
        <span className="min-w-0 flex-1 text-[14px] font-semibold leading-tight" title={label}>{current}</span>
        <ChevronDown size={16} className="shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <ul className="absolute inset-x-0 top-full z-50 mt-1 rounded-control border border-line bg-surface p-1 shadow-card">
        <li className="flex min-h-10 items-center justify-between gap-2 rounded-lg bg-brand-soft px-2.5 text-[15px] font-semibold text-brand-ink">{current}<Check size={16} aria-hidden="true" /></li>
        {soon.map((name) => (
          <li key={name} className="flex min-h-10 items-center justify-between gap-2 px-2.5 text-[15px] text-muted">
            <span className="min-w-0 py-1.5 leading-tight">{name}</span><span className="shrink-0 rounded-full border border-line px-1.5 py-0.5 text-[10px] uppercase tracking-wide">{soonLabel}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
