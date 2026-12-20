import type { AgentInfo, Command, Member, PlaybackState, Settings } from "../src";

export const member: Member = {
  name: "Darsh",
  email: "member-a@example.com",
  letterboxdUrl: "https://letterboxd.com/Darsh05/",
  joinedAt: 1_766_000_000_000,
};

export const agent: AgentInfo = {
  version: "0.1.0",
  vlcRunning: true,
  file: { name: "test.mkv", sizeBytes: 123, fingerprint: "abc", durationMs: 600_000 },
  tracks: {
    audio: [
      { id: 1, lang: "hin", label: "Hindi" },
      { id: 2, lang: "eng", label: "English" },
    ],
    subtitles: [{ id: 3, lang: "eng", label: "English" }],
    selectedAudio: 2,
    selectedSubtitle: 3,
  },
  userOffsetMs: -400,
};

export const state: PlaybackState = {
  positionMs: 61_000,
  playing: true,
  rate: 1,
  reportedAt: 1_766_000_001_000,
};

export const settings: Settings = { autoCorrect: true, driftToleranceMs: 300, heartbeatMs: 2000 };

const base = {
  id: "c1",
  executeAt: 1_766_000_000_700,
  issuedBy: "uidA",
  issuedFrom: "dev1",
  issuedAt: 1_766_000_000_000,
};

export const commands: Command[] = [
  { ...base, type: "play", positionMs: 10_000 },
  { ...base, type: "pause", positionMs: 10_000 },
  { ...base, type: "seek", positionMs: 10_000 },
  { ...base, type: "nudge", positionMs: 20_000, deltaMs: 10_000 },
  { ...base, type: "set_audio", trackId: "english" },
  { ...base, type: "set_subtitle", trackId: -1, target: "uidB" },
  { ...base, type: "set_rate", rate: 1.05 },
];
