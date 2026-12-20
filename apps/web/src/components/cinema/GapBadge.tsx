import { formatGapSeconds, gradeGap, type GapGrade } from "@pact/protocol";

const LOOK: Record<GapGrade, { text: string; color: string }> = {
  sync: { text: "In sync", color: "var(--grade-sync)" },
  drift: { text: "Drifting", color: "var(--grade-drift)" },
  break: { text: "Out of sync", color: "var(--grade-break)" },
};

/** The gap between the two laptops in seconds, graded. */
export function GapBadge({ gapMs }: { gapMs: number | null }) {
  if (gapMs === null) {
    return (
      <div className="flex flex-col items-center gap-1 text-celluloid-dim">
        <span className="timecode text-2xl">–.– s</span>
        <span className="label text-[11px]">No gap yet</span>
      </div>
    );
  }
  const grade = gradeGap(gapMs);
  const look = LOOK[grade];
  return (
    <div
      className="flex flex-col items-center gap-1"
      aria-label={`Gap ${formatGapSeconds(gapMs)} seconds, ${look.text}`}
    >
      <span className="timecode text-3xl" style={{ color: look.color }} aria-live="off">
        {formatGapSeconds(gapMs)} s
      </span>
      <span className="label flex items-center gap-2 text-[11px]" style={{ color: look.color }}>
        <span aria-hidden className="size-1.5 rounded-full" style={{ background: look.color }} />
        {look.text}
      </span>
    </div>
  );
}
