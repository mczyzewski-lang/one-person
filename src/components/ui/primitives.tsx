import type { ReactNode } from "react";

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "ok" | "brand" | "warn"; children: ReactNode }) {
  const tones = {
    neutral: "bg-subtle text-muted border-line",
    ok: "bg-ok-soft text-ok border-transparent",
    brand: "bg-brand-soft text-brand-ink border-transparent",
    warn: "bg-warn-soft text-warn border-transparent",
  };
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[13px] font-medium ${tones[tone]}`}>{children}</span>;
}

export function Card({ className = "", children }: { className?: string; children: ReactNode }) {
  return <div className={`rounded-card border border-line bg-surface ${className}`}>{children}</div>;
}

export function Section({ id, className = "", children }: { id?: string; className?: string; children: ReactNode }) {
  return (
    <section id={id} className={`px-4 py-16 sm:px-6 sm:py-24 ${className}`}>
      <div className="mx-auto w-full max-w-6xl">{children}</div>
    </section>
  );
}

export function SectionHeading({ eyebrow, title, sub, center = false }: { eyebrow?: string; title: string; sub?: string; center?: boolean }) {
  return (
    <div className={`mb-10 max-w-3xl sm:mb-14 ${center ? "mx-auto text-center" : ""}`}>
      {eyebrow && <p className="mb-3 text-[13px] font-semibold uppercase tracking-[0.14em] text-brand-ink">{eyebrow}</p>}
      <h2 className="text-[32px] font-semibold leading-[1.1] sm:text-5xl">{title}</h2>
      {sub && <p className="mt-4 text-lg leading-relaxed text-muted sm:text-xl">{sub}</p>}
    </div>
  );
}

/** Honest empty / not-yet-available state used across the app. */
export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-card border border-dashed border-line-strong bg-subtle px-6 py-12 text-center">
      {icon && <div className="mb-4 text-muted">{icon}</div>}
      <h2 className="text-xl font-semibold">{title}</h2>
      {body && <p className="mt-2 max-w-md text-muted">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "danger"; children: ReactNode }) {
  const tones = { info: "bg-brand-soft text-ink", warn: "bg-warn-soft text-ink", danger: "bg-danger-soft text-ink" };
  return <div role={tone === "danger" ? "alert" : "status"} className={`rounded-control px-4 py-3 text-[15px] leading-snug ${tones[tone]}`}>{children}</div>;
}

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: string; error?: string | null; children: ReactNode; htmlFor: string }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-[15px] font-medium">{label}</label>
      {children}
      {hint && !error && <p className="mt-1.5 text-sm text-muted">{hint}</p>}
      {error && <p className="mt-1.5 text-sm text-danger" role="alert">{error}</p>}
    </div>
  );
}

export const inputClass =
  "block w-full min-h-12 rounded-control border border-line-strong bg-surface px-3.5 text-base text-ink placeholder:text-muted " +
  "focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30";
