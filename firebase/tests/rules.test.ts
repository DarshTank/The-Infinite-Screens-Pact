import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestContext,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { buildRules } from "../scripts/build-rules.mjs";

const A = { uid: "uidA", email: "member-a@example.com" };
const B = { uid: "uidB", email: "member-b@example.com" };
const OUTSIDER = { uid: "uidX", email: "outsider@example.com" };
/** A guest the owner (A) lets in; /allow keys write dots as commas. */
const GUEST = { uid: "uidG", email: "Guest.One@example.com" };
const GUEST_KEY = "guest,one@example,com";
const guestEntry = { name: "Guest One", addedAt: 1 };
const TS = { ".sv": "timestamp" };

let env: RulesTestEnvironment;

const as = (u: { uid: string; email: string }, verified = true): RulesTestContext =>
  env.authenticatedContext(u.uid, { email: u.email, email_verified: verified });
const db = (ctx: RulesTestContext) => ctx.database();

function command(issuedBy: string, overrides: Record<string, unknown> = {}) {
  return {
    id: "cmd-1",
    type: "play",
    positionMs: 60_000,
    executeAt: Date.now() + 700,
    issuedBy,
    issuedFrom: "device-1",
    issuedAt: TS,
    ...overrides,
  };
}

const state = { positionMs: 1000, playing: true, rate: 1, reportedAt: 1 };

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-pact",
    database: {
      host: "127.0.0.1",
      port: 9000,
      rules: buildRules([A.email, B.email]),
    },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearDatabase();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await ctx
      .database()
      .ref("pact")
      .set({
        members: {
          uidA: { name: "A", email: A.email, joinedAt: 1 },
          uidB: { name: "B", email: B.email, joinedAt: 1 },
        },
        state: { uidA: state, uidB: state },
        settings: { autoCorrect: true, driftToleranceMs: 300, heartbeatMs: 2000 },
      });
  });
});

describe("outsiders", () => {
  it("an unauthenticated client is denied everywhere", async () => {
    const d = db(env.unauthenticatedContext());
    await assertFails(d.ref("pact").get());
    await assertFails(d.ref("/").get());
    await assertFails(d.ref("pact/command").set(command("nobody")));
  });

  it("a signed-in Google account that is not on the list is denied everywhere", async () => {
    const d = db(as(OUTSIDER));
    await assertFails(d.ref("pact").get());
    await assertFails(d.ref("pact/state/uidA").get());
    await assertFails(
      d.ref("pact/members/uidX").set({ name: "X", email: OUTSIDER.email, joinedAt: 1 }),
    );
    await assertFails(d.ref("pact/state/uidX").set(state));
    await assertFails(d.ref("pact/command").set(command(OUTSIDER.uid)));
    await assertFails(d.ref("pact/settings/autoCorrect").set(false));
    await assertFails(d.ref("other").set(1));
  });

  it("an allowed address with an unverified email is denied", async () => {
    await assertFails(db(as(A, false)).ref("pact").get());
  });
});

