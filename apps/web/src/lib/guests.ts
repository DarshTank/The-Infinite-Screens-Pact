"use client";

import {
  ALLOW_ROOT,
  emailFromKey,
  emailKey,
  PATHS,
  type GuestEntry,
  type Member,
} from "@pact/protocol";
import { get, onValue, ref, serverTimestamp, set, update, type Database } from "firebase/database";
import { guestPerson, type Person } from "@/config/pact";

/**
 * The owner's guest list at /allow. The rules let only the owner read or
 * change it; a guest can read just their own entry.
 */

export interface Guest extends GuestEntry {
  key: string;
  email: string;
}

const EMAIL = /^[^\s@'"\\/#$[\]]+@[^\s@'"\\/#$[\]]+\.[^\s@'"\\/#$[\]]+$/;

/** Why an address cannot be added, or null if it can. */
export function guestProblem(email: string, name: string, taken: string[]): string | null {
  const e = email.trim().toLowerCase();
  if (!EMAIL.test(e)) return "That does not look like an email address.";
  if (e.length > 254) return "That address is too long.";
  if (taken.includes(e)) return "That account is already in the pact.";
  const n = name.trim();
  if (!n) return "Give the guest a name.";
  if (n.length > 40) return "Keep the name to 40 characters.";
  return null;
}

/** At sign-in: is this address on the guest list? Anyone else reads nothing. */
export async function lookupGuest(db: Database, email: string | null): Promise<Person | null> {
  if (!email) return null;
  try {
    const snap = await get(ref(db, `${ALLOW_ROOT}/${emailKey(email)}`));
    const entry = snap.val() as GuestEntry | null;
    return entry?.name ? guestPerson(entry.name) : null;
  } catch {
    return null; // permission denied: not a guest
  }
}

/** Owner only: the whole list, oldest first. */
export function listenGuests(
  db: Database,
  cb: (guests: Guest[]) => void,
  onError?: (e: Error) => void,
) {
  return onValue(
    ref(db, ALLOW_ROOT),
    (snap) => {
      const raw = (snap.val() as Record<string, GuestEntry> | null) ?? {};
      cb(
        Object.entries(raw)
          .map(([key, g]) => ({ ...g, key, email: emailFromKey(key) }))
          .sort((a, b) => (a.addedAt ?? 0) - (b.addedAt ?? 0)),
      );
    },
    (err) => onError?.(err),
  );
}

export async function addGuest(db: Database, email: string, name: string) {
  await set(ref(db, `${ALLOW_ROOT}/${emailKey(email)}`), {
    name: name.trim(),
    addedAt: serverTimestamp(),
  });
}

/**
 * Takes the guest off the list (they lose access at once) and clears what they
 * left in the room, so they no longer show in the booth.
 */
export async function removeGuest(
  db: Database,
  guest: Guest,
  members: Record<string, Member> | undefined,
) {
  const changes: Record<string, null> = { [`${ALLOW_ROOT}/${guest.key}`]: null };
  for (const [uid, m] of Object.entries(members ?? {})) {
    if (m.email?.toLowerCase() !== guest.email) continue;
    for (const p of ["members", "presence", "agents", "state", "acks", "clock"] as const) {
      changes[`${PATHS[p]}/${uid}`] = null;
    }
  }
  await update(ref(db), changes);
}
