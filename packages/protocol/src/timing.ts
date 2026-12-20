import { GAP_BANDS } from "./constants";
import type { Command, PlaybackState } from "./schema";

/** VLC's HTTP seek takes whole seconds, so every positionMs written is rounded. */
export function roundToWholeSecond(ms: number): number {
  return Math.max(0, Math.round(ms / 1000) * 1000);
}

/**
 * A laptop's live position as a controller estimates it:
 * positionMs + (playing ? (serverNow - reportedAt) * rate : 0).
 */
export function estimatePosition(state: PlaybackState, serverNow: number): number {
  if (!state.playing) return state.positionMs;
  const elapsed = Math.max(0, serverNow - state.reportedAt);
  return state.positionMs + elapsed * state.rate;
}

/** The room timeline: where the movie should be, given the last command. */
export interface RoomTimeline {
  /** Position at `anchorAt`. */
  positionMs: number;
  anchorAt: number;
  playing: boolean;
  rate: number;
}

/**
 * Advance the room timeline with a command. The last `play`, or a `seek` /
 * `nudge` while playing, defines a running timeline; `pause` freezes it.
 * Track and rate commands do not move it.
 */
export function applyCommandToTimeline(
  prev: RoomTimeline | null,
  cmd: Command,
): RoomTimeline | null {
  switch (cmd.type) {
    case "play":
      return { positionMs: cmd.positionMs, anchorAt: cmd.executeAt, playing: true, rate: 1 };
    case "pause":
      return { positionMs: cmd.positionMs, anchorAt: cmd.executeAt, playing: false, rate: 1 };
    case "seek":
    case "nudge":
      return {
        positionMs: cmd.positionMs,
        anchorAt: cmd.executeAt,
        playing: prev?.playing ?? false,
        rate: 1,
      };
    default:
      return prev;
  }
}

/** expected(t) = positionMs + (t - anchorAt) * rate while playing. */
export function expectedPosition(timeline: RoomTimeline, serverNow: number): number {
  if (!timeline.playing) return timeline.positionMs;
  return timeline.positionMs + Math.max(0, serverNow - timeline.anchorAt) * timeline.rate;
}

export type GapGrade = "sync" | "drift" | "break";

export function gradeGap(gapMs: number): GapGrade {
  const g = Math.abs(gapMs);
  if (g < GAP_BANDS.syncBelowMs) return "sync";
  if (g <= GAP_BANDS.driftUpToMs) return "drift";
  return "break";
}

/** Gap in seconds to one decimal place, e.g. "0.4". */
export function formatGapSeconds(gapMs: number): string {
  return (Math.abs(gapMs) / 1000).toFixed(1);
}

/** HH:MM:SS, always two-digit hours so the width never changes. */
export function formatTimecode(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}

/**
 * Parse "HH:MM:SS", "MM:SS" or "SS" into ms. Returns null when malformed or
 * when it lies beyond `maxMs` (the movie length).
 */
export function parseTimecode(input: string, maxMs?: number): number | null {
  const trimmed = input.trim();
  if (!/^\d{1,3}(:\d{1,2}){0,2}$/.test(trimmed)) return null;
  const parts = trimmed.split(":").map(Number);
  if (parts.slice(1).some((p) => p > 59)) return null;
  while (parts.length < 3) parts.unshift(0);
  const [h = 0, m = 0, s = 0] = parts;
  const ms = ((h * 60 + m) * 60 + s) * 1000;
  if (maxMs !== undefined && ms > maxMs) return null;
  return ms;
}
