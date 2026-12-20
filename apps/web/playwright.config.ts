import { defineConfig, devices } from "@playwright/test";

const PORT = 3123;

/**
 * Smoke tests against a production build. The build gets a throwaway demo
 * Firebase config pointed at the emulators, so these tests never touch the
 * real project and behave the same with or without .env.local.
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    reducedMotion: "reduce",
    trace: "retain-on-failure",
    // Locally use the installed Chrome; CI installs Playwright's Chromium.
    channel: process.env.CI ? undefined : "chrome",
  },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"] } },
    { name: "laptop", use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: `pnpm build && pnpm start --hostname 127.0.0.1 --port ${PORT}`,
    url: `http://127.0.0.1:${PORT}/manifest.webmanifest`,
    timeout: 240_000,
    reuseExistingServer: false,
    env: {
      NEXT_PUBLIC_FIREBASE_API_KEY: "demo-key",
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "demo-pact.firebaseapp.com",
      NEXT_PUBLIC_FIREBASE_DATABASE_URL: "http://127.0.0.1:9000/?ns=demo-pact",
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-pact",
      NEXT_PUBLIC_FIREBASE_APP_ID: "1:0:web:0",
      NEXT_PUBLIC_USE_EMULATORS: "true",
    },
  },
});
