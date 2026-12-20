"use client";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, GoogleAuthProvider, type Auth } from "firebase/auth";
import { connectDatabaseEmulator, getDatabase, type Database } from "firebase/database";

/**
 * Client-side Firebase. Only the public web config is used (NEXT_PUBLIC_*).
 * No Analytics: the spec keeps no usage data (hard rule 7).
 * NEXT_PUBLIC_* values must be referenced literally so Next can inline them.
 */
const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const useEmulators = process.env.NEXT_PUBLIC_USE_EMULATORS === "true";

export function missingFirebaseConfig(): string[] {
  return Object.entries(config)
    .filter(([, v]) => !v)
    .map(([k]) => k);
}

let cached: { app: FirebaseApp; auth: Auth; db: Database } | null = null;

export function firebase() {
  if (cached) return cached;
  const missing = missingFirebaseConfig();
  if (missing.length) {
    throw new Error(`Firebase config missing: ${missing.join(", ")}. See apps/web/.env.example.`);
  }
  const app = getApps().length ? getApp() : initializeApp(config);
  const auth = getAuth(app);
  const db = getDatabase(app);
  if (useEmulators) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectDatabaseEmulator(db, "127.0.0.1", 9000);
  }
  cached = { app, auth, db };
  return cached;
}

export const googleProvider = () => {
  const p = new GoogleAuthProvider();
  p.setCustomParameters({ prompt: "select_account" });
  return p;
};
