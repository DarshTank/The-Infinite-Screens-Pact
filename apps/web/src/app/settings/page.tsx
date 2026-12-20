"use client";

import {
  DEFAULT_SETTINGS,
  SETTINGS_LIMITS,
  USER_OFFSET_LIMITS,
  type Settings,
} from "@pact/protocol";
import { Download, Minus, Plus } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { PageFrame } from "@/components/pages/PageFrame";
import { GuestList } from "@/components/settings/GuestList";
import { MemberGate } from "@/components/shell/MemberGate";
import { isOwner } from "@/config/pact";
import { releasesUrl } from "@/lib/agentRelease";
import { firebase } from "@/lib/firebase";
import { saveSettings, saveUserOffset } from "@/lib/room";
import { useSession } from "@/lib/session";
import { setSoundEnabled, shutterClick, soundEnabled } from "@/lib/sound";
import { setWakeLockWanted, wakeLockSupported, wakeLockWanted } from "@/lib/wakeLock";

export default function SettingsPage() {
  return (
    <MemberGate>
      <SettingsScreen />
    </MemberGate>
  );
}

function SettingsScreen() {
  const { settings, room, user, me, signOutNow } = useSession();
  const [error, setError] = useState<string | null>(null);
  // Client-only: this screen mounts after MemberGate, never during server rendering.
  const [local, setLocal] = useState(() => ({
    wake: wakeLockWanted(),
    sound: soundEnabled(),
    wakeSupported: wakeLockSupported(),
  }));

  const save = async (patch: Partial<Settings>) => {
    setError(null);
    try {
      await saveSettings(firebase().db, { ...DEFAULT_SETTINGS, ...settings, ...patch });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const myAgent = user ? room.agents?.[user.uid] : undefined;
  const offset = myAgent?.userOffsetMs ?? 0;
  const setOffset = async (ms: number) => {
    if (!user) return;
    const v = Math.max(
      USER_OFFSET_LIMITS.min,
      Math.min(USER_OFFSET_LIMITS.max, Math.round(ms / 100) * 100),
    );
    try {
      await saveUserOffset(firebase().db, user.uid, v);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <PageFrame title="Settings" chapter="Chapter Five: The Fine Print">
      {error ? (
        <p role="alert" className="mb-6 text-sm text-grade-break">
          {error}
        </p>
      ) : null}

      <Group title="Sync" note="Shared by both of you.">
        <Row label="Auto-correct drift" hint="Gently speeds up or slows down a laptop that drifts.">
          <Toggle
            checked={settings.autoCorrect}
            onChange={(v) => save({ autoCorrect: v })}
            label="Auto-correct drift"
          />
        </Row>
        <Row label={`Drift tolerance · ${settings.driftToleranceMs} ms`}>
          <input
            type="range"
            aria-label="Drift tolerance in milliseconds"
            min={SETTINGS_LIMITS.driftToleranceMs.min}
            max={SETTINGS_LIMITS.driftToleranceMs.max}
            step={50}
            value={settings.driftToleranceMs}
            onChange={(e) => save({ driftToleranceMs: Number(e.target.value) })}
            className="h-12 w-48 accent-[var(--tungsten)]"
          />
        </Row>
        <Row label={`Heartbeat · ${(settings.heartbeatMs / 1000).toFixed(1)} s`}>
          <input
            type="range"
            aria-label="Heartbeat interval in milliseconds"
            min={SETTINGS_LIMITS.heartbeatMs.min}
            max={SETTINGS_LIMITS.heartbeatMs.max}
            step={500}
            value={settings.heartbeatMs}
            onChange={(e) => save({ heartbeatMs: Number(e.target.value) })}
            className="h-12 w-48 accent-[var(--tungsten)]"
          />
        </Row>
      </Group>

      <Group
        title="Your laptop"
        note="Calibrate when your copy runs ahead or behind (for example a longer studio logo)."
      >
        <Row
          label="Personal offset"
          hint={myAgent ? undefined : "Start your projector agent to set this."}
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Offset minus 100 ms"
              disabled={!myAgent}
              onClick={() => setOffset(offset - 100)}
              className="grid size-12 place-items-center rounded-full border border-rule disabled:opacity-40"
            >
              <Minus size={18} />
            </button>
            <span className="timecode w-24 text-center">
              {offset > 0 ? "+" : ""}
              {(offset / 1000).toFixed(1)} s
            </span>
            <button
              type="button"
              aria-label="Offset plus 100 ms"
              disabled={!myAgent}
              onClick={() => setOffset(offset + 100)}
              className="grid size-12 place-items-center rounded-full border border-rule disabled:opacity-40"
            >
              <Plus size={18} />
            </button>
          </div>
        </Row>
      </Group>

      <Group title="This device">
        <Row
          label="Keep this screen awake"
          hint={local.wakeSupported ? "While the Booth is open." : "Not supported in this browser."}
        >
          <Toggle
            checked={local.wake}
            disabled={!local.wakeSupported}
            label="Keep this screen awake"
            onChange={(v) => {
              setWakeLockWanted(v);
              setLocal((l) => ({ ...l, wake: v }));
            }}
          />
        </Row>
        <Row label="Projector click" hint="A quiet shutter click on each command.">
          <Toggle
            checked={local.sound}
            label="Projector click sound"
            onChange={(v) => {
              setSoundEnabled(v);
              setLocal((l) => ({ ...l, sound: v }));
              if (v) shutterClick();
            }}
          />
        </Row>
      </Group>

      {isOwner(me) ? <GuestList /> : null}

      <Group title="Projector agent">
        <div className="flex flex-wrap gap-3">
          <a
            href="/download"
            className="label flex min-h-12 items-center gap-2 rounded-full bg-tungsten px-5 text-xs text-ink"
          >
            <Download size={16} aria-hidden /> Download for Windows
          </a>
          <Link
            href="/setup"
            className="label flex min-h-12 items-center rounded-full border border-rule px-5 text-xs"
          >
            Pre-production checklist
          </Link>
          <a
            href={releasesUrl}
            className="label flex min-h-12 items-center rounded-full border border-rule px-5 text-xs"
            rel="noreferrer"
            target="_blank"
          >
            All releases
          </a>
        </div>
      </Group>

      <button
        type="button"
        onClick={signOutNow}
        className="label mt-4 min-h-12 rounded-full border border-grade-break/50 px-6 text-xs text-grade-break"
      >
        Sign out
      </button>
    </PageFrame>
  );
}

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="mb-10">
      <h2 className="label text-sm text-tungsten">{title}</h2>
      {note ? <p className="mt-1 text-sm text-celluloid-dim">{note}</p> : null}
      <div className="mt-4 flex flex-col divide-y divide-[var(--rule)] border-y border-rule">
        {children}
      </div>
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div>
        <p>{label}</p>
        {hint ? <p className="text-xs text-celluloid-dim">{hint}</p> : null}
      </div>
      {children}
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="grid h-12 w-16 place-items-center disabled:opacity-40"
    >
      <span
        className={`relative block h-6 w-11 rounded-full transition-colors duration-200 ${checked ? "bg-tungsten" : "bg-celluloid-dim/30"}`}
      >
        <span
          className={`absolute left-0 top-0.5 block size-5 rounded-full shadow-[0_1px_3px_rgba(0,0,0,0.5)] transition-[translate,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${checked ? "translate-x-[22px] bg-ink" : "translate-x-0.5 bg-celluloid"}`}
        />
      </span>
    </button>
  );
}
