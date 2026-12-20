"use client";

import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { Timecode } from "./Timecode";

export interface ToastData {
  id: string;
  who: string;
  /** "paused at", "jumped back 10 s to", … */
  verb: string;
  positionMs: number | null;
  /** Full sentence for screen readers. */
  text: string;
}

/**
 * A command toast as a frozen frame: the timecode large, the person's name
 * stamped across it at an angle. Gone after 2.5 s (timed by the parent).
 */
export function FreezeFrameToast({ toast }: { toast: ToastData | null }) {
  const reduced = useReducedMotion();
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-16 z-[56] flex justify-center px-4"
    >
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={reduced ? { opacity: 0 } : { opacity: 0, x: 80, filter: "blur(8px)" }}
            animate={{
              opacity: 1,
              x: 0,
              filter: "blur(0px)",
              transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] },
            }}
            exit={{ opacity: 0, transition: { duration: 0.4 } }}
            className="relative overflow-hidden rounded-sm border border-celluloid/30 bg-ink-raised px-6 py-4 shadow-2xl"
            style={{ filter: "sepia(0.15)" }}
          >
            <span className="sr-only">{toast.text}</span>
            <div aria-hidden className="flex flex-col items-center">
              <span className="label text-[11px] text-celluloid-dim">{toast.verb}</span>
              <Timecode ms={toast.positionMs} size="lg" placeholder="" />
            </div>
            <span
              aria-hidden
              className="label absolute inset-0 grid place-items-center text-3xl text-tungsten mix-blend-screen"
              style={{ transform: "rotate(-9deg)", textShadow: "0 0 18px rgba(232,163,61,0.35)" }}
            >
              {toast.who}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
