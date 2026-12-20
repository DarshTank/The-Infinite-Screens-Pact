"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ProjectorGlow, WarmUp } from "@/components/cinema/ProjectorGlow";
import { useSession } from "@/lib/session";

/**
 * Linking the projector. The desktop agent opens this page with ?port&state.
 * After Google sign-in, one click hands the Firebase refresh token to the
 * agent's local server on 127.0.0.1 (fragment only, never sent to any server).
 */
export default function LinkAgentPage() {
  return (
    <Suspense fallback={<WarmUp />}>
      <LinkAgent />
    </Suspense>
  );
}

function LinkAgent() {
  const params = useSearchParams();
  const { status, user, me, signIn, error } = useSession();
  const [linking, setLinking] = useState(false);
  const port = Number(params.get("port"));
  const state = params.get("state") ?? "";
  const valid =
    Number.isInteger(port) &&
    port >= 1024 &&
    port <= 65535 &&
    /^[A-Za-z0-9_-]{16,128}$/.test(state);

  if (!valid) {
    return (
      <Frame>
        <p className="label text-xs text-grade-break">Broken link</p>
        <p className="mt-4 text-celluloid-dim">
          Open this page from the tray agent:{" "}
          <strong className="text-celluloid">Relink account</strong>.
        </p>
      </Frame>
    );
  }
  if (status === "loading") return <WarmUp />;
  if (status === "private") {
    return (
      <Frame>
        <h1 className="font-display text-4xl">This screening is private</h1>
        <p className="mt-4 text-celluloid-dim">
          Only the two members of the pact can link a projector.
        </p>
      </Frame>
    );
  }
  if (status !== "member" || !user || !me) {
    return (
      <Frame>
        <p className="label text-xs text-tungsten">Linking the projector</p>
        <h1 className="mt-4 font-display text-4xl">Sign in to link this laptop</h1>
        <button
          type="button"
          onClick={signIn}
          className="label mt-10 min-h-12 rounded-full bg-tungsten px-8 text-sm text-ink"
        >
          Sign in with Google
        </button>
        {error ? (
          <p role="alert" className="mt-4 text-sm text-grade-break">
            {error}
          </p>
        ) : null}
      </Frame>
    );
  }

  const link = () => {
    setLinking(true);
    const fragment = new URLSearchParams({ state, token: user.refreshToken });
    window.location.replace(`http://127.0.0.1:${port}/callback#${fragment.toString()}`);
  };

  return (
    <Frame>
      <p className="label text-xs text-tungsten">Linking the projector</p>
      <h1 className="mt-4 font-display text-4xl sm:text-5xl">Link this laptop to {me.name}?</h1>
      <p className="mt-4 max-w-md text-celluloid-dim">
        The agent on this laptop will drive VLC as {user.email}. Only continue if you started the
        link from the tray agent just now.
      </p>
      <ProjectorGlow className="mt-10">
        <button
          type="button"
          disabled={linking}
          onClick={link}
          className="label min-h-12 rounded-full bg-tungsten px-8 text-sm text-ink disabled:opacity-60"
        >
          {linking ? "Handing over the reel…" : "Link this laptop"}
        </button>
      </ProjectorGlow>
    </Frame>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center px-6 text-center">
      <div className="flex max-w-xl flex-col items-center">{children}</div>
    </main>
  );
}
