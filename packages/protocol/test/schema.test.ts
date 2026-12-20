import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import schema from "../schema.json" with { type: "json" };
import { ACK_STATUSES, COMMAND_TYPES, DEVICE_KINDS, emailFromKey, emailKey } from "../src";
import * as s from "./samples";

const ajv = new Ajv2020({ allErrors: true, strict: false });
ajv.addSchema(schema, "pact");
const v = (def: string) => ajv.getSchema(`pact#/$defs/${def}`)!;

describe("schema.json", () => {
  it("accepts every sample message", () => {
    expect(v("member")(s.member)).toBe(true);
    expect(v("agentInfo")(s.agent)).toBe(true);
    expect(v("playbackState")(s.state)).toBe(true);
    expect(v("settings")(s.settings)).toBe(true);
    for (const c of s.commands) expect(v("command")(c), c.type).toBe(true);
  });

  it("describes guest-list entries", () => {
    expect(v("guestEntry")({ name: "Guest", addedAt: 1 })).toBe(true);
    expect(v("guestEntry")({ name: "", addedAt: 1 })).toBe(false);
    expect(v("guestEntry")({ name: "Guest", addedAt: 1, role: "owner" })).toBe(false);
  });

  it("rejects a command missing its type-specific field", () => {
    const bad = { ...s.commands[0], positionMs: undefined };
    delete bad.positionMs;
    expect(v("command")(bad)).toBe(false);
  });

  it("rejects unknown fields and unknown command types", () => {
    expect(v("playbackState")({ ...s.state, extra: 1 })).toBe(false);
    expect(v("command")({ ...s.commands[2], type: "rewind" })).toBe(false);
  });

  it("enums match the TypeScript constants", () => {
    const defs = schema.$defs;
    expect(defs.commandType.enum).toEqual([...COMMAND_TYPES]);
    expect(defs.ack.properties.status.enum).toEqual([...ACK_STATUSES]);
    expect(defs.presenceEntry.properties.kind.enum).toEqual([...DEVICE_KINDS]);
  });

  it("validates a whole room", () => {
    const room = {
      members: { uidA: s.member },
      agents: { uidA: s.agent },
      state: { uidA: s.state },
      command: s.commands[0],
      settings: s.settings,
      clock: { uidA: 1 },
      presence: { uidA: { dev1: { kind: "controller", platform: "web", connectedAt: 1 } } },
      acks: { uidA: { commandId: "c1", status: "done", at: 1 } },
    };
    expect(ajv.validate("pact", room)).toBe(true);
  });
});

describe("emailKey", () => {
  it("lower-cases and swaps every dot, and round-trips", () => {
    expect(emailKey(" Guest.One@Example.com ")).toBe("guest,one@example,com");
    expect(emailFromKey(emailKey("a.b.c@x.co.in"))).toBe("a.b.c@x.co.in");
  });
});
