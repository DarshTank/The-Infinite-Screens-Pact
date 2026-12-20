"use client";

import { LogOut, Settings, Users, WifiOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { APP_NAME } from "@/config/pact";
import { useSession } from "@/lib/session";
import type { BoothModel } from "./useBooth";

export function StatusStrip({ b }: { b: BoothModel }) {
  return (
    <div className="flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- a tiny static SVG */}
      <img src="/brand/mark-small.svg" alt="" width={24} height={24} className="size-6" />
      <span className="label hidden text-[11px] text-celluloid-dim sm:inline">{APP_NAME}</span>
      <ul className="flex items-center gap-3" aria-label="Projector agents">
        {b.seats.map((s) => (
          <li key={s.uid} className="flex items-center gap-1.5 text-xs text-celluloid-dim">
            <span
              aria-hidden
              className="size-2 rounded-full"
              style={{
                background: s.agentOnline ? "var(--grade-sync)" : "transparent",
                border: s.agentOnline ? "none" : "1px solid var(--celluloid-dim)",
              }}
            />
            <span>
              {s.person.shortName}
              <span className="sr-only">{s.agentOnline ? " agent online" : " agent offline"}</span>
            </span>
          </li>
        ))}
      </ul>
      <div className="ml-auto flex items-center gap-1">
        {b.offline ? (
          <span
            role="status"
            className="label flex items-center gap-2 rounded-full bg-grade-break/15 px-3 py-1 text-[11px] text-grade-break"
          >
            <WifiOff size={14} aria-hidden /> Offline
          </span>
        ) : (
          <span className="label hidden items-center gap-2 text-[11px] text-celluloid-dim sm:flex">
            <span aria-hidden className="size-1.5 rounded-full bg-grade-sync" /> Live
          </span>
        )}
        <Link
          href="/pact"
          aria-label="The Pact"
          className="grid size-11 place-items-center sm:size-12 text-celluloid-dim hover:text-celluloid"
        >
          <Users size={20} />
        </Link>
        <Link
          href="/settings"
          aria-label="Settings"
          className="grid size-11 place-items-center sm:size-12 text-celluloid-dim hover:text-celluloid"
        >
          <Settings size={20} />
        </Link>
        <SignOutButton />
      </div>
    </div>
  );
}

/** Two taps: the first arms it for a few seconds, the second signs out. */
function SignOutButton() {
  const { signOutNow } = useSession();
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);

  return (
    <button
      type="button"
      aria-label={armed ? "Tap again to sign out" : "Sign out"}
      title={armed ? "Tap again to sign out" : "Sign out"}
      onClick={() => (armed ? void signOutNow() : setArmed(true))}
      onBlur={() => setArmed(false)}
      className={
        armed
          ? "label flex size-11 items-center justify-center gap-2 rounded-full border border-grade-break/60 text-[11px] text-grade-break sm:h-9 sm:w-auto sm:px-3"
          : "grid size-11 place-items-center sm:size-12 text-celluloid-dim hover:text-grade-break"
      }
    >
      <LogOut size={armed ? 16 : 20} aria-hidden />
      {armed ? <span className="hidden sm:inline">Sign out?</span> : null}
    </button>
  );
}
