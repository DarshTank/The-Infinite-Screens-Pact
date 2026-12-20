import { describe, expect, it } from "vitest";
import { buildRules } from "../scripts/build-rules.mjs";

describe("rule builder", () => {
  it("inlines two members plus an optional test account", () => {
    const rules = buildRules(["a@example.com", "b@example.com", "Test@Example.com"]);
    expect(rules).toContain("auth.token.email === 'test@example.com'");
    expect(rules).not.toContain("__MEMBER__");
    expect(() => JSON.parse(rules)).not.toThrow();
  });

  it("refuses anything but two to four accounts, or a malformed address", () => {
    expect(() => buildRules(["a@example.com"])).toThrow();
    expect(() => buildRules(["a@x.com", "b@x.com", "c@x.com", "d@x.com"])).not.toThrow();
    expect(() => buildRules(["a@x.com", "b@x.com", "c@x.com", "d@x.com", "e@x.com"])).toThrow();
    expect(() => buildRules(["a@example.com", "b' || true || '@x.com"])).toThrow();
  });
});
