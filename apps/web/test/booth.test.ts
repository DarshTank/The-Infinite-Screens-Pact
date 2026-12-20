import type { AgentInfo, Command, PactRoom } from "@pact/protocol";
import { describe, expect, it } from "vitest";
import { personById, type Person } from "@/config/pact";
import {
  agentOnline,
  chooseSeats,
  gapMs,
  gate,
  isHeartbeatStale,
  movieLengthMs,
  roomPlaying,
  roomPosition,
  samePrint,
} from "@/lib/booth";
import { ackTiming, commandAction, describeCommand, failureMessage } from "@/lib/describe";

const NOW = 1_000_000_000;
const darsh = personById("darsh")!;
const hitarth = personById("hitarth")!;
const tester = personById("darsh-test")!;

const film = (over: Partial<NonNullable<AgentInfo["file"]>> = {}) => ({
  name: "movie.mkv",
  sizeBytes: 1,
  durationMs: 7_200_000,
  fingerprint: "abc",
  ...over,
});

function agent(over: Partial<AgentInfo> = {}): AgentInfo {
  return { version: "0.1.0", vlcRunning: true, file: film(), userOffsetMs: 0, ...over };
}

/** A room where each uid in `online` has a fresh agent with VLC and a movie open. */
function room(online: string[], extra: Partial<PactRoom> = {}): PactRoom {
  return {
    presence: Object.fromEntries(
      online.map((uid) => [
        uid,
        {
          d1: {
            kind: "agent",
            platform: "win32",
            connectedAt: NOW - 60_000,
            lastSeen: NOW - 1_000,
          },
        },
      ]),
    ) as PactRoom["presence"],
    agents: Object.fromEntries(online.map((uid) => [uid, agent()])),
    ...extra,
  };
}

const people: Record<string, Person> = { u1: darsh, u2: hitarth, u3: tester };

describe("agentOnline", () => {
  it("needs an agent device seen within the presence window", () => {
    const r = room(["u1"]);
    expect(agentOnline(r, "u1", NOW)).toBe(true);
    expect(agentOnline(r, "u1", NOW + 60_000)).toBe(false);
    expect(agentOnline(r, "u2", NOW)).toBe(false);
  });

  it("ignores controller devices", () => {
    const r: PactRoom = {
      presence: { u1: { d1: { kind: "controller", platform: "web", connectedAt: NOW } } },
    };
    expect(agentOnline(r, "u1", NOW)).toBe(false);
  });
});

describe("chooseSeats", () => {
  it("seats Darsh and Hitarth in order when both are present", () => {
    const seats = chooseSeats(room(["u2", "u1", "u3"]), people, NOW);
    expect(seats.map((s) => s.person.id)).toEqual(["darsh", "hitarth"]);
  });

  it("lets the test account fill an absent seat", () => {
    const seats = chooseSeats(room(["u1", "u3"]), people, NOW);
    expect(seats.map((s) => s.person.id)).toEqual(["darsh", "darsh-test"]);
  });

  it("seats the guest account only when a seat is free", () => {
    const guest = personById("guest")!;
    const withGuest = { ...people, u4: guest };
    expect(chooseSeats(room(["u1", "u2", "u4"]), withGuest, NOW).map((s) => s.person.id)).toEqual([
      "darsh",
      "hitarth",
    ]);
    expect(chooseSeats(room(["u1", "u4"]), withGuest, NOW).map((s) => s.person.id)).toEqual([
      "darsh",
      "guest",
    ]);
  });

  it("never seats more than two", () => {
    expect(chooseSeats(room([]), people, NOW)).toHaveLength(2);
  });
});

describe("gate", () => {
  it("opens with two seats ready", () => {
    expect(gate(chooseSeats(room(["u1", "u2"]), people, NOW), "Hitarth").open).toBe(true);
  });

  it("explains every reason it is locked", () => {
    const r = room(["u1", "u2"]);
    r.agents!.u2 = agent({ file: null });
    const g = gate(chooseSeats(r, { u1: darsh, u2: hitarth }, NOW), "Hitarth");
    expect(g.open).toBe(false);
    expect(g.reasons.map((x) => x.why)).toEqual(["No movie open on Hitarth's laptop"]);
  });

  it("waits for the second person", () => {
    const g = gate(chooseSeats(room(["u1"]), { u1: darsh }, NOW), "Hitarth");
    expect(g.reasons.map((x) => x.why)).toEqual(["Awaiting Hitarth"]);
  });

  it("reports VLC closed and agents offline", () => {
    const r = room(["u1"]);
    r.agents!.u1 = agent({ vlcRunning: false });
    const g = gate(chooseSeats(r, { u1: darsh, u2: hitarth }, NOW), "Hitarth");
    expect(g.reasons.map((x) => x.why)).toEqual([
      "VLC is closed on Darsh's laptop",
      "Hitarth's projector agent is offline",
    ]);
  });
});

