"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { APP_NAME, APP_SUBTITLE, PEOPLE } from "@/config/pact";
import { useReducedMotion } from "@/hooks/useReducedMotion";

const KEY = "pact.openingTitles";
const EASE = [0.22, 1, 0.36, 1] as const;

export function openingTitlesSeenToday(): boolean {
  return localStorage.getItem(KEY) === new Date().toDateString();
}

/**
 * Opening titles after sign-in: the name, a beat, the subtitle, then the
 * credit line. Tap to skip. Shown once per day.
 */
export function OpeningTitles({ onDone }: { onDone: () => void }) {
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);

  useEffect(() => {
    localStorage.setItem(KEY, new Date().toDateString());
    const beats = reduced ? [600, 1200, 2200] : [1400, 2600, 4800];
    const timers = beats.map((ms, i) => window.setTimeout(() => setStep(i + 1), ms));
    return () => timers.forEach(clearTimeout);
  }, [reduced]);

  useEffect(() => {
    if (step >= 3) onDone();
  }, [step, onDone]);

  const fade = (delay = 0) => ({
    initial: { opacity: 0, y: reduced ? 0 : 8 },
    animate: { opacity: 1, y: 0, transition: { duration: reduced ? 0.2 : 1.2, delay, ease: EASE } },
  });

  return (
    <button
      type="button"
      onClick={onDone}
      aria-label="Skip opening titles"
      className="fixed inset-0 z-[60] grid cursor-pointer place-items-center bg-black px-6 text-center"
    >
      <AnimatePresence>
        {step < 3 && (
          <motion.div exit={{ opacity: 0, transition: { duration: 0.4 } }} className="max-w-3xl">
            <motion.h1
              {...fade(0.2)}
              className="font-display text-4xl leading-tight sm:text-6xl lg:text-7xl"
            >
              {APP_NAME}
            </motion.h1>
            {step >= 1 && (
              <motion.p
                {...fade()}
                className="mt-5 font-display text-xl italic text-celluloid-dim sm:text-3xl"
              >
                {APP_SUBTITLE}
              </motion.p>
            )}
            {step >= 2 && (
              <motion.p {...fade()} className="label mt-12 text-xs text-tungsten sm:text-sm">
                A pact between {PEOPLE.darsh.name} &amp; {PEOPLE.hitarth.name}
              </motion.p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      <span className="label absolute bottom-8 text-[10px] text-celluloid-dim">Tap to skip</span>
    </button>
  );
}
