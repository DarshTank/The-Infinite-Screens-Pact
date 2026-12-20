/**
 * The pact: who it is between. The UI reads every personal detail from here.
 * Never fetch or scrape Letterboxd; these values are typed in by hand.
 *
 * The two members are matched by the SHA-256 of the lower-cased Google email,
 * so their addresses are not in the repo or the public bundle. Guests are not
 * listed here at all: the owner adds them in Settings (the /allow list), and
 * the security rules enforce both (firebase/.allowed-emails, /allow).
 */

export type PersonId = "darsh" | "hitarth" | "guest";

export interface Film {
  title: string;
  year: number;
}

export interface Person {
  id: PersonId;
  name: string;
  /** Short name for tight spaces ("Awaiting Hitarth"). */
  shortName: string;
  letterboxd: { handle: string; url: string };
  favourites: Film[];
  emailSha256: string;
  /** A guest from the owner's list: takes a seat only when a member's is empty. */
  guest?: boolean;
}

export const APP_NAME = "The Infinite Screens Pact";
export const APP_SUBTITLE = "A Lifetime of Cinema";
export const APP_FULL_NAME = `${APP_NAME}: ${APP_SUBTITLE}`;

const DARSH_FAVOURITES: Film[] = [
  { title: "Into the Wild", year: 2007 },
  { title: "About Time", year: 2013 },
  { title: "The Prestige", year: 2006 },
  { title: "Ford v Ferrari", year: 2019 },
];

export const PEOPLE: Record<"darsh" | "hitarth", Person> = {
  darsh: {
    id: "darsh",
    name: "Darsh",
    shortName: "Darsh",
    letterboxd: { handle: "Darsh05", url: "https://letterboxd.com/Darsh05/" },
    favourites: DARSH_FAVOURITES,
    emailSha256: "d43c8a41adc830e6595518fc006d2d39010bd1fb38ccb9af771e7eff3ff0dcd4",
  },
  hitarth: {
    id: "hitarth",
    name: "Hitarth",
    shortName: "Hitarth",
    letterboxd: { handle: "Hitarth72", url: "https://letterboxd.com/Hitarth72/" },
    favourites: [
      { title: "Cinema Paradiso", year: 1988 },
      { title: "The Prestige", year: 2006 },
      { title: "Anand", year: 1971 },
      { title: "About Time", year: 2013 },
    ],
    emailSha256: "698564b375b37891761f88fd8a31e6fda533b5626b809bff42623037d33c0ccf",
  },
};

/** The two seats of the pact, in display order. */
export const PACT_PAIR = ["darsh", "hitarth"] as const;

/** Films both of them hold among their four favourites. */
export const SHARED_FAVOURITES: Film[] = PEOPLE.darsh.favourites.filter((f) =>
  PEOPLE.hitarth.favourites.some((g) => g.title === f.title && g.year === f.year),
);

export const LIST_NAME = "The Infinite Screens Pact: A Lifetime of Cinema";

export async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The pact's owner, who alone manages the guest list. */
export const OWNER_ID: PersonId = "darsh";

export function isOwner(p: Person | null | undefined): boolean {
  return p?.id === OWNER_ID;
}

/** A guest, named by the owner when they were added. */
export function guestPerson(name: string): Person {
  const clean = name.trim().slice(0, 40) || "Guest";
  return {
    id: "guest",
    name: clean,
    shortName: clean.split(/\s+/)[0] ?? clean,
    letterboxd: { handle: "", url: "" },
    favourites: [],
    emailSha256: "",
    guest: true,
  };
}

/** Which member a Google account belongs to, or null (guests are looked up in /allow). */
export async function personForEmail(email: string | null | undefined): Promise<Person | null> {
  if (!email) return null;
  const hash = await sha256Hex(email.trim().toLowerCase());
  return Object.values(PEOPLE).find((p) => p.emailSha256 === hash) ?? null;
}

export function personById(id: string | null | undefined): Person | null {
  return id && id in PEOPLE ? PEOPLE[id as keyof typeof PEOPLE] : null;
}

/** The other seat's name, for "Awaiting Hitarth". A guest sits in for Darsh and waits for Hitarth. */
export function counterpartName(me: Person | null): string {
  if (!me) return "your partner";
  return me.id === "hitarth" ? PEOPLE.darsh.shortName : PEOPLE.hitarth.shortName;
}
