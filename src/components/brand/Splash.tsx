/**
 * Entrance shown while the app loads: the monogram assembles itself.
 * A person (head and a full dome of shoulders) looks right and left, notices
 * the "1" on the left and walks up to it; the part of the shoulders that
 * reaches the "1" is cut away, which leaves the quarter-circle body of the
 * finished mark.
 * Pure CSS, so it plays from the first paint and removes itself.
 */
const ONE = "M121 11 L4 91 Q0 94 0 99 V130 Q0 136 6 136 H62 V260 Q62 266 68 266 H132 Q138 266 138 260 V18 Q138 8 128 8 Q124 8 121 11 Z";
const BODY = "M161 142 Q161 136 167 136 H190 A130 130 0 0 1 320 262 Q320 266 316 266 H167 Q161 266 161 260 Z";
// The whole person before the cut: a dome centred under the head, as wide as the final body is tall.
const DOME = "M60 262 A130 130 0 0 1 320 262 Q320 266 316 266 H64 Q60 266 60 262 Z";

export function Splash() {
  return (
    <div className="splash fixed inset-0 z-[100] grid place-items-center bg-bg" aria-hidden="true">
      <svg viewBox="0 0 320 266" className="h-24 overflow-visible sm:h-28">
        <defs>
          <linearGradient id="splash-a" x1="170" y1="0" x2="110" y2="266" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="var(--logo-1)" /><stop offset="0.55" stopColor="var(--logo-2)" /><stop offset="1" stopColor="var(--logo-3)" /></linearGradient>
          <linearGradient id="splash-b" x1="170" y1="130" x2="320" y2="270" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="var(--logo-4)" /><stop offset="0.6" stopColor="var(--logo-5)" /><stop offset="1" stopColor="var(--logo-6)" /></linearGradient>
          {/* Everything left of this edge belongs to the "1" and its gap. */}
          <clipPath id="splash-cut"><rect x="161" y="-40" width="700" height="346" /></clipPath>
        </defs>
        <path className="splash-one" fill="url(#splash-a)" d={ONE} />
        <g clipPath="url(#splash-cut)">
          <g className="splash-person">
            <circle className="splash-head" fill="url(#splash-a)" cx="218" cy="57" r="57" />
            <path className="splash-dome" fill="url(#splash-b)" d={DOME} />
            <path className="splash-body" fill="url(#splash-b)" d={BODY} />
          </g>
        </g>
      </svg>
    </div>
  );
}
