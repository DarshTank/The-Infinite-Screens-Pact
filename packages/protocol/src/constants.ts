import type { Settings } from "./schema";

/** Default lead time between writing a command and executing it. */
export const COMMAND_LEAD_MS = 700;
/** The rules accept executeAt up to now + this. */
export const MAX_EXECUTE_AHEAD_MS = 10_000;

/** A command up to this late is executed at once; later means hard re-sync. */
export const LATE_TOLERANCE_MS = 3_000;
/** No auto-correct during this window after a command. */
export const POST_COMMAND_QUIET_MS = 3_000;
/** Hard re-sync resumes this far ahead of the moment it is scheduled. */
export const HARD_RESYNC_LEAD_MS = 1_500;

export const DEFAULT_SETTINGS: Settings = {
  autoCorrect: true,
  driftToleranceMs: 300,
  heartbeatMs: 2_000,
};

export const SETTINGS_LIMITS = {
  driftToleranceMs: { min: 100, max: 1_000 },
  heartbeatMs: { min: 1_000, max: 5_000 },
} as const;

/** Auto-correct bands (agent side). */
export const AUTO_CORRECT = {
  /** Within this, a rate nudge returns to 1.0. */
  settleMs: 100,
  /** Above this, rate nudging stops and a hard re-sync is scheduled. */
  hardResyncMs: 3_000,
  catchUpRate: 1.05,
  slowDownRate: 0.95,
} as const;

/** Gap badge thresholds (controller side). */
export const GAP_BANDS = {
  syncBelowMs: 300,
  driftUpToMs: 2_000,
} as const;

export const USER_OFFSET_LIMITS = { min: -60_000, max: 60_000, step: 100 } as const;
export const RATE_LIMITS = { min: 0.25, max: 4 } as const;

/** Agents PUT presence with lastSeen this often. */
export const AGENT_PRESENCE_INTERVAL_MS = 20_000;
/** Controllers treat agent presence older than this as offline. */
export const AGENT_PRESENCE_STALE_MS = 45_000;
/** Show "last heartbeat N s ago" past this age. */
export const HEARTBEAT_STALE_MS = 6_000;

/** Agent clock sync. */
export const CLOCK_SYNC = { samples: 7, intervalMs: 10 * 60_000 } as const;

/** Fingerprint: size + SHA-256 of first and last chunk + duration. */
export const FINGERPRINT_CHUNK_BYTES = 4 * 1024 * 1024;

export const COMMAND_HISTORY_LIMIT = 10;
