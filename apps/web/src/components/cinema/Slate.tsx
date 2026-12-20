import type { ReactNode } from "react";
import { APP_NAME } from "@/config/pact";
import { Timecode } from "./Timecode";

export interface SlateProps {
  name: string;
  photoURL?: string;
  /** Movie file name, or null. */
  roll: string | null;
  sceneMs: number | null;
  take: number;
  status: ReactNode;
  footer?: ReactNode;
  dim?: boolean;
  awaiting?: string;
  /** "A" or "B": which camera this seat is. */
  cam?: string;
}

function slateDate(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}·${p(d.getMonth() + 1)}·${String(d.getFullYear()).slice(2)}`;
}

/**
 * A person's card as a real clapperboard: a hinged, striped clapstick that
 * claps each time this seat takes a command, over a chalk slate ruled into
 * cells, lit from above.
 */
export function Slate({
  name,
  photoURL,
  roll,
  sceneMs,
  take,
  status,
  footer,
  dim,
  awaiting,
  cam,
}: SlateProps) {
  return (
    <section
      aria-label={`${name}'s slate`}
      className={`@container relative ${dim ? "opacity-75" : ""}`}
    >
      {/* The clapper: a fixed striped band with the stick hinged on top. Re-keyed per take, so it claps. */}
      <div aria-hidden className="relative h-11 cramped:h-8">
        <div
          key={awaiting ? "closed" : take}
          className={`clap-stick clap-stripes absolute bottom-1 left-0 right-0 h-5 rounded-t-[3px] shadow-[0_6px_14px_rgba(0,0,0,0.6)] ${awaiting ? "closed opacity-60" : ""}`}
        />
        <div className="absolute bottom-0 left-1 size-3 rounded-full border border-black/60 bg-[#b9b2a2]" />
      </div>
      <div className="clap-stripes-rev h-4 rounded-t-[2px] opacity-90" aria-hidden />

      <div className="chalkboard overflow-hidden rounded-b-md border border-t-0 border-rule shadow-[0_30px_60px_-30px_rgba(0,0,0,0.9)]">
        <div className="flex items-center gap-3 border-b border-rule px-4 py-3">
          {photoURL ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photoURL}
              alt=""
              referrerPolicy="no-referrer"
              className="size-10 rounded-full object-cover ring-1 ring-tungsten/40 grayscale-[35%] contrast-110"
            />
          ) : (
            <div
              aria-hidden
              className="grid size-10 place-items-center rounded-full border border-rule font-display text-lg text-celluloid-dim"
            >
              {name.slice(0, 1)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-2xl leading-tight">{name}</h3>
            <div className="text-sm text-celluloid-dim">{status}</div>
          </div>
          {cam ? (
            <span className="label shrink-0 rounded-[2px] border border-tungsten/40 px-2 py-1 text-[10px] text-tungsten">
              Cam {cam}
            </span>
          ) : null}
        </div>

        {awaiting ? (
          <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
            <EmptySeat />
            <p className="font-display text-2xl text-celluloid-dim">{awaiting}</p>
            <p className="label text-[10px] text-celluloid-dim">Seat held</p>
          </div>
        ) : (
          <dl className="grid grid-cols-4 text-sm [&>div]:border-rule">
            <Cell label="Production" className="col-span-3 border-b border-r cramped:hidden">
              <span className="block truncate font-display text-base">{APP_NAME}</span>
            </Cell>
            <Cell label="Date" className="border-b cramped:hidden">
              <span className="timecode text-sm" suppressHydrationWarning>
                {slateDate()}
              </span>
            </Cell>
            <Cell label="Roll" className="col-span-4 border-b">
              <span className="block truncate" title={roll ?? undefined}>
                {roll ?? <span className="text-celluloid-dim">No reel loaded</span>}
              </span>
            </Cell>
            <Cell label="Scene" className="col-span-3 border-r">
              <Timecode ms={sceneMs} size="fluid" className="text-celluloid" label={`${name} at`} />
            </Cell>
            <Cell label="Take">
              <span className="timecode text-3xl text-tungsten">
                {String(take).padStart(2, "0")}
              </span>
            </Cell>
          </dl>
        )}
        {footer ? (
          <div className="border-t border-rule px-4 py-2 text-xs text-celluloid-dim">{footer}</div>
        ) : null}
      </div>
    </section>
  );
}

function Cell({
  label,
  className = "",
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`min-w-0 px-4 py-2 ${className}`}>
      <dt className="label text-[10px] text-celluloid-dim">{label}</dt>
      <dd className="mt-0.5 min-w-0">{children}</dd>
    </div>
  );
}

/** An empty cinema seat, drawn in line: the place kept for the other person. */
function EmptySeat() {
  return (
    <svg aria-hidden viewBox="0 0 64 56" className="h-12 w-14 text-celluloid-dim">
      <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
        <path d="M14 34 V10 Q14 4 20 4 H44 Q50 4 50 10 V34" />
        <path d="M8 30 H14 V46 H50 V30 H56" />
        <path d="M10 46 V52 M54 46 V52" />
        <path d="M18 34 H46" opacity="0.6" />
      </g>
      <rect x="27" y="10" width="10" height="3" rx="1" fill="var(--tungsten)" opacity="0.8" />
    </svg>
  );
}