describe("members", () => {
  it("can read the whole pact", async () => {
    await assertSucceeds(db(as(A)).ref("pact").get());
    await assertSucceeds(db(as(B)).ref("pact").get());
  });

  it("cannot read outside /pact", async () => {
    await assertFails(db(as(A)).ref("/").get());
  });

  it("can write their own state but not the other member's", async () => {
    await assertSucceeds(db(as(A)).ref("pact/state/uidA").set(state));
    await assertFails(db(as(A)).ref("pact/state/uidB").set(state));
    await assertFails(db(as(B)).ref("pact/agents/uidA/userOffsetMs").set(100));
    await assertFails(
      db(as(B)).ref("pact/acks/uidA").set({ commandId: "c", status: "done", at: 1 }),
    );
    await assertFails(
      db(as(B))
        .ref("pact/presence/uidA/dev")
        .set({ kind: "controller", platform: "web", connectedAt: 1 }),
    );
  });

  it("must register with their own token email", async () => {
    await assertSucceeds(
      db(as(A)).ref("pact/members/uidA").set({
        name: "Darsh",
        email: A.email,
        letterboxdUrl: "https://letterboxd.com/Darsh05/",
        joinedAt: TS,
      }),
    );
    await assertFails(
      db(as(A)).ref("pact/members/uidA").set({ name: "D", email: B.email, joinedAt: 1 }),
    );
    await assertFails(
      db(as(A))
        .ref("pact/members/uidA")
        .set({ name: "D", email: A.email, joinedAt: 1, letterboxdUrl: "https://evil.example/" }),
    );
  });

  it("state is type-checked and unknown children are rejected", async () => {
    const d = db(as(A));
    await assertFails(d.ref("pact/state/uidA").set({ ...state, positionMs: "1000" }));
    await assertFails(d.ref("pact/state/uidA").set({ ...state, rate: 10 }));
    await assertFails(d.ref("pact/state/uidA").set({ ...state, history: [1, 2] }));
    await assertFails(d.ref("pact/watchlog").set({ a: 1 }));
  });

  it("agent info and tracks validate", async () => {
    const d = db(as(A));
    const agent = {
      version: "0.1.0",
      vlcRunning: true,
      userOffsetMs: -400,
      file: { name: "test.mkv", sizeBytes: 10, fingerprint: "abc", durationMs: 600_000 },
      tracks: {
        audio: [{ id: 1, lang: "eng", label: "English" }],
        subtitles: [{ id: 3, lang: "eng", label: "English" }],
        selectedAudio: 1,
        selectedSubtitle: 3,
      },
    };
    await assertSucceeds(d.ref("pact/agents/uidA").set(agent));
    await assertSucceeds(d.ref("pact/agents/uidA/file").remove());
    await assertFails(d.ref("pact/agents/uidA/userOffsetMs").set(60_001));
    await assertFails(d.ref("pact/agents/uidA/tracks/audio/0/id").set("one"));
  });

  it("presence and clock are owner-writable", async () => {
    const d = db(as(A));
    await assertSucceeds(
      d
        .ref("pact/presence/uidA/dev1")
        .set({ kind: "agent", platform: "win32", connectedAt: TS, lastSeen: TS }),
    );
    await assertFails(
      d.ref("pact/presence/uidA/dev1").set({ kind: "phone", platform: "x", connectedAt: 1 }),
    );
    await assertSucceeds(d.ref("pact/clock/uidA").set(TS));
    await assertFails(d.ref("pact/clock/uidA").set("noon"));
    await assertFails(d.ref("pact/clock/uidB").set(TS));
  });
});

describe("command", () => {
  it("either member can issue a valid command", async () => {
    await assertSucceeds(db(as(A)).ref("pact/command").set(command(A.uid)));
    await assertSucceeds(
      db(as(B))
        .ref("pact/command")
        .set(command(B.uid, { type: "pause" })),
    );
  });

  it("issuedBy must be the caller", async () => {
    await assertFails(db(as(A)).ref("pact/command").set(command(B.uid)));
  });

  it("rejects an executeAt in the past", async () => {
    await assertFails(
      db(as(A))
        .ref("pact/command")
        .set(command(A.uid, { executeAt: Date.now() - 5_000 })),
    );
  });

  it("rejects an executeAt more than 10 s ahead", async () => {
    await assertFails(
      db(as(A))
        .ref("pact/command")
        .set(command(A.uid, { executeAt: Date.now() + 15_000 })),
    );
  });

  it("issuedAt must be the server timestamp", async () => {
    await assertFails(
      db(as(A))
        .ref("pact/command")
        .set(command(A.uid, { issuedAt: Date.now() - 60_000 })),
    );
  });

  it("rejects unknown types and missing type-specific fields", async () => {
    const d = db(as(A));
    await assertFails(d.ref("pact/command").set(command(A.uid, { type: "rewind" })));
    await assertFails(
      d.ref("pact/command").set(command(A.uid, { type: "seek", positionMs: null })),
    );
    await assertFails(d.ref("pact/command").set(command(A.uid, { type: "nudge" })));
    await assertSucceeds(
      d.ref("pact/command").set(command(A.uid, { type: "nudge", deltaMs: -10_000 })),
    );
    await assertFails(
      d.ref("pact/command").set(command(A.uid, { type: "set_audio", positionMs: null })),
    );
    await assertSucceeds(
      d
        .ref("pact/command")
        .set(command(A.uid, { type: "set_audio", positionMs: null, trackId: "english" })),
    );
    await assertSucceeds(
      d
        .ref("pact/command")
        .set(
          command(A.uid, { type: "set_subtitle", positionMs: null, trackId: -1, target: B.uid }),
        ),
    );
    await assertFails(
      d
        .ref("pact/command")
        .set(
          command(A.uid, { type: "set_subtitle", positionMs: null, trackId: -1, target: "uidX" }),
        ),
    );
    await assertFails(
      d.ref("pact/command").set(command(A.uid, { type: "set_rate", positionMs: null, rate: 9 })),
    );
    await assertFails(d.ref("pact/command").set(command(A.uid, { extra: true })));
  });
});

