/**
 * Revoke every refresh token of one member, e.g. when a laptop is lost.
 * Their agents and browsers must link / sign in again.
 *
 * Run by hand, on the owner's own machine only:
 *   1. Firebase console → Project settings → Service accounts → Generate new private key.
 *      Save it as scripts/.secrets/service-account.json (git-ignored; never commit it).
 *   2. node scripts/revoke-sessions.ts someone@gmail.com
 *
 * This is the only place a service-account key is ever used. It never ships
 * in the web app or the agent.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const email = process.argv[2];
if (!email) {
  console.error("Usage: node scripts/revoke-sessions.ts <email>");
  process.exit(1);
}

const keyPath = fileURLToPath(new URL("./.secrets/service-account.json", import.meta.url));
const key = JSON.parse(readFileSync(keyPath, "utf8"));
initializeApp({ credential: cert(key) });

const auth = getAuth();
const user = await auth.getUserByEmail(email);
await auth.revokeRefreshTokens(user.uid);
const after = await auth.getUser(user.uid);
console.log(
  `Revoked all sessions for ${email} (uid ${user.uid}) at ${after.tokensValidAfterTime}.`,
);
console.log("Their agent shows 'Link revoked' at its next token refresh (within an hour).");
