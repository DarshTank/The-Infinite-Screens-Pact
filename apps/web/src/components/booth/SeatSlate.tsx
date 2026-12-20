"use client";

import type { Command } from "@pact/protocol";
import { Check, X } from "lucide-react";
import Link from "next/link";
import { Slate } from "@/components/cinema/Slate";
import { isHeartbeatStale, type Seat } from "@/lib/booth";
import { ackTiming } from "@/lib/describe";

function trackLabel(seat: Seat, kind: "audio" | "subtitles"): string | null {
  const t = seat.agent?.tracks;
  if (!t) return null;
  const id = kind === "audio" ? t.selectedAudio : t.selectedSubtitle;
  if (id < 0) return kind === "subtitles" ? "Subs off" : "No audio";
  const track = (t[kind] ?? []).find((x) => x.id === id);
  return track ? track.label || track.lang : null;
}

export function SeatSlate({
  seat,
  take,
  command,
  cam,
}: {
  seat: Seat;
  take: number;
  command: Command | null;
  cam?: string;
}) {
  const name = seat.person.name;
  const agent = seat.agent;
  let status: string;
  if (!seat.agentOnline) status = "Projector agent offline";
  else if (!agent?.vlcRunning) status = "VLC closed";
  else if (!agent.file) status = "VLC open, no movie";
  else status = seat.state?.playing ? "Rolling" : "Holding";

  const rate =
    seat.state && Math.abs(seat.state.rate - 1) > 0.001 ? `${seat.state.rate.toFixed(2)}×` : null;
  const audio = trackLabel(seat, "audio");
  const subs = trackLabel(seat, "subtitles");
  const stale = isHeartbeatStale(seat) ? Math.round((seat.heartbeatAgeMs ?? 0) / 1000) : null;
  const ack = seat.ack && command && seat.ack.commandId === command.id ? seat.ack : null;
  const timing = ack && command ? ackTiming(command, ack.at) : null;

  return (
    <Slate
      name={name}
      photoURL={seat.photoURL}
      roll={agent?.file?.name ?? null}
      sceneMs={seat.positionMs}
      take={take}
      cam={cam}
      dim={!seat.agentOnline}
      status={
        <span className="flex flex-wrap items-center gap-x-3">
          <span>{status}</span>
          {rate ? <span className="timecode text-grade-drift">{rate}</span> : null}
          {ack ? (
            ack.status === "done" ? (
              <span className="flex items-center gap-1 text-grade-sync">
                <Check size={14} aria-hidden /> done
                {timing ? <span className="timecode text-celluloid-dim">{timing}</span> : null}
              </span>
            ) : (
              <span className="flex items-center gap-1 text-grade-break" title={ack.error}>
                <X size={14} aria-hidden /> {ack.error ?? "failed"}
              </span>
            )
          ) : null}
        </span>
      }
      footer={
        seat.agentOnline && agent?.vlcRunning && agent.file ? (
          <span className="flex flex-wrap gap-x-4">
            {audio ? <span>Audio · {audio}</span> : null}
            {subs ? <span>Subtitles · {subs}</span> : null}
            {agent.tracks?.note ? (
              <span className="text-grade-drift">{agent.tracks.note}</span>
            ) : null}
            {stale !== null ? (
              <span className="text-grade-drift">Last heartbeat {stale} s ago</span>
            ) : null}
          </span>
        ) : (
          <span>
            {seat.agentOnline ? (
              <>
                Use <strong className="text-celluloid">Open movie…</strong> in the tray agent on{" "}
                {seat.person.shortName}&apos;s laptop.
              </>
            ) : (
              <>
                Start the projector agent on {seat.person.shortName}&apos;s laptop.{" "}
                <Link
                  href="/setup"
                  className="-my-3 inline-block py-3 text-tungsten underline underline-offset-2"
                >
                  Pre-production
                </Link>
              </>
            )}
          </span>
        )
      }
    />
  );
}

export function AwaitingSlate({ name, cam }: { name: string; cam?: string }) {
  return (
    <Slate
      name={name}
      cam={cam}
      roll={null}
      sceneMs={null}
      take={0}
      dim
      awaiting={`Awaiting ${name}`}
      status="Not in the booth yet"
    />
  );
}
