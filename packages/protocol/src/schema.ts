/**
 * Realtime Database message shapes for /pact.
 *
 * Single source of truth. When a message changes, update in the same commit:
 *   - this file
 *   - packages/protocol/schema.json
 *   - firebase/database.rules.template.json (+ rule tests)
 *   - agent/pact_agent/protocol.py
 *
 * All times are milliseconds. Fields ending in `At` are Firebase server time.
 */

export const ROOT = "pact" as const;

export const PATHS = {
  root: ROOT,
  members: `${ROOT}/members`,
  presence: `${ROOT}/presence`,
  agents: `${ROOT}/agents`,
  state: `${ROOT}/state`,
  command: `${ROOT}/command`,
  acks: `${ROOT}/acks`,
  settings: `${ROOT}/settings`,
  clock: `${ROOT}/clock`,
} as const;

export type Uid = string;

/**
 * The guest list, a sibling of /pact. Only the owner reads or writes it (from
 * Settings); a guest may read just their own entry, which is how the app knows
 * them. The agent never touches it. Keys come from emailKey().
 */
export const ALLOW_ROOT = "allow" as const;

export interface GuestEntry {
  /** Shown in the booth, 1 to 40 characters. */
  name: string;
  addedAt: number;
}

/** Firebase keys cannot hold dots: lower-case the address and write dots as commas. */
export function emailKey(email: string): string {
  return email.trim().toLowerCase().replaceAll(".", ",");
}

/** The address an /allow key stands for. */
export function emailFromKey(key: string): string {
  return key.replaceAll(",", ".");
}

export interface Member {
  name: string;
  photoURL?: string;
  email: string;
  letterboxdUrl?: string;
  joinedAt: number;
}

export const DEVICE_KINDS = ["agent", "controller"] as const;
export type DeviceKind = (typeof DEVICE_KINDS)[number];

export interface PresenceEntry {
  kind: DeviceKind;
  platform: string;
  connectedAt: number;
  /** Agents only: refreshed every AGENT_PRESENCE_INTERVAL_MS (REST cannot use onDisconnect). */
  lastSeen?: number;
}

export interface AgentFile {
  name: string;
  sizeBytes: number;
  /** null until the background hash finishes. */
  fingerprint?: string;
  durationMs: number;
}

export interface Track {
  /** VLC track id as used by audio_track / subtitle_track. */
  id: number;
  lang: string;
  label: string;
}

export interface AgentTracks {
  audio?: Track[];
  subtitles?: Track[];
  /** -1 means none / off. */
  selectedAudio: number;
  selectedSubtitle: number;
  /** Set when the file has no English subtitle track. */
  note?: string;
}

export interface AgentInfo {
  version: string;
  vlcRunning: boolean;
  file?: AgentFile | null;
  tracks?: AgentTracks | null;
  userOffsetMs: number;
}

export interface PlaybackState {
  positionMs: number;
  playing: boolean;
  rate: number;
  reportedAt: number;
}

export const COMMAND_TYPES = [
  "play",
  "pause",
  "seek",
  "nudge",
  "set_audio",
  "set_subtitle",
  "set_rate",
] as const;
export type CommandType = (typeof COMMAND_TYPES)[number];

/** `trackId` value that reruns the English selection rule. */
export const TRACK_ENGLISH = "english" as const;
/** Track id that turns subtitles off in VLC. */
export const TRACK_OFF = -1 as const;

export interface CommandBase {
  id: string;
  executeAt: number;
  issuedBy: Uid;
  /** Device id of the issuing controller. */
  issuedFrom: string;
  issuedAt: number;
  /**
   * Restricts a command to one laptop (used by the Tracks sheet when
   * "Apply to both" is not ticked). Absent means both agents act.
   */
  target?: Uid;
}

export interface PlayCommand extends CommandBase {
  type: "play";
  positionMs: number;
}
export interface PauseCommand extends CommandBase {
  type: "pause";
  positionMs: number;
}
export interface SeekCommand extends CommandBase {
  type: "seek";
  positionMs: number;
}
/**
 * Controllers turn a nudge into an absolute `positionMs` (room position they
 * displayed + deltaMs, rounded) so both laptops land on the same frame.
 * `deltaMs` is kept for display ("Darsh went back 10 s").
 */
export interface NudgeCommand extends CommandBase {
  type: "nudge";
  positionMs: number;
  deltaMs: number;
}
export interface SetAudioCommand extends CommandBase {
  type: "set_audio";
  trackId: number | typeof TRACK_ENGLISH;
}
export interface SetSubtitleCommand extends CommandBase {
  type: "set_subtitle";
  trackId: number | typeof TRACK_ENGLISH;
}
export interface SetRateCommand extends CommandBase {
  type: "set_rate";
  rate: number;
}

export type Command =
  | PlayCommand
  | PauseCommand
  | SeekCommand
  | NudgeCommand
  | SetAudioCommand
  | SetSubtitleCommand
  | SetRateCommand;

export const ACK_STATUSES = ["done", "failed"] as const;
export type AckStatus = (typeof ACK_STATUSES)[number];

export interface Ack {
  commandId: string;
  status: AckStatus;
  error?: string;
  at: number;
}

export interface Settings {
  autoCorrect: boolean;
  driftToleranceMs: number;
  heartbeatMs: number;
}

/** The whole /pact subtree as a controller sees it from one listener. */
export interface PactRoom {
  members?: Record<Uid, Member>;
  presence?: Record<Uid, Record<string, PresenceEntry>>;
  agents?: Record<Uid, AgentInfo>;
  state?: Record<Uid, PlaybackState>;
  command?: Command | null;
  acks?: Record<Uid, Ack>;
  settings?: Settings | null;
  clock?: Record<Uid, number>;
}
