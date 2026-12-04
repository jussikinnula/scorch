---
name: scorch-play-test
description: Play-test Jussi's scorch game in a headless browser: start the dev server, script a two-player online or hotseat round, measure layout and take screenshots. Use to verify any UI, layout or visual-effect change in scorch.
---

# SCORCH play test in a headless browser

Run this in the cloud working copy (see the `scorch-workspace` skill), where Chromium and Playwright are pre-installed. Keep the scripts outside the repo (e.g. `/tmp/shots`).

## Start and stop the dev server

```
cd <cloud copy> && (MAX_ONLINE_ROOMS_PER_ADDRESS=50 PLAYER_TESTING_MODE=true npm run dev >/tmp/dev.log 2>&1 &); sleep 12
```

- Frontend: `http://localhost:4100`, backend: `http://localhost:4101`.
- The raised room limit matters: every scripted game makes a room, and the default per-address limit stops later runs. If creating a room times out (`.play__link input` never appears), restart the server.
- Always stop everything afterwards, also after a failed run:

```
pkill -f chrom; pkill -f ts-node-dev; pkill -f concurrently; pkill -f vite
```

## Routes (hash)

`#/` home, `#/solo` single player (no server needed), `#/online` lobby, `#/online/new` new online game, `#/play/<room>` online game, `#/screen/<room>` hotseat screen, `#/join/<token>` and `#/controller/<room>` hotseat phone, `#/changelog` what's new.

## A two-player online round

Each player is its own browser context. The UI changes between sessions, so check the selectors against the current code before relying on them; these worked last:

```js
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch();
  const p1 = await (await b.newContext({ viewport: { width: W, height: H } })).newPage();
  await p1.goto("http://localhost:4100/#/online/new");
  await p1.waitForTimeout(800);
  await p1.fill("#online-name", "Spot");
  for (let i = 0; i < 7; i++) await p1.click('[aria-label="More cash"]'); // money for the shop
  await p1.click("text=Start an online game");
  await p1.waitForTimeout(1500);
  const link = await p1.locator(".play__link input").inputValue();
  const p2 = await (await b.newContext({ viewport: { width: W, height: H } })).newPage();
  await p2.goto(link);
  await p2.waitForTimeout(800);
  await p2.fill("input", "suoermanaatti");
  await p2.click('button:has-text("Join")');
  await p2.waitForTimeout(1200);
  await p1.click("text=Start the game");
  await p1.waitForTimeout(2000);
  for (const p of [p1, p2]) {
    for (const item of ["Battery", "Shield", "Hot Napalm"]) await p.click('[aria-label="Buy ' + item + '"]');
    await p.locator('button:has-text("Ready")').first().click();
  }
  await p1.waitForTimeout(3000); // the round is on
  // in the round: 'button:has-text("Inventory")', '[aria-label="Use Shield"]', '.bar select', '.fire'
  await b.close();
})().catch((e) => {
  console.error(String(e).slice(0, 500));
  process.exit(1);
});
```

## What to cover

- **Both players and both turn states.** Who starts is drawn at random each round, so a single run shows only one case. To see a specific state, run both pages, or set the text in the DOM for a layout measurement and say so in the report.
- **Worst-case content:** a long player name, a shield up, the Inventory button, a long weapon name selected.
- **Widths:** phone 390 (and a phone held sideways, e.g. 800x390), the breakpoint edges 899/900, then 1024, 1280, 1440, 1680, 1920, 2560. The phone layout applies below 900 px.
- **Measure, do not eyeball.** For layout read `getBoundingClientRect()` of the parts, count rows by the vertical centres of the children, check `scrollWidth - clientWidth` for overflow and `document.documentElement.scrollHeight - innerHeight` for page scroll. Then look at one or two screenshots as a sanity check.
- Screenshots Jussi will see: `deviceScaleFactor: 2`. Ones only for checking: 1.
- The music files exist only on Jussi's computer, so sound cannot be verified here. Say so.

## Visual effects

For explosions, flames, plasma, skies and similar, a render harness is faster than playing to the moment: bundle the drawing code (`client/components/Field.tsx`, `client/components/Scenery.ts`) with esbuild into a page that draws chosen frames on a canvas, and screenshot those. Compare against Jussi's reference screenshots of the original when he has given them.

## Report

State the widths and states actually measured and the numbers that matter (rows, heights, overflow). Do not claim a behaviour of the original game that was not measured.
