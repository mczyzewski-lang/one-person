import { useId } from "react";

/**
 * OnePerson AI monogram: the digit 1, a round head and a quarter-circle body.
 * The construction follows the supplied logotype exactly — do not replace it
 * with a generic person icon.
 */
export function LogoMark({ size = 32, mono = false, className }: { size?: number; mono?: boolean; className?: string }) {
  const id = useId();
  const fill = mono ? "currentColor" : `url(#${id})`;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className={className}>
      {!mono && (
        <defs>
          <linearGradient id={id} x1="20" y1="0" x2="80" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#8b5cf6" />
            <stop offset="0.55" stopColor="#5b2ee5" />
            <stop offset="1" stopColor="#4420c4" />
          </linearGradient>
        </defs>
      )}
      <path fill={fill} d="M41 5 L4 32 Q2 33.5 2 36 V43 Q2 45 4 45 H30 V93 Q30 95 32 95 H43 Q45 95 45 93 V9 Q45 5 41 5 Z" />
      <circle fill={fill} cx="73" cy="25" r="20" />
      <path fill={fill} d="M50 54 Q50 52 52 52 H56 A42 42 0 0 1 98 94 Q98 95 97 95 H52 Q50 95 50 93 Z" />
    </svg>
  );
}

export function Logo({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap font-semibold tracking-tight text-ink ${className}`}>
      <LogoMark size={size} />
      <span style={{ fontSize: size * 0.68 }}>
        OnePerson <span className="text-muted">AI</span>
      </span>
    </span>
  );
}
