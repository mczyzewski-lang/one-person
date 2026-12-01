import { useId } from "react";

/**
 * One-Person AI monogram, traced from the supplied logotype (320 × 266 grid):
 * the digit 1 with a large flag, a round head, and a quarter-circle body that
 * is wider than the head. Gaps between the three shapes are equal (23 units).
 * Do not replace it with a generic person icon.
 */
const ONE = "M121 11 L4 91 Q0 94 0 99 V130 Q0 136 6 136 H62 V260 Q62 266 68 266 H132 Q138 266 138 260 V18 Q138 8 128 8 Q124 8 121 11 Z";
const BODY = "M161 142 Q161 136 167 136 H190 A130 130 0 0 1 320 262 Q320 266 316 266 H167 Q161 266 161 260 Z";
const RATIO = 320 / 266;

export function LogoMark({ size = 32, mono = false, className }: { size?: number; mono?: boolean; className?: string }) {
  const id = useId();
  const a = mono ? "currentColor" : `url(#${id}a)`;
  const b = mono ? "currentColor" : `url(#${id}b)`;
  return (
    <svg width={size * RATIO} height={size} viewBox="0 0 320 266" aria-hidden="true" className={className}>
      {!mono && (
        <defs>
          <linearGradient id={`${id}a`} x1="170" y1="0" x2="110" y2="266" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="var(--logo-1)" />
            <stop offset="0.55" stopColor="var(--logo-2)" />
            <stop offset="1" stopColor="var(--logo-3)" />
          </linearGradient>
          <linearGradient id={`${id}b`} x1="170" y1="130" x2="320" y2="270" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="var(--logo-4)" />
            <stop offset="0.6" stopColor="var(--logo-5)" />
            <stop offset="1" stopColor="var(--logo-6)" />
          </linearGradient>
        </defs>
      )}
      <path fill={a} d={ONE} />
      <circle fill={a} cx="218" cy="57" r="57" />
      <path fill={b} d={BODY} />
    </svg>
  );
}

export function Logo({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap font-bold tracking-tight text-ink ${className}`}>
      <LogoMark size={size} />
      <span style={{ fontSize: size * 0.68 }}>
        One-Person <span className="font-semibold text-muted">AI</span>
      </span>
    </span>
  );
}
