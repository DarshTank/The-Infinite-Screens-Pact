import { formatGapSeconds, GAP_BANDS, gradeGap, type GapGrade } from "@pact/protocol";

const LOOK: Record<GapGrade, { text: string; color: string }> = {
  sync: { text: "In sync", color: "var(--grade-sync)" },
  drift: { text: "Drifting", color: "var(--grade-drift)" },
  break: { text: "Out of sync", color: "var(--grade-break)" },
};

const FULL_SCALE_MS = 6_000;
const SWEEP = 90; // degrees either side of centre

/** Gap (ms, signed) to needle angle: logarithmic, so 0.1 s still moves the needle. */
export function gapAngle(gapMs: number): number {
  const t = Math.log1p(Math.abs(gapMs) / 100) / Math.log1p(FULL_SCALE_MS / 100);
  return Math.sign(gapMs) * SWEEP * Math.min(1, t);
}

const C = 100;
const R = 78;
const point = (deg: number, r = R) => {
  const a = (deg * Math.PI) / 180;
  return [C + r * Math.sin(a), C - r * Math.cos(a)] as const;
};
function arc(from: number, to: number): string {
  const [x1, y1] = point(from);
  const [x2, y2] = point(to);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${R} ${R} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

const SYNC = gapAngle(GAP_BANDS.syncBelowMs);
const DRIFT = gapAngle(GAP_BANDS.driftUpToMs);
const TICKS = [0, 100, 300, 1_000, 2_000, 4_000, 6_000].flatMap((ms) =>
  ms ? [gapAngle(ms), gapAngle(-ms)] : [0],
);

/**
 * The gap between the two laptops as an analogue sync meter: a needle over
 * graded zones, with the number and grade beneath. Left of centre means the
 * first seat is behind.
 */
export function GapMeter({ gapMs, labels }: { gapMs: number | null; labels?: [string, string] }) {
  const grade = gapMs === null ? null : gradeGap(gapMs);
  const look = grade ? LOOK[grade] : null;
  const angle = gapMs === null ? -SWEEP : gapAngle(gapMs);

  return (
    <div
      className="flex flex-col items-center"
      role="img"
      aria-label={
        gapMs === null
          ? "No gap yet"
          : `Gap ${formatGapSeconds(gapMs)} seconds, ${look?.text ?? ""}`
      }
    >
      <svg viewBox="0 0 200 118" className="w-44 overflow-visible lg:w-52" aria-hidden>
        <defs>
          <radialGradient id="meter-face" cx="0.5" cy="0.9" r="0.75">
            <stop offset="0" stopColor="#e8a33d" stopOpacity="0.1" />
            <stop offset="1" stopColor="#e8a33d" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path d={`${arc(-96, 96)} L ${C} ${C} Z`} fill="url(#meter-face)" />
        {/* graded zones */}
        <g fill="none" strokeWidth="5" strokeLinecap="butt" opacity={gapMs === null ? 0.3 : 0.9}>
          <path d={arc(-SWEEP, -DRIFT)} stroke="var(--grade-break)" />
          <path d={arc(-DRIFT, -SYNC)} stroke="var(--grade-drift)" />
          <path d={arc(-SYNC, SYNC)} stroke="var(--grade-sync)" />
          <path d={arc(SYNC, DRIFT)} stroke="var(--grade-drift)" />
          <path d={arc(DRIFT, SWEEP)} stroke="var(--grade-break)" />
        </g>
        {/* ticks */}
        <g stroke="rgba(237,230,214,0.45)" strokeWidth="1">
          {TICKS.map((t, i) => {
            const [x1, y1] = point(t, R - 9);
            const [x2, y2] = point(t, R - (t === 0 ? 17 : 13));
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />;
          })}
        </g>
        {labels ? (
          <g className="label" fontSize="8" fill="rgba(237,230,214,0.5)">
            <text x="14" y="114" textAnchor="start">
              {labels[1]} ahead
            </text>
            <text x="186" y="114" textAnchor="end">
              {labels[0]} ahead
            </text>
          </g>
        ) : null}
        {/* needle */}
        <g
          style={{
            transform: `rotate(${angle}deg)`,
            transformOrigin: `${C}px ${C}px`,
            transition: "transform 400ms var(--ease-dolly)",
          }}
        >
          <line
            x1={C}
            y1={C + 8}
            x2={C}
            y2={C - R + 4}
            stroke={look?.color ?? "var(--celluloid-dim)"}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
        <circle cx={C} cy={C} r="6" fill="#141416" stroke="var(--tungsten)" strokeWidth="1.5" />
      </svg>
      {gapMs === null ? (
        <div className="-mt-1 flex flex-col items-center gap-1 text-celluloid-dim">
          <span className="timecode text-2xl">–.– s</span>
          <span className="label text-[11px]">No gap yet</span>
        </div>
      ) : (
        <div className="-mt-1 flex flex-col items-center gap-1" style={{ color: look!.color }}>
          <span className="timecode text-3xl">{formatGapSeconds(gapMs)} s</span>
          <span className="label text-[11px]">{look!.text}</span>
        </div>
      )}
    </div>
  );
}
