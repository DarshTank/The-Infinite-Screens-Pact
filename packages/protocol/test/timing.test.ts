import { describe, expect, it } from "vitest";
import {
  applyCommandToTimeline,
  estimatePosition,
  expectedPosition,
  formatGapSeconds,
  formatTimecode,
  gradeGap,
  parseTimecode,
  roundToWholeSecond,
  type Command,
} from "../src";

const base = { id: "x", issuedBy: "a", issuedFrom: "d", issuedAt: 0 };

describe("roundToWholeSecond", () => {
  it("rounds to the nearest second and never goes negative", () => {
    expect(roundToWholeSecond(1499)).toBe(1000);
    expect(roundToWholeSecond(1500)).toBe(2000);
    expect(roundToWholeSecond(-400)).toBe(0);
  });
});

describe("estimatePosition", () => {
  it("extrapolates while playing, scaled by rate", () => {
    const st = { positionMs: 10_000, playing: true, rate: 1.05, reportedAt: 1000 };
    expect(estimatePosition(st, 3000)).toBeCloseTo(12_100);
  });
  it("is frozen while paused", () => {
    const st = { positionMs: 10_000, playing: false, rate: 1, reportedAt: 1000 };
    expect(estimatePosition(st, 99_000)).toBe(10_000);
  });
  it("ignores reports from the future (clock skew)", () => {
    const st = { positionMs: 10_000, playing: true, rate: 1, reportedAt: 5000 };
    expect(estimatePosition(st, 4000)).toBe(10_000);
  });
});

describe("room timeline", () => {
  const play: Command = { ...base, type: "play", positionMs: 60_000, executeAt: 10_000 };
  const pause: Command = { ...base, type: "pause", positionMs: 75_000, executeAt: 25_000 };
  const seek: Command = { ...base, type: "seek", positionMs: 5_000, executeAt: 30_000 };

  it("play starts a running timeline", () => {
    const t = applyCommandToTimeline(null, play)!;
    expect(expectedPosition(t, 10_000)).toBe(60_000);
    expect(expectedPosition(t, 13_500)).toBe(63_500);
  });
  it("pause freezes it", () => {
    const t = applyCommandToTimeline(applyCommandToTimeline(null, play), pause)!;
    expect(expectedPosition(t, 99_999)).toBe(75_000);
  });
  it("seek keeps the play/pause state", () => {
    const playing = applyCommandToTimeline(applyCommandToTimeline(null, play), seek)!;
    expect(playing.playing).toBe(true);
    expect(expectedPosition(playing, 31_000)).toBe(6_000);
    const paused = applyCommandToTimeline(applyCommandToTimeline(null, pause), seek)!;
    expect(paused.playing).toBe(false);
  });
  it("track commands leave it untouched", () => {
    const t = applyCommandToTimeline(null, play);
    const next = applyCommandToTimeline(t, {
      ...base,
      type: "set_audio",
      trackId: "english",
      executeAt: 0,
    });
    expect(next).toBe(t);
  });
});

describe("gap badge", () => {
  it("grades by the spec's bands", () => {
    expect(gradeGap(0)).toBe("sync");
    expect(gradeGap(299)).toBe("sync");
    expect(gradeGap(-300)).toBe("drift");
    expect(gradeGap(2000)).toBe("drift");
    expect(gradeGap(2001)).toBe("break");
  });
  it("formats to one decimal", () => {
    expect(formatGapSeconds(-1234)).toBe("1.2");
  });
});

describe("timecodes", () => {
  it("formats HH:MM:SS with fixed width", () => {
    expect(formatTimecode(0)).toBe("00:00:00");
    expect(formatTimecode(4_364_999)).toBe("01:12:44");
  });
  it("parses and validates against the movie length", () => {
    expect(parseTimecode("01:12:44")).toBe(4_364_000);
    expect(parseTimecode("12:44")).toBe(764_000);
    expect(parseTimecode("1:61:00")).toBeNull();
    expect(parseTimecode("abc")).toBeNull();
    expect(parseTimecode("00:10:01", 600_000)).toBeNull();
    expect(parseTimecode("00:10:00", 600_000)).toBe(600_000);
  });
});
