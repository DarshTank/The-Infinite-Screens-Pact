"use client";

import Link from "next/link";
import { useEffect } from "react";
import { signOut } from "firebase/auth";
import { firebase, missingFirebaseConfig } from "@/lib/firebase";
import { useSession } from "@/lib/session";

/** Any Google account outside the pact lands here and is signed out. */
export default function PrivateScreening() {
  const { acknowledgePrivate } = useSession();
  useEffect(() => {
    if (missingFirebaseConfig().length) return;
    void signOut(firebase().auth)
      .catch(() => undefined)
      .finally(acknowledgePrivate);
  }, [acknowledgePrivate]);
  return (
    <main className="grid min-h-dvh place-items-center px-6 text-center">
      <div className="max-w-xl">
        <p className="label text-xs text-grade-break">Closed set</p>
        <h1 className="mt-6 font-display text-4xl sm:text-6xl">This screening is private</h1>
        <p className="mt-6 text-celluloid-dim">
          This booth is kept for two people. The account you used isn&apos;t one of them, so
          you&apos;ve been signed out.
        </p>
        <Link
          href="/"
          className="label mt-10 inline-flex min-h-12 items-center rounded-full border border-rule px-6 text-xs text-celluloid hover:border-celluloid-dim"
        >
          Back to the lobby
        </Link>
      </div>
    </main>
  );
}