describe("settings", () => {
  it("are writable by either member within range", async () => {
    await assertSucceeds(db(as(B)).ref("pact/settings/driftToleranceMs").set(500));
    await assertFails(db(as(B)).ref("pact/settings/driftToleranceMs").set(50));
    await assertFails(db(as(A)).ref("pact/settings/heartbeatMs").set(10_000));
    await assertFails(db(as(A)).ref("pact/settings/autoCorrect").set("yes"));
    await assertFails(db(as(A)).ref("pact/settings/theme").set("light"));
  });
});

describe("guest list", () => {
  const allow = (ctx: RulesTestContext, key = GUEST_KEY) => db(ctx).ref(`allow/${key}`);

  it("only the owner can read the list or add and remove guests", async () => {
    await assertSucceeds(db(as(A)).ref("allow").get());
    await assertFails(db(as(B)).ref("allow").get());
    await assertFails(db(as(OUTSIDER)).ref("allow").get());

    await assertFails(allow(as(B)).set({ ...guestEntry, addedAt: TS }));
    await assertFails(allow(as(OUTSIDER)).set({ ...guestEntry, addedAt: TS }));
    await assertSucceeds(allow(as(A)).set({ ...guestEntry, addedAt: TS }));
    await assertFails(allow(as(B)).remove());
    await assertSucceeds(allow(as(A)).remove());
  });

  it("checks the shape of each entry", async () => {
    await assertFails(allow(as(A)).set({ name: "", addedAt: 1 }));
    await assertFails(allow(as(A)).set({ name: "x".repeat(41), addedAt: 1 }));
    await assertFails(allow(as(A)).set({ name: "G" }));
    await assertFails(allow(as(A)).set({ ...guestEntry, role: "owner" }));
    await assertFails(allow(as(A), "no-at-sign").set(guestEntry));
    await assertFails(allow(as(A), "Upper@example,com").set(guestEntry));
  });

  it("a listed guest is a member until removed", async () => {
    await assertFails(db(as(GUEST)).ref("pact").get());
    await assertSucceeds(allow(as(A)).set(guestEntry));

    await assertSucceeds(db(as(GUEST)).ref("pact").get());
    await assertSucceeds(
      db(as(GUEST))
        .ref("pact/members/uidG")
        .set({ name: "Guest One", email: GUEST.email, joinedAt: TS }),
    );
    await assertSucceeds(db(as(GUEST)).ref("pact/state/uidG").set(state));
    await assertFails(db(as(GUEST)).ref("pact/state/uidA").set(state));
    await assertFails(db(as(GUEST, false)).ref("pact").get());

    await assertSucceeds(allow(as(A)).remove());
    await assertFails(db(as(GUEST)).ref("pact").get());
    await assertFails(db(as(GUEST)).ref("pact/state/uidG").set(state));
  });

  it("a guest can read their own entry but nobody else's, and cannot change it", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx
        .database()
        .ref("allow")
        .set({ [GUEST_KEY]: guestEntry, "x@example,com": guestEntry });
    });
    await assertSucceeds(allow(as(GUEST)).get());
    await assertFails(allow(as(GUEST), "x@example,com").get());
    await assertFails(db(as(GUEST)).ref("allow").get());
    await assertFails(allow(as(GUEST)).set({ name: "Renamed", addedAt: 2 }));
    await assertFails(allow(as(GUEST), "x@example,com").remove());
  });

  it("the owner can clear a removed guest's leftovers, nothing more", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx
        .database()
        .ref("pact/members/uidG")
        .set({ name: "G", email: GUEST.email, joinedAt: 1 });
      await ctx.database().ref("pact/state/uidG").set(state);
    });
    await assertSucceeds(
      db(as(A))
        .ref("pact")
        .update({ "members/uidG": null, "state/uidG": null, "presence/uidG": null }),
    );
    await assertFails(db(as(A)).ref("pact/state/uidB").set(state));
    await assertFails(db(as(B)).ref("pact/members/uidA").remove());
  });
});
