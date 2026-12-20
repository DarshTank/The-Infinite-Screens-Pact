/**
 * Film grain: SVG feTurbulence tiles at ~4% opacity, cycled at 12 fps by a CSS
 * steps() animation (cheap: no per-frame filter work). Static under reduced motion.
 */
function tile(seed: number): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' seed='${seed}' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1.4 -0.2'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const TILES = [3, 17, 29, 41].map(tile);

export function FilmGrain({ opacity = 0.04 }: { opacity?: number }) {
  return (
    <>
      <div aria-hidden className="film-grain" style={{ opacity }} />
      <style>{`
        .film-grain {
          pointer-events: none;
          position: fixed;
          inset: -50%;
          z-index: 50;
          background-image: ${TILES[0]};
          animation: grain-cycle 333ms steps(1) infinite;
          mix-blend-mode: overlay;
        }
        @keyframes grain-cycle {
          0% { background-image: ${TILES[0]}; transform: translate(0, 0); }
          25% { background-image: ${TILES[1]}; transform: translate(-3%, 2%); }
          50% { background-image: ${TILES[2]}; transform: translate(2%, -3%); }
          75% { background-image: ${TILES[3]}; transform: translate(-2%, -1%); }
        }
        @media (prefers-reduced-motion: reduce) {
          .film-grain { animation: none; }
        }
      `}</style>
    </>
  );
}
