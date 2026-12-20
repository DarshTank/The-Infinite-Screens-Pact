#!/usr/bin/env node
/**
 * Builds firebase/database.rules.json from database.rules.template.json by
 * replacing __MEMBER__ with the two-account allowlist check.
 *
 * The two allowed addresses come from (first match wins):
 *   1. --emails a@x.com,b@y.com
 *   2. PACT_ALLOWED_EMAILS="a@x.com,b@y.com"
 *   3. firebase/.allowed-emails (one address per line; git-ignored)
 *
 * The output file is git-ignored so the addresses never reach a public repo.
 * Deploy with:  pnpm rules:build && cd firebase && firebase deploy --only database
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

export function memberExpression(emails) {
  const list = emails.map((e) => `auth.token.email === '${e}'`).join(" || ");
  return `(auth != null && auth.token.email_verified === true && (${list}))`;
}

export function buildRules(emails) {
  if (emails.length < 2 || emails.length > 4)
    throw new Error(
      `Expected 2 to 4 allowed emails (two members + up to two spare accounts), got ${emails.length}`,
    );
  for (const e of emails) {
    if (!/^[^\s'"\\@]+@[^\s'"\\@]+\.[^\s'"\\@]+$/.test(e))
      throw new Error(`Not a valid email: ${e}`);
  }
  const template = readFileSync(join(root, "database.rules.template.json"), "utf8");
  const out = template.replaceAll(
    "__MEMBER__",
    memberExpression(emails.map((e) => e.toLowerCase())),
  );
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
    "No allowed emails. Create firebase/.allowed-emails with the two addresses, one per line.",
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const emails = readEmails()
    .map((e) => e.trim())
    .filter(Boolean);
  const outPath = join(root, "database.rules.json");
  writeFileSync(outPath, buildRules(emails));
  console.log(`Wrote ${outPath} for ${emails.length} accounts.`);
}
