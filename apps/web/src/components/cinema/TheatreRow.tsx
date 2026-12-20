/**
 * An empty house, seen from behind: two rows of seat backs fading into the
 * dark, with the two reserved seats in the middle caught in tungsten light.
 * Original SVG; decorative.
 */

const SEAT = "M -26 0 L -26 -46 Q -26 -60 -12 -62 L 12 -62 Q 26 -60 26 -46 L 26 0 Z";

function Row({
  y,
  scale,
  count,
  spacing,
  reserved,
  opacity,
}: {
  y: number;
  scale: number;
  count: number;
  spacing: number;
  reserved: number[];
  opacity: number;
}) {
  const start = 600 - ((count - 1) * spacing) / 2;
  return (
    <g opacity={opacity}>
      {Array.from({ length: count }, (_, i) => {
        const lit = reserved.includes(i);
        const x = start + i * spacing;
        return (
          <g key={i} transform={`translate(${x} ${y}) scale(${scale})`}>
            <path
              d={SEAT}
              fill={lit ? "url(#seat-lit)" : "url(#seat)"}
              stroke={lit ? "#e8a33d" : "rgba(237,230,214,0.07)"}
              strokeWidth={lit ? 1.6 : 1}
            />
            {lit ? (
              <rect x={-7} y={-50} width={14} height={4} rx={1} fill="#e8a33d" opacity={0.7} />
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

export function TheatreRow({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 1200 170"
      preserveAspectRatio="xMidYMax slice"
      className={`pointer-events-none ${className}`}
    >
      <defs>
        <linearGradient id="seat" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1d1d21" />
          <stop offset="1" stopColor="#0a0a0b" />
        </linearGradient>
        <linearGradient id="seat-lit" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4a1a12" />
          <stop offset="1" stopColor="#140807" />
        </linearGradient>
        <radialGradient id="spill" cx="0.5" cy="1" r="0.6">
          <stop offset="0" stopColor="#e8a33d" stopOpacity="0.16" />
          <stop offset="1" stopColor="#e8a33d" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="fade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.25" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.75" stopColor="#fff" stopOpacity="1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id="edges">
          <rect width="1200" height="170" fill="url(#fade)" />
        </mask>
      </defs>
      <ellipse cx="600" cy="170" rx="260" ry="120" fill="url(#spill)" />
      <g mask="url(#edges)">
        <Row y={96} scale={0.78} count={17} spacing={64} reserved={[]} opacity={0.55} />
        <Row y={172} scale={1.15} count={12} spacing={92} reserved={[5, 6]} opacity={1} />
      </g>
    </svg>
  );
}
