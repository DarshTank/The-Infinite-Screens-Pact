// Render every icon and the README logo from the two brand SVGs, in Chrome.
//
//   node scripts/make-icons.mjs
//
// Sources: apps/web/public/brand/mark.svg (full) and mark-small.svg (16–48 px).
// Outputs:
//   apps/web/public/icons/*.png        PWA, Apple touch and favicon
//   agent/pact_agent/assets/*.png      tray icon and the exe/installer .ico
//   docs/brand/logo.png                the full lockup with the wordmark
// Uses the installed Chrome locally (CI=1 for Playwright's own Chromium).
/* global document */ // page.evaluate callbacks run in the browser.
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(root, "apps/web/package.json"));
const { chromium } = require("@playwright/test");

const INK = "#0a0a0b";
const brand = join(root, "apps/web/public/brand");
const mark = readFileSync(join(brand, "mark.svg"), "utf8");
const small = readFileSync(join(brand, "mark-small.svg"), "utf8");
const svgTag = (svg, size) => svg.replace("<svg ", `<svg width="${size}" height="${size}" `);

/** A square tile: `bleed` fills the square with ink, else a rounded ink tile (or none). */
function tile(svg, size, { background = "none", inset = 0 } = {}) {
  const inner = Math.round(size * (1 - 2 * inset));
  const bg =
    background === "bleed"
      ? `background:${INK};`
      : background === "rounded"
        ? `background:${INK};border-radius:${Math.round(size * 0.22)}px;`
        : "";
  return `<div id="t" style="width:${size}px;height:${size}px;${bg}display:grid;place-items:center">${svgTag(svg, inner)}</div>`;
}

const page0 = `<!doctype html><html><head><style>html,body{margin:0;background:transparent}</style>
<link rel="preconnect" href="https://fonts.gstatic.com">
<link href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:ital,opsz,wght@0,6..96,400..900;1,6..96,400..900&display=block" rel="stylesheet">
</head><body></body></html>`;

const lockup = `
<div id="t" style="width:1200px;height:1200px;background:${INK};display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:'Bodoni Moda',Didot,Georgia,serif;font-weight:600;font-variation-settings:'opsz' 24;color:#ede6d6">
  ${svgTag(mark, 640)}
  <div style="font-size:92px;line-height:1;margin-top:8px">The Infinite</div>
  <div style="font-size:150px;line-height:1.05">Screens Pact</div>
  <div style="display:flex;align-items:center;gap:22px;margin:30px 0 22px">
    <span style="width:300px;height:3px;background:#e8a33d;opacity:.7"></span>
    <svg width="22" height="22" viewBox="0 0 10 10"><path d="M5 0L6.2 3.8 10 5 6.2 6.2 5 10 3.8 6.2 0 5 3.8 3.8Z" fill="#e8a33d"/></svg>
    <span style="width:300px;height:3px;background:#e8a33d;opacity:.7"></span>
  </div>
  <div style="font-size:64px;font-style:italic;color:#e8a33d;letter-spacing:.02em">A Lifetime of Cinema</div>
</div>`;

const jobs = [
  // [output, html, size]
  [
    "apps/web/public/icons/icon-192.png",
    tile(mark, 192, { background: "rounded", inset: 0.04 }),
    192,
  ],
  [
    "apps/web/public/icons/icon-512.png",
    tile(mark, 512, { background: "rounded", inset: 0.04 }),
    512,
  ],
  [
    "apps/web/public/icons/maskable-192.png",
    tile(mark, 192, { background: "bleed", inset: 0.14 }),
    192,
  ],
  [
    "apps/web/public/icons/maskable-512.png",
    tile(mark, 512, { background: "bleed", inset: 0.14 }),
    512,
  ],
  [
    "apps/web/public/icons/apple-touch-icon.png",
    tile(mark, 180, { background: "bleed", inset: 0.08 }),
    180,
  ],
  ["apps/web/public/icons/favicon-32.png", tile(small, 32), 32],
  [
    "agent/pact_agent/assets/mark-256.png",
    tile(mark, 256, { background: "rounded", inset: 0.03 }),
    256,
  ],
  ["agent/pact_agent/assets/mark-small-64.png", tile(small, 64), 64],
  ["docs/brand/logo.png", lockup, 1200],
];

const browser = await chromium.launch({ channel: process.env.CI ? undefined : "chrome" });
const page = await browser.newPage({ deviceScaleFactor: 1 });
await page.setContent(page0, { waitUntil: "networkidle" });
for (const [out, html] of jobs) {
  await page.evaluate((h) => (document.body.innerHTML = h), html);
  await page.evaluate(() => document.fonts.ready);
  mkdirSync(dirname(join(root, out)), { recursive: true });
  await page.locator("#t").screenshot({ path: join(root, out), omitBackground: true });
  console.log("wrote", out);
}
await browser.close();
