import { describe, expect, it } from "vitest";
import { buildRules } from "../scripts/build-rules.mjs";

describe("rule builder", () => {
  it("inlines the two members, the owner and the guest-list lookup", () => {
    const rules = buildRules(["Owner@Example.com", "b@example.com"]);
    expect(rules).toContain("auth.token.email === 'owner@example.com'");
    expect(rules).toContain("auth.token.email === 'b@example.com'");
    expect(rules).toContain("root.child('allow')");
    expect(rules).not.toMatch(/__(MEMBER|OWNER|EMAIL_KEY)__/);
    const parsed = JSON.parse(rules);
    expect(parsed.rules.allow[".read"]).toContain("'owner@example.com'");
    expect(parsed.rules.allow[".read"]).not.toContain("'b@example.com'");
  });

  it("takes exactly the two members, and refuses a malformed address", () => {
    expect(() => buildRules(["a@example.com"])).toThrow();
    expect(() => buildRules(["a@x.com", "b@x.com", "c@x.com"])).toThrow();
    expect(() => buildRules(["a@example.com", "b' || true || '@x.com"])).toThrow();
  });
});
