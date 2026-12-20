"use client";

import { formatTimecode, parseTimecode } from "@pact/protocol";
import { useState } from "react";
import { Timecode } from "@/components/cinema/Timecode";
import { Sheet } from "./Sheet";
import type { BoothModel } from "./useBooth";
import type { useCommands } from "./useCommands";

type Target = { kind: "seat"; uid: string } | { kind: "time" };

/** Match one person's position, or go to a typed time. Opening it does not pause. */
export function SyncSheet({
  open,
  onClose,
  b,
  c,
}: {
  open: boolean;
  onClose: () => void;
  b: BoothModel;
  c: ReturnType<typeof useCommands>;
}) {
  const [target, setTarget] = useState<Target | null>(null);
  const [typed, setTyped] = useState("");
  const typedMs = parseTimecode(typed, b.durationMs ?? undefined);

  const targetMs =
    target?.kind === "seat"
      ? (b.seats.find((s) => s.uid === target.uid)?.positionMs ?? null)
      : target?.kind === "time"
        ? typedMs
        : null;

  const confirm = async () => {
    if (targetMs === null) return;
    await c.goTo(targetMs);
    onClose();
    setTarget(null);
    setTyped("");
  };

  return (
    <Sheet open={open} onClose={onClose} title="Sync" chapter="Chapter Two: The Convergence">
      <fieldset className="flex flex-col gap-3">
        <legend className="sr-only">Sync target</legend>
        {b.seats.map((s) => (
          <label
            key={s.uid}
            className={`flex min-h-14 cursor-pointer flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-sm border px-4 py-3 ${target?.kind === "seat" && target.uid === s.uid ? "border-tungsten" : "border-rule"}`}
          >
            <span className="flex items-center gap-3">
              <input
                type="radio"
                name="sync-target"
                className="size-5 shrink-0 accent-[var(--tungsten)]"
                checked={target?.kind === "seat" && target.uid === s.uid}
                onChange={() => setTarget({ kind: "seat", uid: s.uid })}
              />
              <span>Match {s.person.shortName}</span>
            </span>
            <Timecode ms={s.positionMs} size="md" className="ml-auto" />
          </label>
        ))}
        <label
          className={`flex min-h-14 cursor-pointer flex-col gap-2 rounded-sm border px-4 py-3 ${target?.kind === "time" ? "border-tungsten" : "border-rule"}`}
        >
          <span className="flex items-center gap-3">
            <input
              type="radio"
              name="sync-target"
              className="size-5 shrink-0 accent-[var(--tungsten)]"
              checked={target?.kind === "time"}
              onChange={() => setTarget({ kind: "time" })}
            />
            <span>Go to time</span>
          </span>
          <input
            inputMode="numeric"
            placeholder="HH:MM:SS"
            aria-label="Time to go to, HH:MM:SS"
            value={typed}
            onFocus={() => setTarget({ kind: "time" })}
            onChange={(e) => setTyped(e.target.value)}
            className="timecode min-h-12 w-full min-w-0 rounded-sm border border-rule bg-ink px-3 text-xl text-celluloid outline-none focus:border-tungsten"
          />
          {typed && typedMs === null ? (
            <span className="text-xs text-grade-break">
              Use HH:MM:SS{b.durationMs ? ` within ${formatTimecode(b.durationMs)}` : ""}.
            </span>
          ) : null}
        </label>
      </fieldset>
      <button
        type="button"
        disabled={targetMs === null || !b.gate.open}
        onClick={confirm}
        className="label mt-6 min-h-12 w-full rounded-full bg-tungsten text-sm text-ink disabled:bg-celluloid-dim/50"
      >
        {targetMs === null ? "Choose a target" : `Both to ${formatTimecode(targetMs)}`}
      </button>
    </Sheet>
  );
}
