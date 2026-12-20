import { GAP_BANDS } from "@pact/protocol";
import { describe, expect, it } from "vitest";
import { gapAngle } from "@/components/cinema/GapMeter";

describe("gap meter needle", () => {
  it("is centred at zero, signed, and pinned at full scale", () => {
    expect(gapAngle(0)).toBe(0);
    expect(gapAngle(400)).toBeCloseTo(-gapAngle(-400));
    expect(gapAngle(6_000)).toBe(90);
    expect(gapAngle(-60_000)).toBe(-90);
  });

  it("moves visibly for small gaps and keeps the bands in order", () => {
    expect(gapAngle(100)).toBeGreaterThan(10);
    const sync = gapAngle(GAP_BANDS.syncBelowMs);
    const drift = gapAngle(GAP_BANDS.driftUpToMs);
    expect(0).toBeLessThan(sync);
    expect(sync).toBeLessThan(drift);
    expect(drift).toBeLessThan(90);
  });
});
