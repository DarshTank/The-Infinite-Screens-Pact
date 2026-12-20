import type { ReactNode } from "react";

/**
 * The stage. On laptops it is a 2.39:1 frame whose black bars carry the status
 * line (top) and navigation / control deck (bottom). On phones the bars become
 * a slim top strip and a bottom control deck around a scrolling stage.
 */
export function Letterbox({
  top,
  bottom,
  children,
}: {
  top?: ReactNode;
  bottom?: ReactNode;
  children: ReactNode;
}) {
  // Laptop height kept free for the bars: the top bar plus, with a deck, the deck itself.
  const reserve = bottom ? "13.5rem" : "8rem";
  return (
    <div
      className="flex min-h-dvh flex-col bg-black lg:justify-center"
      style={{ "--stage-reserve": reserve } as React.CSSProperties}
    >
      <header className="sticky top-0 z-30 flex min-h-12 items-center border-b border-rule bg-black/95 px-4 backdrop-blur lg:static lg:h-16 lg:flex-none lg:items-end lg:border-none lg:pb-3">
        <div className="stage-frame mx-auto w-full max-w-[87.5rem]">{top}</div>
      </header>
      <main className="stage-frame stage-grid relative flex-1 bg-ink lg:mx-auto lg:aspect-[2/1] xl:aspect-[2.39/1] lg:flex-none lg:overflow-y-auto lg:overflow-x-hidden lg:rounded-[2px] lg:shadow-[0_0_0_1px_rgba(237,230,214,0.06),0_0_120px_rgba(232,163,61,0.07)]">
        {children}
      </main>
      {bottom ? (
        <footer className="sticky bottom-0 z-30 border-t border-rule bg-black/95 px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-3 backdrop-blur lg:static lg:flex-none lg:border-none lg:pt-4">
          <div className="stage-frame mx-auto w-full max-w-[87.5rem]">{bottom}</div>
        </footer>
      ) : null}
    </div>
  );
}
