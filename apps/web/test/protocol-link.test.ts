import { describe, expect, it } from "vitest";
import { COMMAND_LEAD_MS, formatTimecode } from "@pact/protocol";

describe("web ↔ protocol workspace link", () => {
  it("resolves @pact/protocol", () => {
    expect(COMMAND_LEAD_MS).toBe(700);
    expect(formatTimecode(61_000)).toBe("00:01:01");
  });
});
