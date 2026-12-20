import { expect, test, type Page } from "@playwright/test";

/** Fails the test on any uncaught error or console error. */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    // The emulators are not running in this suite; Firebase may log that it cannot reach them.
    if (m.type() === "error" && !/127\.0\.0\.1:(9000|9099)|ERR_CONNECTION_REFUSED/.test(m.text()))
      errors.push(m.text());
  });
  return errors;
}

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test("the lobby invites a sign-in", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The Infinite Screens Pact");
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeEnabled();
  await expect(page.getByText("Screened by Darsh")).toBeVisible();
  await noHorizontalScroll(page);
  expect(errors).toEqual([]);
});

test("signed-out visitors are sent from the booth back to the lobby", async ({ page }) => {
  const errors = watchErrors(page);
  for (const path of ["/booth", "/settings", "/setup", "/pact"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("the private notice explains and links back", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/private");
  await expect(page.getByRole("heading", { name: "This screening is private" })).toBeVisible();
  await page.getByRole("link", { name: "Back to the lobby" }).click();
  await expect(page).toHaveURL(/\/$/);
  await noHorizontalScroll(page);
  expect(errors).toEqual([]);
});

test("the agent download redirects to GitHub Releases", async ({ request }) => {
  for (const [query, asset] of [
    ["", "ScreensPactSetup.exe"],
    ["?flavor=portable", "ScreensPactAgent.exe"],
    ["?flavor=checksums", "SHA256SUMS.txt"],
    ["?flavor=nonsense", "ScreensPactSetup.exe"],
  ]) {
    const res = await request.get(`/download${query}`, { maxRedirects: 0 });
    expect(res.status()).toBe(302);
    expect(res.headers().location).toMatch(
      new RegExp(`^https://github\\.com/[^/]+/[^/]+/releases/latest/download/${asset}$`),
    );
  }
});

test("the web app manifest is installable", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBe(true);
  const m = await res.json();
  expect(m).toMatchObject({
    display: "standalone",
    start_url: "/booth",
    short_name: "Screens Pact",
  });
  for (const icon of m.icons as { src: string }[]) {
    expect((await request.get(icon.src)).ok()).toBe(true);
  }
  expect((await request.get("/sw.js")).ok()).toBe(true);
});

test("the component sheet is not served in production", async ({ request }) => {
  expect((await request.get("/dev/components")).status()).toBe(404);
});

test.describe("fits every screen", () => {
  const sizes = [
    [320, 568],
    [360, 740],
    [844, 390],
    [768, 1024],
    [1024, 768],
    [1280, 600],
    [2560, 1440],
  ] as const;
  for (const [width, height] of sizes) {
    test(`lobby and private notice at ${width}×${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/");
      const signIn = page.getByRole("button", { name: "Sign in with Google" });
      await expect(signIn).toBeEnabled();
      await noHorizontalScroll(page);
      // The one action on the page is reachable without scrolling.
      const box = await signIn.boundingBox();
      expect(box && box.y + box.height).toBeLessThanOrEqual(height);
      await page.goto("/private");
      await expect(page.getByRole("link", { name: "Back to the lobby" })).toBeInViewport();
      await noHorizontalScroll(page);
    });
  }
});
