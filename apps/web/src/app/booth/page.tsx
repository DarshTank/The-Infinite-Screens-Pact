"use client";

import { useCallback, useEffect, useState } from "react";
import { ControlDeck } from "@/components/booth/ControlDeck";
import { AwaitingSlate, SeatSlate } from "@/components/booth/SeatSlate";
import { EndCredits, Intermission } from "@/components/booth/StageMoments";
import { StatusStrip } from "@/components/booth/StatusStrip";
import { SyncSheet } from "@/components/booth/SyncSheet";
import { TracksSheet } from "@/components/booth/TracksSheet";
import { useBooth } from "@/components/booth/useBooth";
import { useCommandFeed, useCommands } from "@/components/booth/useCommands";
import { ChapterCard } from "@/components/cinema/ChapterCard";
import { FilmStripTimeline } from "@/components/cinema/FilmStripTimeline";
import { FreezeFrameToast } from "@/components/cinema/FreezeFrameToast";
import { FrameLines } from "@/components/cinema/FrameLines";
import { GapMeter } from "@/components/cinema/GapMeter";
import { ProjectorBeam } from "@/components/cinema/ProjectorBeam";
import { LeaderCountdown } from "@/components/cinema/LeaderCountdown";
import { Letterbox } from "@/components/cinema/Letterbox";
import { MemberGate } from "@/components/shell/MemberGate";
import { personById } from "@/config/pact";
import { failureMessage } from "@/lib/describe";
import { useWakeLock } from "@/lib/wakeLock";

const INTERMISSION_AFTER_MS = 2 * 60_000;

export default function BoothPage() {
  return (
    <MemberGate>
      <Booth />
    </MemberGate>
  );
}

function Booth() {
  const b = useBooth();
  useWakeLock();
  const c = useCommands(b);
  const feed = useCommandFeed(b);
  const [sheet, setSheet] = useState<"sync" | "tracks" | null>(null);
  const [creditsDismissed, setCreditsDismissed] = useState<string | null>(null);

  // Keyboard: Space play/pause, ←/→ 10 s, Shift+←/→ 30 s, S Sync, T Tracks.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (
        el.closest("input, textarea, select, [role=dialog]") ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      )
        return;
      if (e.key === "s" || e.key === "S") return setSheet("sync");
      if (e.key === "t" || e.key === "T") return setSheet("tracks");
      if (!b.gate.open) return;
      if (e.key === " ") {
        e.preventDefault();
        void c.toggle();
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        const dir = e.key === "ArrowLeft" ? -1 : 1;
        void c.nudge(dir * (e.shiftKey ? 30_000 : 10_000));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [b.gate.open, c]);

  const cmd = feed.command;
  const pausedFor = cmd?.type === "pause" && !b.playing ? b.now - cmd.executeAt : 0;
  const pausedBy = cmd ? (personById(b.peopleByUid[cmd.issuedBy]?.id)?.shortName ?? null) : null;
  const atEnd =
    b.durationMs !== null &&
    b.roomMs !== null &&
    b.gate.open &&
    !b.playing &&
    b.durationMs - b.roomMs < 2_000;
  const fileName = b.seats[0]?.agent?.file?.name ?? null;
  const showCredits = atEnd && creditsDismissed !== fileName;

  const [dismissedFailure, setDismissedFailure] = useState<string | null>(null);
  const failures =
    cmd && cmd.id !== dismissedFailure
      ? b.seats.flatMap((s) =>
          s.ack?.commandId === cmd.id && s.ack.status === "failed"
            ? [{ uid: s.uid, text: failureMessage(cmd, s.person.shortName, s.ack.error) }]
            : [],
        )
      : [];

  const closeSheet = useCallback(() => setSheet(null), []);
  const [seatA, seatB] = b.seats;

  return (
    <>
      <ChapterCard chapter="Chapter One" title="The Countdown" sessionKey="booth" />
      <Letterbox
        top={<StatusStrip b={b} />}
        bottom={
          <ControlDeck
            b={b}
            c={c}
            failures={failures}
            onRetry={(uid) => cmd && void c.retry(cmd, uid)}
            onDismissFailures={() => setDismissedFailure(cmd?.id ?? null)}
            onSync={() => setSheet("sync")}
            onTracks={() => setSheet("tracks")}
          />
        }
      >
        <ProjectorBeam intensity={b.playing ? 0.35 : 0.6} motes={10} />
        <FrameLines
          className="hidden lg:block cramped:!hidden"
          topLeft=""
          bottomLeft="2.39 : 1 · The Booth"
          bottomRight={b.playing ? "Rolling" : "Standing by"}
          timecodeAt="bottom"
        />
        <div className="relative flex h-full flex-col gap-5 p-4 lg:px-10 lg:pb-11 lg:pt-8">
          <div className="grid flex-1 grid-cols-1 items-start gap-8 lg:grid-cols-[1fr_auto_1fr] lg:items-center lg:gap-4">
            {seatA ? (
              <SeatSlate seat={seatA} take={feed.takes[seatA.uid] ?? 0} command={cmd} cam="A" />
            ) : (
              <AwaitingSlate name={b.awaiting} cam="A" />
            )}
            <div className="flex flex-col items-center gap-2 py-1">
              <GapMeter
                gapMs={b.gapMs}
                labels={
                  seatA && seatB ? [seatA.person.shortName, seatB.person.shortName] : undefined
                }
              />
              {b.print !== "unknown" ? (
                <span
                  className={`label text-[11px] ${b.print === "same" ? "text-grade-sync" : "text-grade-drift"}`}
                >
                  {b.print === "same" ? "Same print" : "Different prints · calibrate in Settings"}
                </span>
              ) : null}
            </div>
            {seatB ? (
              <SeatSlate seat={seatB} take={feed.takes[seatB.uid] ?? 0} command={cmd} cam="B" />
            ) : (
              <AwaitingSlate name={b.awaiting} cam="B" />
            )}
          </div>
          <FilmStripTimeline
            strips={b.seats.map((s) => ({ label: s.person.shortName, positionMs: s.positionMs }))}
            roomMs={b.roomMs}
            durationMs={b.durationMs}
          />
          {feed.history.length ? (
            <details className="text-xs text-celluloid-dim">
              <summary className="label min-h-10 cursor-pointer text-[11px]">
                This session · last {feed.history.length}
              </summary>
              <ol className="mt-1 flex flex-col gap-1">
                {feed.history.map((h) => (
                  <li key={h.id}>{h.text}</li>
                ))}
              </ol>
            </details>
          ) : null}
          {pausedFor > INTERMISSION_AFTER_MS && !atEnd ? (
            <Intermission positionMs={b.roomMs} by={pausedBy} />
          ) : null}
          {showCredits ? (
            <EndCredits
              fileName={fileName}
              watchedMs={
                feed.firstPlayMs !== null && b.roomMs !== null
                  ? Math.max(0, b.roomMs - feed.firstPlayMs)
                  : null
              }
              onClose={() => setCreditsDismissed(fileName)}
            />
          ) : null}
        </div>
      </Letterbox>
      <SyncSheet open={sheet === "sync"} onClose={closeSheet} b={b} c={c} />
      <TracksSheet open={sheet === "tracks"} onClose={closeSheet} b={b} c={c} />
      <FreezeFrameToast toast={feed.toast} />
      {feed.countdown ? (
        <LeaderCountdown
          executeAt={feed.countdown.executeAt}
          serverNow={b.serverNow}
          caption={feed.countdown.caption}
        />
      ) : null}
    </>
  );
}
