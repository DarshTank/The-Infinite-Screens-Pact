import { formatTimecode, type Command } from "@pact/protocol";

/** "paused at", "went back 10 s to", … for toasts and the session history. */
export function commandVerb(cmd: Command): string {
  switch (cmd.type) {
    case "play":
      return "played from";
    case "pause":
      return "paused at";
    case "seek":
      return "jumped to";
    case "nudge": {
      const s = Math.round(Math.abs(cmd.deltaMs) / 1000);
      return cmd.deltaMs < 0 ? `went back ${s} s to` : `skipped ${s} s to`;
    }
    case "set_audio":
      return cmd.trackId === "english" ? "chose English audio" : "changed the audio";
    case "set_subtitle":
      return cmd.trackId === "english"
        ? "chose English subtitles"
        : cmd.trackId === -1
          ? "turned subtitles off"
          : "changed the subtitles";
    case "set_rate":
      return `set speed ${cmd.rate}×`;
  }
}

export function commandPosition(cmd: Command): number | null {
  return "positionMs" in cmd ? cmd.positionMs : null;
}

export function describeCommand(cmd: Command, who: string): string {
  const pos = commandPosition(cmd);
  return pos === null
    ? `${who} ${commandVerb(cmd)}`
    : `${who} ${commandVerb(cmd)} ${formatTimecode(pos)}`;
}

/** What a laptop was asked to do, for failure messages: "could not seek". */
export function commandAction(cmd: Command): string {
  switch (cmd.type) {
    case "play":
      return "play";
    case "pause":
      return "pause";
    case "seek":
    case "nudge":
      return "seek";
    case "set_audio":
      return "change audio";
    case "set_subtitle":
      return "change subtitles";
    case "set_rate":
      return "change speed";
  }
}

/** "Hitarth's laptop could not seek: VLC did not respond". */
export function failureMessage(cmd: Command, who: string, error: string | undefined): string {
  return `${who}'s laptop could not ${commandAction(cmd)}: ${error || "no reason given"}`;
}

/** Positional commands are scheduled, so show how close to executeAt the laptop acted. */
export function ackTiming(command: Command, ackAt: number): string | null {
  if (!["play", "pause", "seek", "nudge"].includes(command.type)) return null;
  const d = Math.round(ackAt - command.executeAt);
  if (Math.abs(d) > 10_000) return null;
  return `${d >= 0 ? "+" : "−"}${Math.abs(d)} ms`;
}
