#!/usr/bin/env node
/**
 * Builds firebase/database.rules.json from database.rules.template.json.
 *
 * The two pact members are baked in; the first is the owner, who alone manages
 * the guest list at /allow (from Settings in the app). Guests need no rebuild:
 * the rules admit any verified address that has an entry under /allow.
 *
 *   __MEMBER__  a pact member or a listed guest
 *   __OWNER__   the owner (the first address)
 *
 * The two addresses come from (first match wins):
 *   1. --emails owner@x.com,partner@y.com
 *   2. PACT_ALLOWED_EMAILS="owner@x.com,partner@y.com"
 *   3. firebase/.allowed-emails (one address per line, owner first; git-ignored)
 *
 * The output file is git-ignored so the addresses never reach a public repo.
 * Deploy with:  pnpm rules:build && cd firebase && firebase deploy --only database
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

const VERIFIED = "auth != null && auth.token.email_verified === true";

/** The /allow key for the signed-in address: lower case, dots as commas. */
export const AUTH_EMAIL_KEY = "auth.token.email.toLowerCase().replace('.', ',')";

export function memberExpression(emails) {
  const list = emails.map((e) => `auth.token.email === '${e}'`).join(" || ");
  return `(${VERIFIED} && (${list} || root.child('allow').child(${AUTH_EMAIL_KEY}).exists()))`;
}

export function ownerExpression(owner) {
  return `(${VERIFIED} && auth.token.email === '${owner}')`;
}

export function buildRules(emails) {
  if (emails.length !== 2)
    throw new Error(
      `Expected the two pact members (owner first), got ${emails.length}. Guests are added in the app, not here.`,
    );
  for (const e of emails) {
    if (!/^[^\s'"\\@]+@[^\s'"\\@]+\.[^\s'"\\@]+$/.test(e))
      throw new Error(`Not a valid email: ${e}`);
  }
  const lower = emails.map((e) => e.toLowerCase());
  const template = readFileSync(join(root, "database.rules.template.json"), "utf8");
  const out = template
    .replaceAll("__MEMBER__", memberExpression(lower))
    .replaceAll("__OWNER__", ownerExpression(lower[0]))
    .replaceAll("__EMAIL_KEY__", AUTH_EMAIL_KEY);
  JSON.parse(out); // fail loudly if the template is broken
  return out;
}

function readEmails() {
  const flag = process.argv.indexOf("--emails");
  if (flag !== -1 && process.argv[flag + 1]) return process.argv[flag + 1].split(",");
  if (process.env.PACT_ALLOWED_EMAILS) return process.env.PACT_ALLOWED_EMAILS.split(",");
  const file = join(root, ".allowed-emails");
  if (existsSync(file)) return readFileSync(file, "utf8").split(/\r?\n/);
  throw new Error(
    "No allowed emails. Create firebase/.allowed-emails with the two members, owner first, one per line.",
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const emails = readEmails()
    .map((e) => e.trim())
    .filter(Boolean);
  const outPath = join(root, "database.rules.json");
  writeFileSync(outPath, buildRules(emails));
  console.log(`Wrote ${outPath} for the two members; guests come from /allow.`);
}
