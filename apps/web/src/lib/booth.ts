import {
  AGENT_PRESENCE_STALE_MS,
  estimatePosition,
  HEARTBEAT_STALE_MS,
  type Ack,
  type AgentInfo,
  type PactRoom,
  type PlaybackState,
} from "@pact/protocol";
import { PEOPLE, type Person, type PersonId } from "@/config/pact";

/** A person's place in the booth, joined from members, presence, agents and state. */
export interface Seat {
  uid: string;
  person: Person;
  photoURL?: string;
  agentOnline: boolean;
  controllers: number;
  agent: AgentInfo | null;
  state: PlaybackState | null;
  /** Estimated live position (ms), or null if no heartbeat. */
  positionMs: number | null;
  heartbeatAgeMs: number | null;
  ack: Ack | null;
}

const ORDER: PersonId[] = ["darsh", "hitarth", "darsh-test", "guest"];

export function agentOnline(room: PactRoom, uid: string, serverNow: number): boolean {
  const devices = room.presence?.[uid];
  if (!devices) return false;
  return Object.values(devices).some(
    (d) =>
      d.kind === "agent" && serverNow - (d.lastSeen ?? d.connectedAt) <= AGENT_PRESENCE_STALE_MS,
  );
}

export function controllerCount(room: PactRoom, uid: string): number {
  return Object.values(room.presence?.[uid] ?? {}).filter((d) => d.kind === "controller").length;
}

export function buildSeat(room: PactRoom, uid: string, person: Person, serverNow: number): Seat {
  const state = room.state?.[uid] ?? null;
  return {
    uid,
    person,
    photoURL: room.members?.[uid]?.photoURL,
    agentOnline: agentOnline(room, uid, serverNow),
    controllers: controllerCount(room, uid),
    agent: room.agents?.[uid] ?? null,
    state,
    positionMs: state ? estimatePosition(state, serverNow) : null,
    heartbeatAgeMs: state ? Math.max(0, serverNow - state.reportedAt) : null,
    ack: room.acks?.[uid] ?? null,
  };
}

/**
 * The two seats on stage. Normally Darsh and Hitarth. The test account fills a
 * seat only when one of them is absent, so Darsh can rehearse alone with two
 * Google accounts. Members with an online agent win a seat first.
 */
export function chooseSeats(
  room: PactRoom,
  peopleByUid: Record<string, Person>,
  serverNow: number,
): Seat[] {
  const seats = Object.entries(peopleByUid).map(([uid, p]) => buildSeat(room, uid, p, serverNow));
  const present = (s: Seat) => (s.agentOnline ? 2 : 0) + (s.controllers > 0 ? 1 : 0);
  const chosen = [...seats]
    .sort(
      (a, b) => present(b) - present(a) || ORDER.indexOf(a.person.id) - ORDER.indexOf(b.person.id),
    )
    .slice(0, 2);
  return chosen.sort((a, b) => ORDER.indexOf(a.person.id) - ORDER.indexOf(b.person.id));
}

export type LockReason = { who: string; why: string };

/** Playback unlocks only when two people each have an agent online, VLC running and a movie open. */
export function gate(
  seats: Seat[],
  awaitingName: string,
): { open: boolean; reasons: LockReason[] } {
  const reasons: LockReason[] = [];
  if (seats.length < 2) {
    reasons.push({ who: awaitingName, why: `Awaiting ${awaitingName}` });
  }
  for (const s of seats) {
    const who = s.person.shortName;
    if (!s.agentOnline) reasons.push({ who, why: `${who}'s projector agent is offline` });
    else if (!s.agent?.vlcRunning) reasons.push({ who, why: `VLC is closed on ${who}'s laptop` });
    else if (!s.agent.file) reasons.push({ who, why: `No movie open on ${who}'s laptop` });
  }
  return { open: reasons.length === 0, reasons };
}

export function isHeartbeatStale(seat: Seat): boolean {
  return seat.heartbeatAgeMs !== null && seat.heartbeatAgeMs > HEARTBEAT_STALE_MS;
}

/** Gap between the two estimated positions (ms), signed A − B. */
export function gapMs(seats: Seat[]): number | null {
  const [a, b] = seats;
  if (!a || !b || a.positionMs === null || b.positionMs === null) return null;
  return a.positionMs - b.positionMs;
}

/** The room position a controller displays and nudges from: the mean of the two laptops. */
export function roomPosition(seats: Seat[]): number | null {
  const known = seats.map((s) => s.positionMs).filter((p): p is number => p !== null);
  if (!known.length) return null;
  return known.reduce((a, b) => a + b, 0) / known.length;
}

export function roomPlaying(seats: Seat[]): boolean {
  return seats.some((s) => s.state?.playing);
}

export function movieLengthMs(seats: Seat[]): number | null {
  const lengths = seats.map((s) => s.agent?.file?.durationMs ?? 0).filter((d) => d > 0);
  return lengths.length ? Math.min(...lengths) : null;
}

export function samePrint(seats: Seat[]): "same" | "different" | "unknown" {
  const [a, b] = seats.map((s) => s.agent?.file?.fingerprint);
  if (!a || !b) return "unknown";
  return a === b ? "same" : "different";
}

export { PEOPLE };
