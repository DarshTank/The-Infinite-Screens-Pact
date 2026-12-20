"use client";

import { Check, Circle } from "lucide-react";
import { useState, type ReactNode } from "react";
import { PageFrame } from "@/components/pages/PageFrame";
import { MemberGate } from "@/components/shell/MemberGate";
import { agentOnline } from "@/lib/booth";
import { firebase } from "@/lib/firebase";
import { sendCommand } from "@/lib/room";
import { useSession } from "@/lib/session";

export default function SetupPage() {
  return (
    <MemberGate>
      <Setup />
    </MemberGate>
  );
}

function Setup() {
  const { room, user, serverNow, deviceId } = useSession();
  const [testId, setTestId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const uid = user?.uid ?? "";
  const agent = room.agents?.[uid];
  const linked = agentOnline(room, uid, serverNow());
  const vlc = Boolean(agent?.vlcRunning);
  const ack = room.acks?.[uid];
  const tested = Boolean(testId && ack?.commandId === testId && ack.status === "done");

  const sendTest = async () => {
    setErr(null);
    try {
      // A harmless command for this laptop only: re-run the English audio rule.
      const cmd = await sendCommand(
        firebase().db,
        { uid, deviceId, serverNow: serverNow() },
        { type: "set_audio", trackId: "english", target: uid },
      );
      setTestId(cmd.id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <PageFrame title="Pre-production" chapter="Chapter Zero: Pre-production">
      <ol className="flex flex-col gap-6">
        <Step n={1} done={vlc} title="Install VLC">
          Free from{" "}
          <a
            className="text-tungsten underline underline-offset-2"
            href="https://www.videolan.org/vlc/"
            target="_blank"
            rel="noreferrer"
          >
            videolan.org
          </a>
          . The agent starts it for you; you never open VLC yourself.
        </Step>
        <Step n={2} done={linked} title="Download the projector agent">
          <a
            href="/download"
            className="label mt-2 inline-flex min-h-12 items-center rounded-full bg-tungsten px-5 text-xs text-ink"
          >
            Download for Windows
          </a>
          <p className="mt-3">
            The build is unsigned, so Windows SmartScreen warns on first run: choose{" "}
            <strong className="text-celluloid">More info</strong>, then{" "}
            <strong className="text-celluloid">Run anyway</strong>.
          </p>
        </Step>
        <Step n={3} done={linked} title="Link the agent to your account">
          On first start the agent opens this site in your browser. Sign in and press{" "}
          <strong className="text-celluloid">Link this laptop</strong>. A tray icon appears when it
          is connected.
        </Step>
        <Step n={4} done={vlc && Boolean(agent?.file)} title="Open a movie">
          Right-click the tray icon → <strong className="text-celluloid">Open movie…</strong>
        </Step>
        <Step n={5} done={tested} title="Send a test command">
          <button
            type="button"
            disabled={!linked}
            onClick={sendTest}
            className="label mt-2 min-h-12 rounded-full border border-rule px-5 text-xs disabled:opacity-40"
          >
            Send test to my laptop
          </button>
          {testId && !tested ? <p className="mt-2">Waiting for your laptop to answer…</p> : null}
          {ack?.commandId === testId && ack?.status === "failed" ? (
            <p className="mt-2 text-grade-break">{ack.error}</p>
          ) : null}
          {err ? <p className="mt-2 text-grade-break">{err}</p> : null}
        </Step>
      </ol>
    </PageFrame>
  );
}

function Step({
  n,
  done,
  title,
  children,
}: {
  n: number;
  done: boolean;
  title: string;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-4">
      <span
        aria-hidden
        className={`mt-1 grid size-8 shrink-0 place-items-center rounded-full border ${done ? "border-grade-sync text-grade-sync" : "border-rule text-celluloid-dim"}`}
      >
        {done ? <Check size={16} /> : <Circle size={6} fill="currentColor" />}
      </span>
      <div>
        <h2 className="font-display text-2xl">
          <span className="timecode mr-2 text-sm text-celluloid-dim">
            {String(n).padStart(2, "0")}
          </span>
          {title}
          <span className="sr-only">{done ? " (done)" : " (to do)"}</span>
        </h2>
        <div className="mt-1 text-sm text-celluloid-dim">{children}</div>
      </div>
    </li>
  );
}
