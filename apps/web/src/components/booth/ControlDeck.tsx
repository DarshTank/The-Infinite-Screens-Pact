"use client";

import { formatTimecode } from "@pact/protocol";
import { AudioLines, Lock, Pause, Play, RotateCcw, RotateCw, Timer } from "lucide-react";
import { useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { ProjectorGlow } from "@/components/cinema/ProjectorGlow";
import type { BoothModel } from "./useBooth";
import type { useCommands } from "./useCommands";

const LONG_PRESS_MS = 500;

/** Back/forward: tap for 10 s, long-press for 30 s. */
function NudgeButton({
  direction,
  disabled,
  onNudge,
}: {
  direction: -1 | 1;
  disabled: boolean;
  onNudge: (ms: number) => void;
}) {
  const timer = useRef<number | null>(null);
  const longFired = useRef(false);
  const Icon = direction < 0 ? RotateCcw : RotateCw;
  const down = (e: RPointerEvent) => {
    if (disabled || e.button !== 0) return;
    longFired.current = false;
    timer.current = window.setTimeout(() => {
      longFired.current = true;
      onNudge(direction * 30_000);
    }, LONG_PRESS_MS);
  };
  const cancel = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
  };
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={
        direction < 0 ? "Back 10 seconds (hold for 30)" : "Forward 10 seconds (hold for 30)"
      }
      onPointerDown={down}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        if (!longFired.current) onNudge(direction * 10_000);
      }}
      className="relative grid size-14 place-items-center rounded-full border border-rule short:size-12 text-celluloid transition-colors hover:border-celluloid-dim disabled:opacity-35"
    >
      <Icon size={22} aria-hidden />
      <span className="timecode absolute text-[9px]" aria-hidden>
        10
      </span>
    </button>
  );
}

