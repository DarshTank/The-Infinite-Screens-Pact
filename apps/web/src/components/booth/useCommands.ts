"use client";

import {
  applyCommandToTimeline,
  COMMAND_LEAD_MS,
  expectedPosition,
  MAX_EXECUTE_AHEAD_MS,
  type Command,
} from "@pact/protocol";
import { useCallback, useEffect, useState } from "react";
import type { ToastData } from "@/components/cinema/FreezeFrameToast";
import { personById } from "@/config/pact";
import { buzz } from "@/lib/device";
import { commandPosition, commandVerb, describeCommand } from "@/lib/describe";
import { firebase } from "@/lib/firebase";
import { sendCommand } from "@/lib/room";
import { shutterClick } from "@/lib/sound";
import type { BoothModel } from "./useBooth";

/** Play waits for the leader countdown; everything else uses the standard 700 ms lead. */
export const PLAY_LEAD_MS = 3_000;

export interface HistoryItem {
  id: string;
  text: string;
  issuedBy: string;
  at: number;
}

export function useCommands(b: BoothModel) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const issue = useCallback(
    async (fields: Parameters<typeof sendCommand>[2], leadMs?: number) => {
      if (!b.user) return;
      setError(null);
      setPending(true);
      try {
        await sendCommand(
          firebase().db,
          { uid: b.user.uid, deviceId: b.deviceId, serverNow: b.serverNow(), leadMs },
          fields,
        );
        buzz();
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setPending(false);
      }
    },
    [b],
  );

  const pos = b.roomMs ?? 0;
  const clamp = (ms: number) => Math.max(0, b.durationMs ? Math.min(ms, b.durationMs - 1000) : ms);

  return {
    error,
    pending,
    clearError: () => setError(null),
    play: () => issue({ type: "play", positionMs: clamp(pos) }, PLAY_LEAD_MS),
    pause: () => issue({ type: "pause", positionMs: clamp(pos) }),
    toggle: () =>
      b.playing
        ? issue({ type: "pause", positionMs: clamp(pos) })
        : issue({ type: "play", positionMs: clamp(pos) }, PLAY_LEAD_MS),
    nudge: (deltaMs: number) => issue({ type: "nudge", positionMs: clamp(pos + deltaMs), deltaMs }),
    /** Jump the room to `ms`, keeping play/pause: a seek, or a play if the room is playing. */
    goTo: (ms: number) =>
      b.playing
        ? issue({ type: "play", positionMs: clamp(ms) })
        : issue({ type: "seek", positionMs: clamp(ms) }),
    setTrack: (kind: "set_audio" | "set_subtitle", trackId: number | "english", target?: string) =>
      issue({ type: kind, trackId, target }),
    /**
     * Re-issue a command a laptop failed. Positional commands go to both laptops
     * again so they land together; a play continues from where the room's
     * timeline says the film is now, without a second countdown. Track
     * commands go only to the laptop that failed.
     */
    retry: (cmd: Command, failedUid: string) => {
      switch (cmd.type) {
        case "play": {
          const tl = applyCommandToTimeline(null, cmd);
          const at = b.serverNow() + COMMAND_LEAD_MS;
          return issue({ type: "play", positionMs: clamp(tl ? expectedPosition(tl, at) : pos) });
        }
        case "pause":
        case "seek":
          return issue({ type: cmd.type, positionMs: cmd.positionMs });
        case "nudge":
          return issue({ type: "nudge", positionMs: cmd.positionMs, deltaMs: cmd.deltaMs });
        case "set_audio":
        case "set_subtitle":
          return issue({ type: cmd.type, trackId: cmd.trackId, target: cmd.target ?? failedUid });
        case "set_rate":
          return Promise.resolve();
      }
    },
  };
}

interface FeedState {
  seenId: string | null;
  toast: ToastData | null;
  history: HistoryItem[];
  takes: Record<string, number>;
  /** Room position at the first play this session, for the end credits. In memory only. */
  firstPlayMs: number | null;
}

/**
 * Watches the room's latest command: freeze-frame toast, in-memory history of
 * the last 10 (never written anywhere), takes per person, and the countdown.
 * New commands are folded into state during render (React's "adjust state when
 * a prop changes" pattern), so no effect has to call setState.
 */
export function useCommandFeed(b: BoothModel) {
  const [feed, setFeed] = useState<FeedState>({
    seenId: null,
    toast: null,
    history: [],
    takes: {},
    firstPlayMs: null,
  });
  const cmd = b.room.command as Command | null | undefined;
  const nameOf = (uid: string) => personById(b.peopleByUid[uid]?.id)?.shortName ?? "Someone";

  if (cmd && cmd.id !== feed.seenId) {
    const first = feed.seenId === null;
    // On page load, don't replay a stale command as if it had just happened.
    const stale = first && b.now - cmd.executeAt > MAX_EXECUTE_AHEAD_MS;
    if (stale || cmd.type === "set_rate") {
      setFeed({ ...feed, seenId: cmd.id });
    } else {
      const who = nameOf(cmd.issuedBy);
      const text = describeCommand(cmd, who);
      setFeed({
        seenId: cmd.id,
        toast: { id: cmd.id, who, verb: commandVerb(cmd), positionMs: commandPosition(cmd), text },
        history: [
          { id: cmd.id, text, issuedBy: cmd.issuedBy, at: cmd.executeAt },
          ...feed.history,
        ].slice(0, 10),
        takes: { ...feed.takes, [cmd.issuedBy]: (feed.takes[cmd.issuedBy] ?? 0) + 1 },
        firstPlayMs: feed.firstPlayMs ?? (cmd.type === "play" ? cmd.positionMs : null),
      });
    }
  }

  const toastId = feed.toast?.id;
  useEffect(() => {
    if (!toastId) return;
    shutterClick();
    const t = window.setTimeout(
      () => setFeed((f) => (f.toast?.id === toastId ? { ...f, toast: null } : f)),
      2500,
    );
    return () => window.clearTimeout(t);
  }, [toastId]);

  const countdown =
    cmd && cmd.type === "play" && cmd.executeAt - b.now > 250
      ? { executeAt: cmd.executeAt, caption: `${nameOf(cmd.issuedBy)} rolls the film` }
      : null;

  return {
    toast: feed.toast,
    history: feed.history,
    takes: feed.takes,
    firstPlayMs: feed.firstPlayMs,
    countdown,
    command: cmd ?? null,
  };
}