describe("positions", () => {
  const r = room(["u1", "u2"], {
    state: {
      u1: { positionMs: 60_000, playing: true, rate: 1, reportedAt: NOW - 1_000 },
      u2: { positionMs: 60_500, playing: false, rate: 1, reportedAt: NOW - 8_000 },
    },
  });
  const seats = chooseSeats(r, { u1: darsh, u2: hitarth }, NOW);

  it("estimates live positions and the signed gap", () => {
    expect(seats[0]!.positionMs).toBe(61_000);
    expect(seats[1]!.positionMs).toBe(60_500);
    expect(gapMs(seats)).toBe(500);
    expect(roomPosition(seats)).toBe(60_750);
    expect(roomPlaying(seats)).toBe(true);
  });

  it("flags a stale heartbeat", () => {
    expect(isHeartbeatStale(seats[0]!)).toBe(false);
    expect(isHeartbeatStale(seats[1]!)).toBe(true);
  });

  it("has no gap without two heartbeats", () => {
    const one = chooseSeats(room(["u1"]), { u1: darsh }, NOW);
    expect(gapMs(one)).toBeNull();
    expect(roomPosition(one)).toBeNull();
  });
});

describe("prints", () => {
  it("compares fingerprints and takes the shorter length", () => {
    const r = room(["u1", "u2"]);
    r.agents!.u2 = agent({ file: film({ durationMs: 7_100_000 }) });
    const seats = chooseSeats(r, { u1: darsh, u2: hitarth }, NOW);
    expect(samePrint(seats)).toBe("same");
    expect(movieLengthMs(seats)).toBe(7_100_000);
    r.agents!.u2 = agent({ file: film({ fingerprint: "xyz" }) });
    expect(samePrint(chooseSeats(r, { u1: darsh, u2: hitarth }, NOW))).toBe("different");
    r.agents!.u2 = agent({ file: film({ fingerprint: undefined }) });
    expect(samePrint(chooseSeats(r, { u1: darsh, u2: hitarth }, NOW))).toBe("unknown");
  });
});

describe("describe", () => {
  const base = { id: "c1", executeAt: NOW, issuedBy: "u1", issuedFrom: "d", issuedAt: NOW - 700 };
  const seek = { ...base, type: "seek", positionMs: 3_723_000 } as Command;
  const nudge = { ...base, type: "nudge", positionMs: 50_000, deltaMs: -10_000 } as Command;
  const subs = { ...base, type: "set_subtitle", trackId: -1 } as Command;

  it("writes toasts and history lines", () => {
    expect(describeCommand(seek, "Darsh")).toBe("Darsh jumped to 01:02:03");
    expect(describeCommand(nudge, "Hitarth")).toBe("Hitarth went back 10 s to 00:00:50");
    expect(describeCommand(subs, "Darsh")).toBe("Darsh turned subtitles off");
  });

  it("writes clinical failure messages", () => {
    expect(failureMessage(nudge, "Hitarth", "VLC did not respond")).toBe(
      "Hitarth's laptop could not seek: VLC did not respond",
    );
    expect(commandAction(subs)).toBe("change subtitles");
    expect(failureMessage(seek, "Darsh", undefined)).toBe(
      "Darsh's laptop could not seek: no reason given",
    );
  });

  it("times acks of scheduled commands only", () => {
    expect(ackTiming(seek, NOW + 12.4)).toBe("+12 ms");
    expect(ackTiming(seek, NOW - 3)).toBe("−3 ms");
    expect(ackTiming(subs, NOW + 12)).toBeNull();
    expect(ackTiming(seek, NOW + 60_000)).toBeNull();
  });
});
