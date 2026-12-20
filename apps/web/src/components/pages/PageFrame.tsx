import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ChapterCard } from "@/components/cinema/ChapterCard";
import { FrameLines } from "@/components/cinema/FrameLines";
import { ProjectorBeam } from "@/components/cinema/ProjectorBeam";
import { Letterbox } from "@/components/cinema/Letterbox";

/**
 * A secondary screen inside the letterbox, with a way back to the Booth.
 * "Chapter Four: The Pact" also plays as a chapter card, once per browser session.
 */
export function PageFrame({
  title,
  chapter,
  children,
}: {
  title: string;
  chapter?: string;
  children: ReactNode;
}) {
  const [number, name] = chapter?.split(": ") ?? [];
  return (
    <>
      {number && name ? <ChapterCard chapter={number} title={name} sessionKey={number} /> : null}
      <Letterbox
        top={
          <div className="flex items-center gap-2">
            <Link
              href="/booth"
              aria-label="Back to the Booth"
              className="grid size-12 place-items-center text-celluloid-dim hover:text-celluloid"
            >
              <ArrowLeft size={20} />
            </Link>
            <span className="label text-[11px] text-celluloid-dim">
              {chapter ?? "The Infinite Screens Pact"}
            </span>
          </div>
        }
      >
        <ProjectorBeam intensity={0.4} motes={6} />
        <FrameLines
          cross={false}
          className="hidden lg:block"
          topLeft={number ?? "2.39 : 1"}
          bottomLeft={name ?? title}
        />
        <div className="relative mx-auto h-full max-w-3xl overflow-y-auto px-5 py-8 lg:py-12">
          <p className="label text-[11px] text-tungsten">{number ?? "The Infinite Screens Pact"}</p>
          <h1 className="mt-2 font-display text-4xl [text-shadow:0_0_40px_rgba(232,163,61,0.15)] sm:text-5xl">
            {title}
          </h1>
          <div
            aria-hidden
            className="mt-4 h-px w-24 bg-gradient-to-r from-tungsten/70 to-transparent"
          />
          <div className="mt-8">{children}</div>
        </div>
      </Letterbox>
    </>
  );
}
