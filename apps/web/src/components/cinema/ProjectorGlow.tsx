import type { ReactNode } from "react";

/** Warm projector light through haze: behind Play, the loading state and empty states. */
export function ProjectorGlow({
  children,
  intensity = 1,
  className = "",
}: {
  children?: ReactNode;
  intensity?: number;
  className?: string;
}) {
  return (
    <div className={`relative isolate ${className}`}>
      <div
        aria-hidden
        className="projector-glow pointer-events-none absolute left-1/2 top-1/2 -z-10 aspect-square w-[160%] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          opacity: 0.55 * intensity,
          background:
            "radial-gradient(circle, rgba(232,163,61,0.35) 0%, rgba(232,163,61,0.12) 30%, rgba(232,163,61,0) 65%)",
        }}
      />
      {children}
      <style>{`
        .projector-glow { animation: glow-flicker 4s ease-in-out infinite; }
        @keyframes glow-flicker {
          0%, 100% { filter: brightness(1); }
          47% { filter: brightness(1.08); }
          50% { filter: brightness(0.94); }
          53% { filter: brightness(1.05); }
        }
        @media (prefers-reduced-motion: reduce) { .projector-glow { animation: none; } }
      `}</style>
    </div>
  );
}

/** Loading: a projector warming up, never a spinner. */
export function WarmUp({ label = "Warming up the projector" }: { label?: string }) {
  return (
    <div role="status" className="grid min-h-dvh place-items-center bg-ink">
      <ProjectorGlow intensity={1.2}>
        <div className="flex flex-col items-center gap-6 px-10 py-16">
          <div aria-hidden className="warm-lamp size-3 rounded-full bg-tungsten" />
          <p className="label text-xs text-celluloid-dim">{label}</p>
        </div>
      </ProjectorGlow>
      <style>{`
        .warm-lamp { box-shadow: 0 0 40px 12px rgba(232,163,61,0.45); animation: lamp 1.6s var(--ease-dolly) infinite alternate; }
        @keyframes lamp { from { opacity: 0.35; transform: scale(0.8); } to { opacity: 1; transform: scale(1); } }
        @media (prefers-reduced-motion: reduce) { .warm-lamp { animation: none; } }
      `}</style>
    </div>
  );
}
