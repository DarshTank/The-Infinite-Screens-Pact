"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "@/hooks/useReducedMotion";

const FPS = 24;
const pad = (n: number) => String(n).padStart(2, "0");

/** Time of day as camera timecode, HH:MM:SS:FF at 24 fps (frames dropped under reduced motion). */
function todTimecode(d: Date, frames: boolean): string {
  const base = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  return frames ? `${base}:${pad(Math.floor((d.getMilliseconds() / 1000) * FPS))}` : base;
}

/**
 * Viewfinder frame lines: corner marks like a camera monitor, an aspect label
 * and a running time-of-day timecode. The timecode is written straight to the
 * DOM each frame, so it never re-renders React.
 */
export function FrameLines({
  topLeft = "2.39 : 1",
  bottomLeft,
  bottomRight,
  inset = "1rem",
  timecodeAt = "top",
  cross = true,
  className = "",
}: {
  /** The centre cross; off on pages where content sits under it. */
  cross?: boolean;
  /** Where the running timecode sits; "bottom" keeps the top corners clear. */
  timecodeAt?: "top" | "bottom";
  topLeft?: string;
  bottomLeft?: string;
  bottomRight?: string;
  inset?: string;
  className?: string;
}) {
  const tc = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    let raf = 0;
    let timer = 0;
    const paint = () => {
      if (tc.current) tc.current.textContent = todTimecode(new Date(), !reduced);
    };
    if (reduced) {
      paint();
      timer = window.setInterval(paint, 1000);
    } else {
      const loop = () => {
        paint();
        raf = requestAnimationFrame(loop);
      };
      loop();
    }
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(timer);
    };
  }, [reduced]);

  const corner = "absolute size-5 border-celluloid/35";
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute select-none ${className}`}
      style={{ inset }}
    >
      <span className={`${corner} left-0 top-0 border-l border-t`} />
      <span className={`${corner} right-0 top-0 border-r border-t`} />
      <span className={`${corner} bottom-0 left-0 border-b border-l`} />
      <span className={`${corner} bottom-0 right-0 border-b border-r`} />
      {/* centre cross */}
      {cross ? (
        <>
          <span className="absolute left-1/2 top-1/2 h-3 w-px -translate-x-1/2 -translate-y-1/2 bg-celluloid/15" />
          <span className="absolute left-1/2 top-1/2 h-px w-3 -translate-x-1/2 -translate-y-1/2 bg-celluloid/15" />
        </>
      ) : null}
      {topLeft ? (
        <span className="label absolute left-7 top-1.5 text-[10px] text-celluloid/45">
          {topLeft}
        </span>
      ) : null}
      <span
        className={`timecode absolute right-7 flex items-center gap-2 text-[11px] text-celluloid/50 ${timecodeAt === "top" ? "top-1" : "bottom-1"}`}
      >
        {timecodeAt === "bottom" && bottomRight ? (
          <span className="label mr-2 text-[10px] text-celluloid/45">{bottomRight}</span>
        ) : null}
        <span className="size-1.5 rounded-full bg-grade-break/80" />
        TOD <span ref={tc}>--:--:--</span>
      </span>
      {bottomLeft ? (
        <span className="label absolute bottom-1.5 left-7 text-[10px] text-celluloid/45">
          {bottomLeft}
        </span>
      ) : null}
      {bottomRight && timecodeAt === "top" ? (
        <span className="label absolute bottom-1.5 right-7 text-[10px] text-celluloid/45">
          {bottomRight}
        </span>
      ) : null}
    </div>
  );
}
