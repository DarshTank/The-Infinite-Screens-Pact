"use client";

import { useMemo } from "react";
import { counterpartName } from "@/config/pact";
import { useTicker } from "@/hooks/useTicker";
import {
  chooseSeats,
  gapMs,
  gate,
  movieLengthMs,
  roomPlaying,
  roomPosition,
  samePrint,
} from "@/lib/booth";
import { useSession } from "@/lib/session";

/** Everything the Booth shows, recomputed four times a second for live timecodes. */
export function useBooth() {
  const session = useSession();
  const tick = useTicker(250);
  const { room, peopleByUid, serverNow, me } = session;

  return useMemo(() => {
    const now = serverNow();
    const seats = chooseSeats(room, peopleByUid, now);
    const awaiting = counterpartName(me);
    const g = gate(seats, awaiting);
    const offline = !session.online || !session.connected;
    return {
      ...session,
      now,
      seats,
      awaiting,
      gate: offline
        ? {
            open: false,
            reasons: [
              { who: "you", why: "You're offline. Controls return when the connection does." },
            ],
          }
        : g,
      gapMs: gapMs(seats),
      roomMs: roomPosition(seats),
      playing: roomPlaying(seats),
      durationMs: movieLengthMs(seats),
      print: samePrint(seats),
      offline,
    };
    // tick drives re-evaluation of serverNow()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, room, peopleByUid, me, session]);
}

export type BoothModel = ReturnType<typeof useBooth>;