export function ControlDeck({
  b,
  c,
  failures = [],
  onRetry,
  onDismissFailures,
  onSync,
  onTracks,
}: {
  b: BoothModel;
  c: ReturnType<typeof useCommands>;
  /** Laptops that reported a failed ack for the latest command. */
  failures?: { uid: string; text: string }[];
  onRetry?: (uid: string) => void;
  onDismissFailures?: () => void;
  onSync: () => void;
  onTracks: () => void;
}) {
  const locked = !b.gate.open;
  const [scrub, setScrub] = useState<number | null>(null);
  const duration = b.durationMs ?? 0;
  const shown = scrub ?? b.roomMs ?? 0;

  return (
    <div className="grid gap-3 short:grid-cols-[auto_1fr_auto] short:items-center short:gap-x-4 short:gap-y-1 lg:grid-cols-[1fr_auto_1fr] lg:items-center lg:gap-x-8">
      <div className="order-1 flex min-w-0 flex-col gap-2 short:col-span-3 lg:order-none lg:col-span-1">
        {locked ? (
          <div
            role="status"
            className="flex items-start gap-3 border-l-2 border-tungsten/70 bg-gradient-to-r from-tungsten/[0.07] to-transparent py-1.5 pl-3 pr-2"
          >
            <Lock size={14} className="mt-0.5 shrink-0 text-tungsten" aria-hidden />
            <div className="min-w-0">
              <p className="label text-[10px] text-tungsten">Projection held</p>
              <ul className="mt-0.5 text-xs text-celluloid-dim">
                {b.gate.reasons.map((r) => (
                  <li key={r.why}>{r.why}</li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <p className="label hidden text-[10px] text-grade-sync lg:block">
            <span aria-hidden className="mr-2 inline-block size-1.5 rounded-full bg-grade-sync" />
            Both projectors ready
          </p>
        )}
        {failures.map((f) => (
          <div
            key={f.uid}
            role="alert"
            className="flex items-center justify-between gap-3 rounded-sm bg-grade-break/10 px-3 py-2 text-xs text-grade-break"
          >
            <span>{f.text}</span>
            <span className="flex shrink-0 gap-1">
              <button
                type="button"
                disabled={c.pending || locked}
                className="label min-h-10 px-2 text-tungsten disabled:opacity-40"
                onClick={() => onRetry?.(f.uid)}
              >
                Retry
              </button>
              <button
                type="button"
                className="label min-h-10 px-2 text-celluloid"
                onClick={onDismissFailures}
              >
                Dismiss
              </button>
            </span>
          </div>
        ))}
        {c.error ? (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-sm bg-grade-break/10 px-3 py-2 text-xs text-grade-break"
          >
            <span>The command did not go through: {c.error}</span>
            <button
              type="button"
              className="label min-h-10 px-2 text-celluloid"
              onClick={c.clearError}
            >
              Dismiss
            </button>
          </div>
        ) : null}
      </div>

      <div className="order-2 flex items-center justify-center gap-6 short:gap-3 lg:order-none">
        <NudgeButton direction={-1} disabled={locked} onNudge={c.nudge} />
        <ProjectorGlow intensity={b.playing ? 0.6 : 1}>
          <span
            aria-hidden
            className="pointer-events-none absolute -inset-2 rounded-full border border-dashed border-tungsten/25"
          />
          <button
            type="button"
            disabled={locked || c.pending}
            onClick={c.toggle}
            aria-label={b.playing ? "Pause for both" : "Play for both"}
            className="grid size-20 place-items-center rounded-full short:size-14 bg-[radial-gradient(circle_at_50%_30%,#f6c46e,var(--tungsten)_55%,#b77619)] text-ink shadow-[0_0_40px_rgba(232,163,61,0.35),inset_0_-3px_8px_rgba(0,0,0,0.25)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 disabled:bg-none disabled:bg-[#2a2825] disabled:text-celluloid-dim disabled:shadow-none"
          >
            {b.playing ? (
              <Pause size={30} fill="currentColor" aria-hidden />
            ) : (
              <Play size={30} fill="currentColor" className="translate-x-0.5" aria-hidden />
            )}
          </button>
        </ProjectorGlow>
        <NudgeButton direction={1} disabled={locked} onNudge={c.nudge} />
      </div>

      <div className="order-4 flex justify-center gap-3 short:gap-2 lg:order-none lg:justify-end">
        <button
          type="button"
          onClick={onSync}
          className="label flex min-h-12 items-center gap-2 rounded-full border border-rule px-5 text-xs short:px-3 hover:border-tungsten/50 hover:text-tungsten"
        >
          <Timer size={16} aria-hidden /> Sync
        </button>
        <button
          type="button"
          onClick={onTracks}
          className="label flex min-h-12 items-center gap-2 rounded-full border border-rule px-5 text-xs short:px-3 hover:border-tungsten/50 hover:text-tungsten"
        >
          <AudioLines size={16} aria-hidden /> Tracks
        </button>
      </div>

      <div className="order-3 flex items-center gap-3 lg:order-none lg:col-span-3">
        <span className="timecode w-[4.75rem] text-right text-xs text-celluloid-dim">
          {formatTimecode(shown)}
        </span>
        <input
          type="range"
          aria-label="Scrub"
          aria-valuetext={formatTimecode(shown)}
          min={0}
          max={Math.max(1, Math.floor(duration / 1000))}
          step={1}
          disabled={locked || !duration}
          value={Math.floor(shown / 1000)}
          onChange={(e) => setScrub(Number(e.target.value) * 1000)}
          onPointerUp={() => {
            if (scrub !== null) void c.goTo(scrub);
            setScrub(null);
          }}
          onKeyUp={(e) => {
            if (
              scrub !== null &&
              (e.key.startsWith("Arrow") || e.key === "Home" || e.key === "End")
            ) {
              void c.goTo(scrub);
              setScrub(null);
            }
          }}
          style={{ "--fill": `${duration ? (shown / duration) * 100 : 0}%` } as React.CSSProperties}
          className="scrub h-10 flex-1 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
        />
        <span className="timecode w-[4.75rem] text-xs text-celluloid-dim">
          {duration ? formatTimecode(duration) : "--:--:--"}
        </span>
      </div>
      <style>{`
        .scrub { appearance: none; background: transparent; }
        .scrub::-webkit-slider-runnable-track { height: 2px; background: linear-gradient(90deg, var(--tungsten) var(--fill), rgba(143,163,184,0.45) var(--fill)); }
        .scrub::-moz-range-track { height: 2px; background: linear-gradient(90deg, var(--tungsten) var(--fill), rgba(143,163,184,0.45) var(--fill)); }
        .scrub::-webkit-slider-thumb { appearance: none; width: 18px; height: 18px; margin-top: -8px; border-radius: 9999px; background: var(--tungsten); box-shadow: 0 0 0 4px rgba(232,163,61,0.18), 0 0 14px rgba(232,163,61,0.6); }
        .scrub::-moz-range-thumb { width: 18px; height: 18px; border: 0; border-radius: 9999px; background: var(--tungsten); }
      `}</style>
    </div>
  );
}
