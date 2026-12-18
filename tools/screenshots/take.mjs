/**
 * Takes the screenshots of docs/screenshots, which README.md shows: the front page, a hotseat game (the big
 * screen in its lobby and in a round, and a phone as its controller), an online game on a desktop and on a phone
 * held sideways, and single player.
 *
 * Run it again before a release, or after the look of the game has changed, and commit the pictures. It plays
 * the game in a headless Chromium against a running development server, which it does not start itself:
 *
 *   npm run dev                                   (in one terminal; the frontend at http://localhost:4100)
 *   npm install --no-save playwright && npx playwright install chromium
 *   node tools/screenshots/take.mjs
 *
 * from the root of the repository. SCORCH_URL gives another address of the frontend, e.g. a preview of a pull
 * request. PLAYWRIGHT_DIR gives a folder where Playwright is installed, when it is not in the node_modules of the
 * repository.
 *
 * Each run makes one hotseat room and one online room. The development server allows one online room for an
 * address at a time, and a room is removed five minutes after its last player has gone: when the online game
 * cannot be created, wait that long or restart the server. The rounds are drawn by chance (the land, the sky,
 * who starts), so the pictures differ from run to run: look at them before they are committed.
 */
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";

const require = createRequire(
  process.env.PLAYWRIGHT_DIR ? join(resolve(process.env.PLAYWRIGHT_DIR), "noop.js") : import.meta.url
);
const { chromium } = require("playwright");

const BASE = (process.env.SCORCH_URL ?? "http://localhost:4100/").replace(/\/?$/, "/");
const OUT = resolve(process.cwd(), "docs/screenshots");

/** The devices, as CSS pixels and a pixel ratio. The night look is used, so that every picture has the same. */
const DESKTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, colorScheme: "dark" };
const BIG_SCREEN = { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, colorScheme: "dark" };
const PHONE = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  colorScheme: "dark"
};
const PHONE_SIDEWAYS = { ...PHONE, viewport: { width: 844, height: 390 } };

/** How long a round is let run before it is captured, so that the land, the tanks and the sky are drawn. */
const SETTLE = 4000;

const browser = await chromium.launch();
mkdirSync(OUT, { recursive: true });

const open = async (device, hash) => {
  const context = await browser.newContext(device);
  const page = await context.newPage();
  await page.goto(BASE + hash);
  return page;
};

const shoot = async (page, name) => {
  await page.screenshot({ path: join(OUT, `${name}.jpg`), type: "jpeg", quality: 85 });
  console.info(`docs/screenshots/${name}.jpg`);
};

/** Waits for a primary button to be enabled (it is not while the connection to the backend is being made), and presses it. */
const press = async (page, text) => {
  const button = page.locator("button.button--primary", { hasText: text }).first();
  await button.waitFor();
  await page.waitForFunction((element) => !element.disabled, await button.elementHandle(), { timeout: 15000 });
  await button.click();
};

try {
  // The front page
  const home = await open(DESKTOP, "#/");
  await home.waitForTimeout(2500);
  await shoot(home, "home");
  await home.context().close();

  // A hotseat game: the big screen and three phones
  const screen = await open(BIG_SCREEN, "#/hotseat");
  await press(screen, "Open the game");
  const code = (await screen.locator(".screen__code strong").textContent()).replace(/\s/g, "").toLowerCase();
  const phones = [];
  for (const name of ["Ember", "Kestrel", "Vanta"]) {
    const phone = await open(PHONE, `#/join/${code}`);
    await phone.fill("#name", name);
    await press(phone, "Join");
    phones.push(phone);
  }
  await screen.waitForTimeout(1500);
  await shoot(screen, "hotseat-lobby");
  await press(screen, "Start the game");
  await screen.waitForTimeout(SETTLE);
  await shoot(screen, "hotseat-round");
  await shoot(phones[0], "hotseat-phone");
  for (const page of [screen, ...phones]) await page.context().close();

  // An online game: its host on a desktop and a player on a phone held sideways
  const host = await open(DESKTOP, "#/online/new");
  await host.fill("#online-name", "Ember");
  await press(host, "Start an online game");
  const link = await host.locator(".play__link input").inputValue({ timeout: 15000 });
  const guest = await browser.newContext(PHONE_SIDEWAYS).then((context) => context.newPage());
  await guest.goto(link);
  await guest.fill("#name", "Kestrel");
  await press(guest, "Join");
  await host.waitForTimeout(1500);
  await press(host, "Start the game");
  await host.waitForTimeout(SETTLE);
  await shoot(host, "online-desktop");
  await shoot(guest, "online-phone");
  for (const page of [host, guest]) await page.context().close();

  // Single player against the computer players of a new game, with no backend
  const solo = await open(DESKTOP, "#/solo");
  await press(solo, "Start single player");
  await solo.waitForTimeout(SETTLE);
  await shoot(solo, "single-player");
  await solo.context().close();
} finally {
  await browser.close();
}
