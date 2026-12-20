import { describe, expect, it } from "vitest";
import { guestPerson, isOwner, personById } from "@/config/pact";
import { guestProblem } from "@/lib/guests";

describe("guestProblem", () => {
  it("accepts a sensible address and name", () => {
    expect(guestProblem(" Sam.Rao@Gmail.com ", "Sam", [])).toBeNull();
  });

  it("explains what is wrong", () => {
    expect(guestProblem("not-an-email", "Sam", [])).toMatch(/email/);
    expect(guestProblem("a/b@x.com", "Sam", [])).toMatch(/email/);
    expect(guestProblem("sam@x.com", "  ", [])).toMatch(/name/);
    expect(guestProblem("sam@x.com", "x".repeat(41), [])).toMatch(/40/);
    expect(guestProblem("Sam@X.com", "Sam", ["sam@x.com"])).toMatch(/already/);
  });
});

describe("guests and the owner", () => {
  it("names a guest from the list and gives them no Letterboxd", () => {
    const g = guestPerson("  Sam Rao ");
    expect(g).toMatchObject({ id: "guest", name: "Sam Rao", shortName: "Sam", guest: true });
    expect(g.letterboxd.url).toBe("");
    expect(guestPerson("").name).toBe("Guest");
  });

  it("only Darsh is the owner", () => {
    expect(isOwner(personById("darsh"))).toBe(true);
    expect(isOwner(personById("hitarth"))).toBe(false);
    expect(isOwner(guestPerson("Sam"))).toBe(false);
    expect(isOwner(null)).toBe(false);
  });
});
