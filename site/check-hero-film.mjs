/**
 * Checks the film controls on the built front page, served at the address passed on the command line.
 *
 *   npm install --no-save playwright && npx playwright install chromium
 *   node site/check-hero-film.mjs http://localhost:3000/
 *
 * PLAYWRIGHT_DIR can point to a separate Playwright installation.
 * CHROMIUM_PATH can point to a system Chromium executable.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import process from "node:process";

const require = createRequire(
  process.env.PLAYWRIGHT_DIR ? resolve(process.env.PLAYWRIGHT_DIR, "package.json") : import.meta.url
);
const { chromium } = require("playwright");
const address = process.argv[2] ?? "http://localhost:3000/";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });

try {
  const page = await browser.newPage({ isMobile: true, hasTouch: true });
  for (const width of [320, 375, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(address);
    // Exercise the taller menu seen when the browser leaves the full line box around each link.
    await page.addStyleTag({ content: ".top__pages a { text-box: normal; }" });
    const stop = page.getByRole("button", { name: "Stop the film" });
    await stop.waitFor();
    const belowMenu = await stop.evaluate(
      (button) => button.getBoundingClientRect().top >= document.querySelector(".top").getBoundingClientRect().bottom
    );
    assert.ok(belowMenu, `The menu must clear the film button at ${width}px`);
    await stop.tap();
    await page.waitForFunction(() => document.querySelector(".hero__film").paused);
    const play = page.getByRole("button", { name: "Play the film", pressed: true });
    await play.tap();
    await page.waitForFunction(() => !document.querySelector(".hero__film").paused);
    await page.getByRole("button", { name: "Stop the film", pressed: false }).waitFor();
  }
} finally {
  await browser.close();
}
