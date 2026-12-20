"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { useReducedMotion } from "@/hooks/useReducedMotion";

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Full-screen chapter title between screens: 600 ms in, a beat, 400 ms out.
 * Shown once per `sessionKey` per browser session; skipped on repeat visits.
 */
export function ChapterCard({
  chapter,
  title,
  sessionKey,
  onDone,
}: {
  chapter: string;
  title: string;
  sessionKey?: string;
  onDone?: () => void;
}) {
  const reduced = useReducedMotion();
  const key = sessionKey ? `pact.chapter.${sessionKey}` : null;
  const [visible, setVisible] = useState(
    () => typeof window !== "undefined" && !(key && sessionStorage.getItem(key)),
  );

  useEffect(() => {
    if (!visible) {
      onDone?.();
      return;
    }
    if (key) sessionStorage.setItem(key, "1");
    const t = window.setTimeout(() => setVisible(false), reduced ? 900 : 600 + 900);
    return () => window.clearTimeout(t);
    // Runs once: the card plays a single time per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AnimatePresence onExitComplete={onDone}>
      {visible && (
        <motion.div
          key="chapter"
          role="presentation"
          onClick={() => setVisible(false)}
          className="fixed inset-0 z-[60] grid cursor-pointer place-items-center bg-black"
          initial={{ opacity: reduced ? 1 : 0 }}
          animate={{ opacity: 1, transition: { duration: reduced ? 0 : 0.6, ease: EASE } }}
          exit={{ opacity: 0, transition: { duration: reduced ? 0.15 : 0.4, ease: EASE } }}
        >
          <div className="px-6 text-center">
            <motion.p
              className="label text-sm text-tungsten sm:text-base"
              initial={{ opacity: 0, y: reduced ? 0 : 6 }}
              animate={{
                opacity: 1,
                y: 0,
                transition: { delay: reduced ? 0 : 0.1, duration: 0.4, ease: EASE },
              }}
            >
              {chapter}
            </motion.p>
            <motion.h2
              className="label mt-4 text-4xl leading-none tracking-[0.12em] text-celluloid sm:text-6xl lg:text-7xl"
              initial={{ opacity: 0, letterSpacing: reduced ? "0.12em" : "0.3em" }}
              animate={{
                opacity: 1,
                letterSpacing: "0.12em",
                transition: { duration: reduced ? 0 : 0.8, ease: EASE },
              }}
            >
              {title}
            </motion.h2>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
