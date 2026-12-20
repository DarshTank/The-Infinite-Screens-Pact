"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { FrameLines } from "@/components/cinema/FrameLines";
import { ProjectorBeam } from "@/components/cinema/ProjectorBeam";
import { ProjectorGlow, WarmUp } from "@/components/cinema/ProjectorGlow";
import { TheatreRow } from "@/components/cinema/TheatreRow";
import { OpeningTitles, openingTitlesSeenToday } from "@/components/shell/OpeningTitles";
import { APP_SUBTITLE, PEOPLE } from "@/config/pact";
import { useSession } from "@/lib/session";

type Style = React.CSSProperties & Record<`--${string}`, string>;

/** The Lobby: opening title and Google sign-in. Members go straight to the Booth. */
export default function Lobby() {
  const { status, signIn, error } = useSession();
  const router = useRouter();
  const [titles, setTitles] = useState<"pending" | "showing" | "done">("pending");
  const [busy, setBusy] = useState(false);

  // Decide once, on becoming a member, whether today's opening titles still need showing.
  if (status === "member" && titles === "pending") {
    setTitles(openingTitlesSeenToday() ? "done" : "showing");
  }

  useEffect(() => {
    if (status === "private") router.replace("/private");
    if (status === "member" && titles === "done") router.replace("/booth");
  }, [status, titles, router]);

  const finish = useCallback(() => setTitles("done"), []);

  if (status === "misconfigured") {
    return (
      <main className="grid min-h-dvh place-items-center p-8 text-center">
        <div className="max-w-md">
          <p className="label text-xs text-grade-break">Reel missing</p>
          <p className="mt-4 text-celluloid-dim">
            Firebase is not configured. Add the NEXT_PUBLIC_FIREBASE_* variables (see .env.example).
          </p>
        </div>
      </main>
    );
  }
  // While auth is still resolving, the lobby itself is shown (server-rendered, so the
  // title paints at once) with the button held until Firebase answers.
  const checking = status === "loading";
  if (status === "member")
    return titles === "showing" ? (
      <OpeningTitles onDone={finish} />
    ) : (
      <WarmUp label="Entering the booth" />
    );

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-6 pb-[clamp(5.5rem,19dvh,9rem)] pt-[clamp(2.25rem,7dvh,4rem)] short:pb-6">
      <ProjectorBeam flare motes={24} />
      <FrameLines topLeft="Lobby · 2.39 : 1" bottomLeft="House lights down" inset="0.75rem" />
      <TheatreRow className="absolute inset-x-0 bottom-0 h-[clamp(5rem,18dvh,12rem)] w-full short:hidden" />

      <div className="relative flex max-w-2xl flex-col items-center text-center">
        <Image
          src="/brand/mark.svg"
          alt=""
          width={208}
          height={208}
          priority
          className="rise mb-[clamp(0.25rem,1.5dvh,1rem)] size-[clamp(5rem,24dvh,13rem)] drop-shadow-[0_20px_40px_rgba(0,0,0,0.8)]"
        />
        <p className="rise label text-xs text-tungsten" style={{ "--d": "150ms" } as Style}>
          A private screening
        </p>
        <h1
          className="rise mt-[clamp(0.5rem,2dvh,1.25rem)] font-display text-[clamp(2.25rem,min(10.5vw,8.5dvh),4.5rem)] leading-[1.02] [text-shadow:0_0_40px_rgba(232,163,61,0.18)]"
          style={{ "--d": "280ms" } as Style}
        >
          <span className="block short:inline">The Infinite</span>{" "}
          <span className="block short:inline">Screens Pact</span>
        </h1>
        <div
          aria-hidden
          className="rise mt-[clamp(0.5rem,2dvh,1.25rem)] flex items-center gap-4 text-tungsten"
          style={{ "--d": "420ms" } as Style}
        >
          <span className="h-px w-16 bg-gradient-to-r from-transparent to-tungsten/70 sm:w-28" />
          <svg viewBox="0 0 10 10" className="size-3">
            <path d="M5 0L6.2 3.8 10 5 6.2 6.2 5 10 3.8 6.2 0 5 3.8 3.8Z" fill="currentColor" />
          </svg>
          <span className="h-px w-16 bg-gradient-to-l from-transparent to-tungsten/70 sm:w-28" />
        </div>
        <p
          className="rise mt-[clamp(0.25rem,1.5dvh,1rem)] font-display text-xl italic text-tungsten sm:text-2xl"
          style={{ "--d": "520ms" } as Style}
        >
          {APP_SUBTITLE}
        </p>
        <p
          className="rise label mt-[clamp(0.75rem,4dvh,2.5rem)] text-[11px] text-celluloid-dim"
          style={{ "--d": "640ms" } as Style}
        >
          Screened by {PEOPLE.darsh.name} &amp; {PEOPLE.hitarth.name}
        </p>
        <div className="rise mt-[clamp(1rem,5dvh,3rem)]" style={{ "--d": "780ms" } as Style}>
          <ProjectorGlow>
            <button
              type="button"
              disabled={busy || checking}
              aria-busy={checking || busy}
              onClick={async () => {
                setBusy(true);
                await signIn();
                setBusy(false);
              }}
              className="label group relative min-h-12 overflow-hidden rounded-full bg-[radial-gradient(circle_at_50%_0%,#f6c46e,var(--tungsten)_60%,#c4801f)] px-9 text-sm text-ink shadow-[0_0_40px_rgba(232,163,61,0.35)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.02] disabled:opacity-60"
            >
              <span
                aria-hidden
                className="absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-white/25 opacity-0 transition-[left,opacity] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:left-[120%] group-hover:opacity-100"
              />
              <span className="relative">
                {busy
                  ? "Opening the doors…"
                  : checking
                    ? "Checking your ticket…"
                    : "Sign in with Google"}
              </span>
            </button>
          </ProjectorGlow>
        </div>
        {error ? (
          <p role="alert" className="mt-6 max-w-sm text-sm text-grade-break">
            {error}
          </p>
        ) : null}
      </div>
    </main>
  );
}
