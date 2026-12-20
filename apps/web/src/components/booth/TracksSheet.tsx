"use client";

import type { Track } from "@pact/protocol";
import { useState } from "react";
import { Sheet } from "./Sheet";
import type { BoothModel } from "./useBooth";
import type { useCommands } from "./useCommands";

/** Audio and subtitle lists per laptop. A change applies to one laptop unless "Apply to both" is ticked. */
export function TracksSheet({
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
  const [both, setBoth] = useState(false);
  const disabled = !b.gate.open;

  /**
   * Track ids can differ between two files, so "Apply to both" sends one
   * targeted command per laptop, matching the chosen track by language.
   * Agents apply track commands on arrival, so the two never supersede each other.
   */
  const pick = async (kind: "set_audio" | "set_subtitle", track: Track, uid: string) => {
    if (!both) return c.setTrack(kind, track.id, uid);
    for (const s of b.seats) {
      const list =
        (kind === "set_audio" ? s.agent?.tracks?.audio : s.agent?.tracks?.subtitles) ?? [];
      const match =
        track.id === -1
          ? track
          : s.uid === uid
            ? track
            : (list.find((t) => t.lang === track.lang && t.label === track.label) ??
              list.find((t) => t.lang === track.lang));
      if (match) await c.setTrack(kind, match.id, s.uid);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Tracks" chapter="Chapter Three: The Voices">
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={disabled}
          onClick={async () => {
            await c.setTrack("set_audio", "english");
            await c.setTrack("set_subtitle", "english");
          }}
          className="label min-h-12 flex-1 rounded-full bg-tungsten px-4 text-xs text-ink disabled:opacity-40"
        >
          English for both
        </button>
        <label className="flex min-h-12 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={both}
            onChange={(e) => setBoth(e.target.checked)}
            className="size-5 accent-[var(--tungsten)]"
          />
          Apply to both
        </label>
      </div>
      {b.seats.map((s) => {
        const t = s.agent?.tracks;
        return (
          <section key={s.uid} className="mt-6">
            <h3 className="font-display text-xl">{s.person.name}</h3>
            {!t ? (
              <p className="mt-2 text-sm text-celluloid-dim">No track list yet.</p>
            ) : (
              <>
                <TrackList
                  title="Audio"
                  tracks={t.audio ?? []}
                  selected={t.selectedAudio}
                  disabled={disabled}
                  onPick={(tr) => pick("set_audio", tr, s.uid)}
                />
                <TrackList
                  title="Subtitles"
                  tracks={t.subtitles ?? []}
                  selected={t.selectedSubtitle}
                  disabled={disabled}
                  onPick={(tr) => pick("set_subtitle", tr, s.uid)}
                  offOption
                />
                {t.note ? <p className="mt-2 text-xs text-grade-drift">{t.note}</p> : null}
              </>
            )}
          </section>
        );
      })}
    </Sheet>
  );
}

function TrackList({
  title,
  tracks,
  selected,
  disabled,
  onPick,
  offOption,
}: {
  title: string;
  tracks: Track[];
  selected: number;
  disabled: boolean;
  onPick: (track: Track) => void;
  offOption?: boolean;
}) {
  const items = offOption ? [...tracks, { id: -1, lang: "", label: "Subtitles off" }] : tracks;
  return (
    <div className="mt-3">
      <p className="label text-[11px] text-celluloid-dim">{title}</p>
      <ul className="mt-1 flex flex-col">
        {items.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              disabled={disabled}
              aria-pressed={t.id === selected}
              onClick={() => onPick(t)}
              className={`flex min-h-12 w-full items-center justify-between border-b border-rule px-1 text-left text-sm disabled:opacity-50 ${t.id === selected ? "text-tungsten" : ""}`}
            >
              <span>{t.label || t.lang || `Track ${t.id}`}</span>
              <span className="timecode text-xs text-celluloid-dim">{t.lang}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
