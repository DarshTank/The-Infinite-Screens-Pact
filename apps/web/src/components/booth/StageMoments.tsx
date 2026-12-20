"use client";

import { formatTimecode } from "@pact/protocol";
import { motion } from "motion/react";
import { PEOPLE } from "@/config/pact";
import { Timecode } from "@/components/cinema/Timecode";
import { useReducedMotion } from "@/hooks/useReducedMotion";

/** After 2 minutes on pause: an intermission card with the paused timecode and who paused. */
export function Intermission({ positionMs, by }: { positionMs: number | null; by: string | null }) {
  return (
    <div className="absolute inset-0 z-10 grid place-items-center bg-ink/92 backdrop-blur-sm">
      <div className="text-center">
        <p className="label text-xs text-tungsten">Intermission</p>
        <Timecode ms={positionMs} size="xl" className="mt-4 block text-celluloid" />
        {by ? <p className="mt-4 text-sm text-celluloid-dim">Paused by {by}</p> : null}
      </div>
    </div>
  );
}

/** The film reached its end: short credits. Nothing is stored. */
export function EndCredits({
  fileName,
  watchedMs,
  onClose,
}: {
  fileName: string | null;
  watchedMs: number | null;
  onClose: () => void;
}) {
  const reduced = useReducedMotion();
  const lines = [
    { k: "The feature", v: fileName ?? "Untitled reel" },
    { k: "Running time together", v: watchedMs ? formatTimecode(watchedMs) : "—" },
    { k: "Screened by", v: `${PEOPLE.darsh.name} & ${PEOPLE.hitarth.name}` },
  ];
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label="Close end credits"
      className="absolute inset-0 z-20 overflow-hidden bg-black text-center"
    >
      <motion.div
        className="flex flex-col items-center gap-10 px-6"
        initial={{ y: reduced ? 0 : "60vh", opacity: reduced ? 0 : 1 }}
        animate={{
          y: reduced ? 0 : "-10vh",
          opacity: 1,
          transition: { duration: reduced ? 0.3 : 14, ease: "linear" },
        }}
      >
        <p className="label pt-16 text-xs text-tungsten">End credits</p>
        {lines.map((l) => (
          <div key={l.k}>
            <p className="label text-[11px] text-celluloid-dim">{l.k}</p>
            <p className="mt-2 max-w-xl break-words font-display text-2xl sm:text-4xl">{l.v}</p>
          </div>
        ))}
        <p className="font-display text-lg italic text-celluloid-dim">Fin.</p>
      </motion.div>
    </button>
  );
}
