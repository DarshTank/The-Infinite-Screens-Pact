"use client";

import { gradeGap } from "@pact/protocol";
import { useEffect, useRef, useState } from "react";

interface Strip {
  label: string;
  positionMs: number | null;
}

/**
 * The two playback timelines as film strips with sprocket holes and a shared
 * playhead. Each strip is offset by its gap from the room position; when they
 * converge into sync they lock with a short tungsten flash.
 */
export function FilmStripTimeline({
  strips,
  roomMs,
  durationMs,
}: {
  strips: Strip[];
  roomMs: number | null;
  durationMs: number | null;
}) {
  const [flash, setFlash] = useState(0);
  const prevGrade = useRef<string | null>(null);
  const [a, b] = strips;
  const gap = a?.positionMs != null && b?.positionMs != null ? a.positionMs - b.positionMs : null;

  useEffect(() => {
    const grade = gap === null ? null : gradeGap(gap);
    if (grade === "sync" && prevGrade.current && prevGrade.current !== "sync")
      setFlash((f) => f + 1);
    prevGrade.current = grade;
  }, [gap]);

  const progress =
    roomMs !== null && durationMs ? Math.min(1, Math.max(0, roomMs / durationMs)) : null;

  return (
    <div className="relative select-none" aria-hidden>
      <div className="flex flex-col gap-2">
        {strips.map((s, i) => {
          // ±1 s ⇒ 24 px, clamped. Frames scroll with the movie position.
          const offset =
            roomMs !== null && s.positionMs !== null
              ? Math.max(-72, Math.min(72, ((s.positionMs - roomMs) / 1000) * 24))
              : 0;
          const scroll = s.positionMs !== null ? -((s.positionMs / 1000) * 12) % 48 : 0;
          return (
            <div key={i} className="flex items-center gap-3">
              <span className="label w-16 shrink-0 text-right text-[10px] text-celluloid-dim">
                {s.label}
              </span>
              <div className="relative h-10 flex-1 overflow-hidden rounded-[2px] bg-black">
                <div
                  className="absolute inset-y-0 -left-24 -right-24 transition-transform duration-[800ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{ transform: `translateX(${offset}px)` }}
                >
                  <div
                    className="h-full"
                    style={{
                      backgroundPosition: `${scroll}px 0`,
                      backgroundImage: [
                        // sprocket holes, top and bottom rows
                        "radial-gradient(circle at 6px 4px, var(--ink) 2px, transparent 2.5px)",
                        "radial-gradient(circle at 6px calc(100% - 4px), var(--ink) 2px, transparent 2.5px)",
                        // frame dividers
                        "linear-gradient(90deg, transparent 46px, rgba(0,0,0,0.9) 46px 48px)",
                        "linear-gradient(180deg, var(--steel) 0 8px, rgba(143,163,184,0.16) 8px calc(100% - 8px), var(--steel) calc(100% - 8px))",
                      ].join(","),
                      backgroundSize: "12px 100%, 12px 100%, 48px 100%, 100% 100%",
                      opacity: s.positionMs === null ? 0.25 : 0.75,
                    }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {/* shared playhead */}
      <div className="pointer-events-none absolute inset-y-[-4px] left-[calc(4rem+0.75rem)] right-0">
        <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-tungsten shadow-[0_0_10px_rgba(232,163,61,0.8)]" />
      </div>
      {flash > 0 && (
        <div
          key={flash}
          className="lock-flash pointer-events-none absolute inset-0 rounded-[2px] bg-tungsten"
        />
      )}
      {progress !== null && (
        <div className="mt-2 ml-[calc(4rem+0.75rem)] h-px bg-rule">
          <div className="h-px bg-steel" style={{ width: `${progress * 100}%` }} />
        </div>
      )}
      <style>{`
        .lock-flash { animation: lock-flash 450ms var(--ease-dolly) forwards; }
        @keyframes lock-flash { 0% { opacity: 0.45; } 100% { opacity: 0; } }
        @media (prefers-reduced-motion: reduce) { .lock-flash { animation-duration: 1ms; } }
      `}</style>
    </div>
  );
}
