"use client";

import {
  COMMAND_LEAD_MS,
  PATHS,
  roundToWholeSecond,
  type Command,
  type CommandType,
  type Member,
  type PactRoom,
  type PresenceEntry,
  type Settings,
} from "@pact/protocol";
import type { User } from "firebase/auth";
import {
  get,
  onDisconnect,
  onValue,
  ref,
  remove,
  serverTimestamp,
  set,
  update,
  type Database,
} from "firebase/database";

/** Typed reads and writes for /pact. Every write here is checked by the security rules. */

export function listenRoom(
  db: Database,
  cb: (room: PactRoom) => void,
  onError?: (e: Error) => void,
) {
  return onValue(
    ref(db, PATHS.root),
    (snap) => cb((snap.val() as PactRoom | null) ?? {}),
    (err) => onError?.(err),
  );
}

/** Firebase's estimate of (server time - local time), kept fresh by the SDK. */
export function listenServerOffset(db: Database, cb: (offsetMs: number) => void) {
  return onValue(ref(db, ".info/serverTimeOffset"), (snap) => cb(Number(snap.val()) || 0));
}

export function listenConnected(db: Database, cb: (connected: boolean) => void) {
  return onValue(ref(db, ".info/connected"), (snap) => cb(snap.val() === true));
}

/** First sign-in writes members/{uid}; later sign-ins refresh name and photo. */
/** Registers this account in /pact/members. A guest registers under the name the owner gave. */
export async function ensureMember(db: Database, user: User, letterboxdUrl: string, name?: string) {
  const r = ref(db, `${PATHS.members}/${user.uid}`);
  const existing = (await get(r)).val() as Member | null;
  const member: Record<string, unknown> = {
    name: (name ?? user.displayName ?? "Member").slice(0, 80),
    email: user.email,
    joinedAt: existing?.joinedAt ?? serverTimestamp(),
  };
  if (letterboxdUrl) member.letterboxdUrl = letterboxdUrl;
  if (user.photoURL) member.photoURL = user.photoURL.slice(0, 2048);
  await set(r, member);
}

/**
 * Register this controller in presence/{uid}/{deviceId}, removed by the server
 * when the connection drops. Re-registers after every reconnect.
 */
export function registerControllerPresence(
  db: Database,
  uid: string,
  deviceId: string,
  platform: string,
) {
  const mine = ref(db, `${PATHS.presence}/${uid}/${deviceId}`);
  const entry = {
    kind: "controller",
    platform: platform.slice(0, 64),
    connectedAt: serverTimestamp(),
  };
  const stop = onValue(ref(db, ".info/connected"), async (snap) => {
    if (snap.val() !== true) return;
    try {
      await onDisconnect(mine).remove();
      await set(mine, entry);
    } catch {
      /* rules or network; the next reconnect retries */
    }
  });
  return () => {
    stop();
    void remove(mine).catch(() => undefined);
  };
}

export function newCommandId(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 20);
}

type CommandFields =
  | { type: "play" | "pause" | "seek"; positionMs: number }
  | { type: "nudge"; positionMs: number; deltaMs: number }
  | { type: "set_audio" | "set_subtitle"; trackId: number | "english"; target?: string }
  | { type: "set_rate"; rate: number };

/**
 * Write the room's latest command, scheduled `leadMs` in the future in server
 * time. Positions are rounded to whole seconds (VLC's HTTP seek granularity).
 */
export async function sendCommand(
  db: Database,
  opts: { uid: string; deviceId: string; serverNow: number; leadMs?: number },
  fields: CommandFields,
): Promise<Command> {
  const executeAt = Math.round(opts.serverNow + (opts.leadMs ?? COMMAND_LEAD_MS));
  const body: Record<string, unknown> = {
    ...fields,
    id: newCommandId(),
    executeAt,
    issuedBy: opts.uid,
    issuedFrom: opts.deviceId,
    issuedAt: serverTimestamp(),
  };
  if ("positionMs" in fields) body.positionMs = roundToWholeSecond(fields.positionMs);
  if ("target" in fields && !fields.target) delete body.target;
  await set(ref(db, PATHS.command), body);
  return { ...body, issuedAt: opts.serverNow } as unknown as Command;
}

export async function saveSettings(db: Database, settings: Settings) {
  await set(ref(db, PATHS.settings), settings);
}

export async function saveUserOffset(db: Database, uid: string, offsetMs: number) {
  await update(ref(db, `${PATHS.agents}/${uid}`), { userOffsetMs: offsetMs });
}

export const isPositional = (t: CommandType) =>
  t === "play" || t === "pause" || t === "seek" || t === "nudge";

export type { PresenceEntry };
