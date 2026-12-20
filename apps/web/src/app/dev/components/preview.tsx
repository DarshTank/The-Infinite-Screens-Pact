"use client";

import { useState } from "react";
import { ChapterCard } from "@/components/cinema/ChapterCard";
import { FilmStripTimeline } from "@/components/cinema/FilmStripTimeline";
import { FreezeFrameToast, type ToastData } from "@/components/cinema/FreezeFrameToast";
import { GapBadge } from "@/components/cinema/GapBadge";
import { LeaderCountdown } from "@/components/cinema/LeaderCountdown";
import { ProjectorGlow } from "@/components/cinema/ProjectorGlow";
import { Slate } from "@/components/cinema/Slate";
import { Timecode } from "@/components/cinema/Timecode";
import { TitleCard } from "@/components/cinema/TitleCard";
import { PEOPLE } from "@/config/pact";

export function ComponentPreview() {
  const [chapter, setChapter] = useState(0);
  const [countdownAt, setCountdownAt] = useState<number | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const [drift, setDrift] = useState(1800);

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-12 p-6">
      <h1 className="font-display text-4xl">Cinema primitives</h1>
      <Section title="Timecode">
        <Timecode ms={4_364_000} size="xl" />
      </Section>
      <Section title="GapBadge">
        <div className="flex gap-10">
          <GapBadge gapMs={120} />
          <GapBadge gapMs={900} />
          <GapBadge gapMs={-4200} />
          <GapBadge gapMs={null} />
        </div>
      </Section>
      <Section title="Slate">
        <div className="grid gap-4 md:grid-cols-2">
          <Slate
            name="Darsh"
            roll="The.Prestige.2006.1080p.mkv"
            sceneMs={4_364_000}
            take={3}
            status="Rolling"
          />
          <Slate
            name="Hitarth"
            roll={null}
            sceneMs={null}
            take={0}
            status="Not in the booth yet"
            dim
            awaiting="Awaiting Hitarth"
          />
        </div>
      </Section>
      <Section title="FilmStripTimeline (convergence)">
        <FilmStripTimeline
          strips={[
            { label: "Darsh", positionMs: 600_000 + drift / 2 },
            { label: "Hitarth", positionMs: 600_000 - drift / 2 },
          ]}
          roomMs={600_000}
          durationMs={7_800_000}
        />
        <button
          type="button"
          className="label mt-4 min-h-12 rounded-full border border-rule px-5 text-xs"
          onClick={() => setDrift((d) => (d > 300 ? 0 : 2400))}
        >
          {drift > 300 ? "Converge" : "Drift apart"}
        </button>
      </Section>
      <Section title="Moments">
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="label min-h-12 rounded-full border border-rule px-5 text-xs"
            onClick={() => setChapter((c) => c + 1)}
          >
            ChapterCard
          </button>
          <button
            type="button"
            className="label min-h-12 rounded-full border border-rule px-5 text-xs"
            onClick={() => setCountdownAt(Date.now() + 3000)}
          >
            LeaderCountdown
          </button>
          <button
            type="button"
            className="label min-h-12 rounded-full border border-rule px-5 text-xs"
            onClick={() => {
              const id = String(Date.now());
              setToast({
                id,
                who: "Hitarth",
                verb: "paused at",
                positionMs: 4_364_000,
                text: "Hitarth paused at 01:12:44",
              });
              setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 2500);
            }}
          >
            FreezeFrameToast
          </button>
        </div>
      </Section>
      <Section title="ProjectorGlow">
        <ProjectorGlow>
          <div className="grid h-32 place-items-center label text-xs text-celluloid-dim">
            Waiting for the reel
          </div>
        </ProjectorGlow>
      </Section>
      <Section title="TitleCard">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {PEOPLE.hitarth.favourites.map((f) => (
            <TitleCard
              key={f.title}
              film={f}
              shared={f.title === "The Prestige" || f.title === "About Time"}
            />
          ))}
        </div>
      </Section>
      {chapter > 0 ? (
        <ChapterCard key={chapter} chapter="Chapter One" title="The Countdown" />
      ) : null}
      {countdownAt ? (
        <LeaderCountdown
          executeAt={countdownAt}
          serverNow={Date.now}
          caption="Darsh rolls the film"
          onDone={() => setCountdownAt(null)}
        />
      ) : null}
      <FreezeFrameToast toast={toast} />
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="label mb-4 text-xs text-tungsten">{title}</h2>
      {children}
    </section>
  );
}
