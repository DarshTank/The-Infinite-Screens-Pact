"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/hooks/useReducedMotion";

/**
 * An original leader-style countdown: a ring with a sweeping hand and a falling
 * number, timed in server time to finish exactly at `executeAt`.
 */
export function LeaderCountdown({
  executeAt,
  serverNow,
  caption,
  onDone,
}: {
  executeAt: number;
  serverNow: () => number;
  caption?: string;
  onDone?: () => void;
}) {
  const reduced = useReducedMotion();
  const [remaining, setRemaining] = useState(() => executeAt - serverNow());
  const [total] = useState(() => Math.max(1, executeAt - serverNow()));
  const done = useRef(false);

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const r = executeAt - serverNow();
      setRemaining(r);
      if (r <= 0) {
        if (!done.current) {
          done.current = true;
          onDone?.();
        }
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [executeAt, serverNow, onDone]);

  if (remaining <= 0) return null;
  const seconds = Math.ceil(remaining / 1000);
  // The hand sweeps once per second, like a leader; the final partial second sweeps what's left.
  const withinSecond = (remaining % 1000) / 1000;
  const sweep = reduced ? 0 : (1 - withinSecond) * 360;
  const R = 46;
  const C = 2 * Math.PI * R;

  return (
    <div
      role="timer"
      aria-label={`Starting in ${seconds}`}
      className="pointer-events-none fixed inset-0 z-[55] grid place-items-center bg-black/70"
    >
      <div className="flex flex-col items-center gap-5">
        <svg viewBox="0 0 120 120" className="size-56 sm:size-72" aria-hidden>
          <circle cx="60" cy="60" r="56" fill="none" stroke="var(--rule)" strokeWidth="1" />
          <circle
            cx="60"
            cy="60"
            r={R}
            fill="none"
            stroke="var(--celluloid)"
            strokeOpacity="0.25"
            strokeWidth="1"
          />
          <line x1="4" y1="60" x2="116" y2="60" stroke="var(--rule)" />
          <line x1="60" y1="4" x2="60" y2="116" stroke="var(--rule)" />
          {/* the swept wedge */}
          <circle
            cx="60"
            cy="60"
            r={R / 2}
            fill="none"
            stroke="var(--tungsten)"
            strokeOpacity="0.22"
            strokeWidth={R}
            strokeDasharray={`${(sweep / 360) * Math.PI * R} ${Math.PI * R}`}
            transform="rotate(-90 60 60)"
          />
          <line
            x1="60"
            y1="60"
            x2="60"
            y2={60 - R}
            stroke="var(--tungsten)"
            strokeWidth="1.5"
            transform={`rotate(${sweep} 60 60)`}
          />
          <circle
            cx="60"
            cy="60"
            r={R}
            fill="none"
            stroke="var(--tungsten)"
            strokeWidth="2"
            strokeDasharray={`${(remaining / total) * C} ${C}`}
            transform="rotate(-90 60 60)"
          />
          <text
            x="60"
            y="60"
            dominantBaseline="central"
            textAnchor="middle"
            fill="var(--celluloid)"
            style={{ font: "500 52px var(--font-mono)" }}
          >
            {seconds}
          </text>
        </svg>
        {caption ? <p className="label text-sm text-celluloid">{caption}</p> : null}
      </div>
    </div>
  );
}
