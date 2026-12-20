/**
 * A projector beam falling from a port at the top: a cone of warm light with
 * haze drifting through it and dust catching the light. Purely decorative;
 * still under reduced motion.
 */

/** Deterministic pseudo-random numbers, so server and client render the same motes. */
function rand(i: number, salt: number): number {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function ProjectorBeam({
  intensity = 1,
  motes = 16,
  flare = false,
  className = "",
}: {
  intensity?: number;
  motes?: number;
  /** An anamorphic streak at the lamp. */
  flare?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      <div className="beam absolute inset-0" style={{ opacity: intensity }}>
        <div className="beam-fill absolute inset-0" />
        <div className="beam-haze left-[10%] top-[18%]" />
        <div className="beam-haze b left-[30%] top-[42%]" />
        {Array.from({ length: motes }, (_, i) => (
          <span
            key={i}
            className="mote"
            style={
              {
                left: `${36 + rand(i, 1) * 28}%`,
                top: `${8 + rand(i, 2) * 80}%`,
                opacity: 0.3 + rand(i, 3) * 0.5,
                transform: `scale(${0.6 + rand(i, 4) * 1.1})`,
                "--dur": `${14 + rand(i, 5) * 16}s`,
                "--delay": `${-rand(i, 6) * 20}s`,
                "--dx": `${(rand(i, 7) - 0.5) * 60}px`,
                "--dy": `${-20 - rand(i, 8) * 60}px`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
      {/* The projection port: where the light comes from. */}
      <div
        className="absolute left-1/2 top-0 h-6 w-40 -translate-x-1/2 -translate-y-1/2 rounded-[50%] blur-md"
        style={{ background: "rgba(244, 226, 190, 0.55)", opacity: intensity }}
      />
      {flare ? (
        <>
          <div className="flare absolute left-1/2 top-0 h-px w-[90%] -translate-x-1/2" />
          <div className="flare absolute left-1/2 top-0 h-1.5 w-[60%] -translate-x-1/2 -translate-y-[2px] opacity-40 blur-[3px]" />
        </>
      ) : null}
    </div>
  );
}
