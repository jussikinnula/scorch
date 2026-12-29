import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it, onTestFinished } from "vitest";

// The tests are run from the root of the repository. The layout itself is measured in a browser (see the pull
// request of #175); what is pinned here is the rule it rests on, which a later change could undo by the way.
const css = readFileSync(resolve(process.cwd(), "client", "index.css"), "utf8");

/** The declarations of the first rule with exactly this selector, outside any media query. */
function rule(selector: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`^${escaped} \\{([^}]*)\\}`, "m").exec(css);
  expect(match, selector).not.toBeNull();
  return match![1];
}

/** The declarations of every rule with this selector, alone or in a list, inside the blocks that start with this line. */
function ruleIn(block: string, selector: string) {
  const blocks = css.split(`\n${block} {\n`).slice(1);
  expect(blocks.length, block).toBeGreaterThan(0);
  const found = blocks
    .map((rest) => rest.slice(0, rest.indexOf("\n}\n")).replace(/\/\*[\s\S]*?\*\//g, ""))
    .flatMap((body) => [...body.matchAll(/([^{}]+)\{([^}]*)\}/g)])
    .filter((match) => match[1].split(/,\n/).some((one) => one.trim() === selector));
  expect(found.length, `${block} ${selector}`).toBeGreaterThan(0);
  return found.map((match) => match[2]).join("");
}

describe("a phone held upright (#324)", () => {
  const PHONE = "@media (max-width: 600px)";
  const UPRIGHT = "@media (max-width: 600px) and (orientation: portrait)";
  const NARROW = "@media (max-width: 480px)";

  it("puts the threshold of the parachutes under the key that deploys them, and scrolls a plate that is too high", () => {
    // Its parts are rows of the list themselves, not one row wider than the plate
    expect(ruleIn(UPRIGHT, ".gear__chutes")).toMatch(/display: contents;/);
    // "Deployed" and "Passive" are as wide, so that a press moves nothing
    expect(ruleIn(UPRIGHT, ".gear__chutes > .button")).toMatch(/min-width: 7rem;/);
    const plate = ruleIn(UPRIGHT, ".ask__plate");
    expect(plate).toMatch(/max-height: 100%;/);
    expect(plate).toMatch(/overflow-y: auto;/);
  });

  it("writes the price under the name where the list of the shop is too narrow for both", () => {
    const list = "@container (max-width: 20rem)";
    expect(ruleIn(list, ".shop__items li")).toMatch(/grid-template-columns: auto auto minmax\(0, 1fr\) auto auto;/);
    expect(ruleIn(list, ".shop__items .shop__name")).toMatch(/grid-row: 1;\s*grid-column: 3;/);
    expect(ruleIn(list, ".shop__items li > :is(.shop__price, .shop__market)")).toMatch(
      /grid-row: 2;\s*grid-column: 3;/
    );
  });

  it("gives the turn a row of its own, which is never squeezed, and cuts its text and not its clock", () => {
    const turn = ruleIn(UPRIGHT, ".controller.online .bar > .bar__turn");
    expect(turn).toMatch(/grid-column: 1 \/ -1;/);
    expect(turn).not.toMatch(/grid-column: auto;/);
    expect(turn).toMatch(/display: flex;/);
    expect(turn).toMatch(/overflow: visible;/);
  });

  it("gives the menu of the target a row of its own, so that the name of a tank fits it", () => {
    expect(ruleIn(UPRIGHT, ".controller.online .bar .guidance > .weapon + .weapon")).toMatch(/grid-column: 1 \/ -1;/);
  });

  it("puts the menu of the guidance beside the Contact Trigger, which is only as wide as its words (#339)", () => {
    // The menu has all the width that the button leaves, and can be narrower than its longest choice: so it does not run
    // under the button
    expect(ruleIn(UPRIGHT, ".controller.online .bar")).toMatch(/grid-template-columns: minmax\(0, 1fr\) auto;/);
    for (const part of [
      ".controller.online .bar .guidance > .weapon:first-child",
      ".controller.online .bar__aim > .guidance + .button"
    ]) {
      const beside = ruleIn(UPRIGHT, part);
      expect(beside, part).toMatch(/order: 5;\s*grid-column: auto;\s*min-width: 0;/);
    }
  });

  it("lets a long name in the standings go on to the next line, and never pushes the numbers out", () => {
    const name = rule(".standings__name");
    expect(name).toMatch(/min-width: 0;/);
    expect(name).toMatch(/overflow-wrap: anywhere;/);
    const money = rule(".standings__money");
    expect(money).toMatch(/flex: none;/);
    expect(money).toMatch(/white-space: nowrap;/);
  });

  it("shows the version whole or not at all, and always the lamp beside it", () => {
    const connection = ruleIn(PHONE, ".connection");
    expect(connection).toMatch(/flex-flow: row-reverse wrap;/);
    expect(connection).toMatch(/height: 1\.25rem;/);
    expect(connection).toMatch(/overflow: hidden;/);
    // The first in the row is the last to go to the line that is out of sight
    expect(ruleIn(PHONE, ".connection__light")).toMatch(/order: -1;/);
    expect(ruleIn(NARROW, ".connection__commit")).toMatch(/display: none;/);
  });

  it("ends the name of the player in the shop before the button that leaves the game", () => {
    expect(ruleIn(NARROW, ".view.controller:has(.shop) .controller__top")).toMatch(/padding-right: [\d.]+rem;/);
    const name = rule(".controller__name-text");
    expect(name).toMatch(/min-width: 0;/);
    expect(name).toMatch(/text-overflow: ellipsis;/);
  });
});

describe("the lobby and the settings of a game on a phone", () => {
  const UPRIGHT = "@media (max-width: 600px) and (orientation: portrait)";
  const SIDEWAYS = "@media (orientation: landscape) and (max-height: 500px) and (min-width: 520px)";
  const LOWEST = "@media (orientation: landscape) and (max-height: 345px) and (min-width: 520px)";

  it("has the button that starts the game at the foot of the screen, and the page ends over it (#343)", () => {
    const bar = ruleIn(UPRIGHT, ":root .play__lobby .screen__controls");
    expect(bar).toMatch(/position: fixed;/);
    expect(bar).toMatch(/inset: auto 0 0;/);
    const height = Number(/height: calc\(([\d.]+)rem \+ env\(safe-area-inset-bottom\)\);/.exec(bar)![1]);
    const page = ruleIn(UPRIGHT, ".app:has(.play__lobby .screen__controls)");
    const room = Number(/padding-bottom: calc\(([\d.]+)rem \+ env\(safe-area-inset-bottom\)\);/.exec(page)![1]);
    expect(room).toBeGreaterThanOrEqual(height);
  });

  it("has a shorter page of settings held upright, with the button that starts the game always in sight (#369)", () => {
    // At the foot of the screen, as in the lobby, and the page ends over it, so that it covers nothing
    const bar = ruleIn(UPRIGHT, ":root .setup__start");
    expect(bar).toMatch(/position: fixed;/);
    expect(bar).toMatch(/inset: auto 0 0;/);
    const height = Number(/min-height: calc\(([\d.]+)rem \+ env\(safe-area-inset-bottom\)\);/.exec(bar)![1]);
    const page = ruleIn(UPRIGHT, ".app:has(.setup__start)");
    const room = Number(/padding-bottom: calc\(([\d.]+)rem \+ env\(safe-area-inset-bottom\)\);/.exec(page)![1]);
    expect(room).toBeGreaterThan(height);
    // The tanks are two rows of three, and the tabs too
    expect(ruleIn(UPRIGHT, ".setup__choices .tank-picker .tank-picker__types")).toMatch(
      /grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/
    );
    expect(ruleIn(UPRIGHT, ".view:has(.setup__start) .settings__tabs")).toMatch(
      /grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/
    );
    // The name of a setting is in a narrow column beside its value, and not above it
    expect(ruleIn(UPRIGHT, ":root .view:has(.setup__start) .settings__page > .stepper")).toMatch(
      /padding-left: calc\(var\(--label\) \+ var\(--label-gap\)\);/
    );
    expect(ruleIn(UPRIGHT, ":root .view:has(.setup__start) .settings__page > .stepper > span:first-child")).toMatch(
      /width: var\(--label\);/
    );
    // The presets are one row: the button that saves one is a word
    expect(ruleIn(UPRIGHT, ".presets__long")).toMatch(/display: none;/);
    expect(css).not.toMatch(/^\.presets__long \{/m);
  });

  it("has the players and the invitation side by side on every phone held sideways (#343)", () => {
    const columns = /@media ([^{]*) \{\n {2}\.play__side:has\(> \.play__lobby\) \{\n {4}display: grid;/.exec(css);
    expect(columns?.[1]).toContain("(orientation: landscape) and (max-height: 500px) and (min-width: 520px)");
  });

  it("keeps the players of the big screen beside the QR code, however long their names are (#346)", () => {
    expect(rule(".screen__room")).toMatch(/min-width: 0;/);
    expect(rule(".screen")).toMatch(/flex-wrap: wrap;/);
    expect(rule(".players__name")).toMatch(/text-overflow: ellipsis;/);
  });

  it("gives the first row of the tanks its room held sideways: the note goes among the settings (#353)", () => {
    expect(rule(".setup__fixed")).toMatch(/display: none;/);
    expect(ruleIn(SIDEWAYS, ".setup__fixed")).toMatch(/display: block;/);
    expect(ruleIn(SIDEWAYS, ".view:has(.setup__fixed) .setup__start .note")).toMatch(/display: none;/);
    // The lowest have the name beside its field too
    expect(ruleIn(LOWEST, ".view:has(.settings__page) .setup__choices:has(> input)")).toMatch(/flex-flow: row wrap;/);
  });

  it("has one's own team on one row over the tabs held sideways (#367)", () => {
    expect(ruleIn(SIDEWAYS, ".view:has(.settings__page) .screen__controls > .stepper")).toMatch(/flex-wrap: nowrap;/);
  });

  it("gives the longest word of a name in Reassign players its room on the narrowest phones (#351)", () => {
    const NARROWEST = "@media (max-width: 400px)";
    expect(ruleIn(NARROWEST, ".reassign__tank")).toMatch(/gap: 0\.4rem;/);
    expect(ruleIn(NARROWEST, ".reassign__tank > span")).toMatch(/min-width: 0;/);
  });

  it("keeps the small things apart on a phone held upright (#348)", () => {
    // The line under a row is not over the lower parts of g, y and p
    expect(rule(".players__name")).toMatch(/padding-bottom: 0\.15em;/);
    expect(rule(".players__player > .team")).toMatch(/flex: none;/);
    expect(ruleIn("@media (max-width: 600px)", ".app__header")).toMatch(/gap: 0\.5rem;/);
    expect(ruleIn("@media (max-width: 600px)", ".app__title")).toMatch(/flex: none;/);
    expect(ruleIn("@media (max-width: 600px)", ".home__games small")).toMatch(/line-height: 1\.35;/);
    // The way out of the shop is only its picture, so that the name has the room
    expect(ruleIn("@media (max-width: 480px)", ".view.controller:has(.shop) .controller__leave")).toMatch(
      /font-size: 0;/
    );
  });
});

describe("the menus of the guidance on a phone (#339)", () => {
  const BOTH = `@media (max-width: 600px) and (orientation: portrait),
  (orientation: landscape) and (max-height: 500px) and (min-width: 520px)`;
  const SIDEWAYS = "@media (orientation: landscape) and (max-height: 500px) and (min-width: 520px)";
  const menu = ".controller.online .bar .guidance .weapon__select";

  it("have their text on one line, put in the middle by the padding and not by the browser", () => {
    const rule = ruleIn(BOTH, menu);
    expect(rule).toMatch(/padding: calc\(\(var\(--menu-height\) - 1em\) \/ 2 - 2px\) /);
    expect(rule).toMatch(/line-height: 1;/);
    expect(rule).toMatch(/white-space: nowrap;/);
    expect(rule).toMatch(/min-height: var\(--menu-height\);/);
    // Held sideways the height is another, and the padding follows it: none of its own, which put the text too high
    const low = ruleIn(SIDEWAYS, menu);
    expect(low).toMatch(/--menu-height: var\(--more-key\);/);
    expect(low).not.toMatch(/min-height:|padding:|padding-block:/);
  });
});

describe("the two pages of a low phone held upright (#345, #350)", () => {
  const LOW =
    "@media (max-width: 600px) and (orientation: portrait) and ((max-height: 880px) or ((min-width: 480px) and (max-height: 940px)))";
  const hidden = /display: none;/;

  it("have the shot, or everything else, for one who owns something", () => {
    const aim = ".online--owns .bar:not(.bar--more)";
    expect(ruleIn(LOW, `${aim} .bar__aim > :is(.move, .guidance, .button:not(.fire))`)).toMatch(hidden);
    expect(ruleIn(LOW, `${aim} .bar__aim > .gear > :not(.ask)`)).toMatch(hidden);
    expect(ruleIn(LOW, `${aim} > .bar__tools > :not(.ask)`)).toMatch(hidden);
    expect(ruleIn(LOW, ".online--owns .bar--more .bar__aim > :is(.bar__group:not(.move), .arms, .fire)")).toMatch(
      hidden
    );
  });

  it("have their keys under the panel, where they do not scroll, large enough for a thumb", () => {
    expect(ruleIn(LOW, ".online--owns .bar__pages")).toMatch(/display: flex;\s*flex: none;/);
    expect(ruleIn(LOW, ".online--owns .bar__pages > .button")).toMatch(/min-height: 2\.75rem;/);
  });
});

describe("the result of a round on a phone (#341)", () => {
  const BOTH = `@media (max-width: 600px) and (orientation: portrait),
  (orientation: landscape) and (max-height: 500px) and (min-width: 520px)`;
  const UPRIGHT = "@media (max-width: 600px) and (orientation: portrait)";

  it("shares the height of the window between the rows of the players", () => {
    const list = ruleIn(BOTH, ".online__result .standings");
    expect(list).toMatch(/--row: min\([\d.]+rem, \(100dvh - [\d.]+rem\) \/ var\(--players\)\);/);
    // The gap between the plates of the rows is a part of the share of a row
    expect(list).toMatch(/gap: 0\.25em;/);
    expect(list).toMatch(/font-size: clamp\(0\.75rem, var\(--row\) \* 0\.56, min\(1rem, 4\.2vw\)\);/);
    const row = ruleIn(BOTH, ".online__result .standings li");
    expect(row).toMatch(/min-height: calc\(var\(--row\) - 0\.25em\);/);
    expect(row).toMatch(/padding-block: 0;/);
  });

  it("may go over the controls on a phone held upright, where the field is too low for it", () => {
    const plate = ruleIn(UPRIGHT, ".online__result");
    expect(plate).toMatch(/top: 0\.5rem;/);
    expect(plate).toMatch(/max-height: calc\(100dvh - /);
  });
});

describe("the small buttons of single player on a phone held upright", () => {
  it("are one row with the pause among them, and none is left alone on a second", () => {
    const tools = /\.controller\.online \.bar__tools:has\(> \.pause\) \{\s*grid-template-columns: repeat\((\d)/g;
    // Four and three in a narrow panel, and the seven in one row in a wider one
    expect([...css.matchAll(tools)].map((match) => Number(match[1]))).toEqual([4, 7]);
    const widescreen =
      /\.bar__tools:has\(> \.pause\):has\(> \.widescreen-shortcut\) \{\s*grid-template-columns: repeat\(8/;
    expect(css).toMatch(widescreen);
  });
});

describe("a phone held sideways (#325)", () => {
  const LOW = "@media (orientation: landscape) and (max-height: 500px)";
  const SIDEWAYS = `${LOW} and (min-width: 520px)`;
  const hidden = /display: none;/;

  it("gives the panel of a round two pages: the shot, or everything else", () => {
    const aim = ".controller.online .bar:not(.bar--more)";
    // On the page of the shot only the dialogs of the rest are there: the Inventory opens by itself in Auto Defense
    expect(ruleIn(SIDEWAYS, `${aim} .bar__aim > :is(.move, .guidance, .button:not(.fire))`)).toMatch(hidden);
    expect(ruleIn(SIDEWAYS, `${aim} .bar__aim > .gear > :not(.ask)`)).toMatch(hidden);
    expect(ruleIn(SIDEWAYS, `${aim} > .bar__tools > :not(.ask)`)).toMatch(hidden);
    expect(
      ruleIn(SIDEWAYS, ".controller.online .bar--more .bar__aim > :is(.bar__group:not(.move), .arms, .fire)")
    ).toMatch(hidden);
    // The keys of the pages are under the panel and not in it: they never scroll away
    expect(ruleIn(SIDEWAYS, ".controller.online .bar__pages")).toMatch(/display: flex;/);
    // Nowhere else are there pages, nor the other things that only a phone held sideways has
    const only = /^\.bar__pages,\n([^{]*)\{\s*display: none;/m.exec(css)![1];
    for (const part of [
      ".say__button",
      ".bar__of",
      ".gear__contact",
      ".gear__armed",
      ".arms__head h2",
      ".arms__head .button",
      ".shop__tab-short"
    ]) {
      expect(only).toContain(part);
    }
    expect(ruleIn(SIDEWAYS, ".controller.online .online__rest")).toMatch(hidden);
  });

  it("lets the text of the turn go on to a second line, over nothing else and with room for it always", () => {
    const turn = ruleIn(SIDEWAYS, ".controller.online .bar > .bar__turn");
    expect(turn).toMatch(/white-space: normal;/);
    // A row that cuts may be squeezed flat when the panel is full: it was, and covered Max and Power
    expect(turn).toMatch(/overflow: visible;/);
    // Two lines of 0.875rem and the padding
    expect(Number(/min-height: ([\d.]+)rem;/.exec(turn)![1])).toBeGreaterThanOrEqual(2 * 0.875 * 1.1 + 0.5);
  });

  it("gives up what it can of the turn, the weapon and FIRE on the lowest screens, and keeps them large enough (#355)", () => {
    const LOWEST = "@media (orientation: landscape) and (max-height: 325px) and (min-width: 600px)";
    const turn = ruleIn(LOWEST, ".controller.online .bar > .bar__turn");
    const text = Number(/font-size: ([\d.]+)rem;/.exec(turn)![1]);
    const height = Number(/min-height: ([\d.]+)rem;/.exec(turn)![1]);
    // Still two lines of its text and the padding
    expect(height).toBeGreaterThanOrEqual(2 * text * 1.1 + 0.25);
    const weapon = Number(/min-height: ([\d.]+)rem;/.exec(ruleIn(LOWEST, ".controller.online .bar .arms__button"))![1]);
    const fire = Number(/min-height: ([\d.]+)rem;/.exec(ruleIn(LOWEST, ".controller.online .bar .fire"))![1]);
    for (const key of [weapon, fire]) expect(key).toBeGreaterThanOrEqual(2.75);
    // The page Aim at 800x300 with a home bar of 21 px: the name, the turn, the power and the angle, the weapon, FIRE,
    // the gaps and the edge of the panel, over the keys of the pages
    const gap = Number(/gap: ([\d.]+)rem;/.exec(ruleIn(LOWEST, ".controller.online .bar"))![1]);
    const aim = 16 + 16 * (height + 2 * 2.75 + weapon + fire + 5 * gap) + 5;
    expect(aim).toBeLessThanOrEqual(300 - 21 - 32 - 4);
  });

  it("writes the name of the weapon on a line of its own, so that it is not cut", () => {
    expect(ruleIn(SIDEWAYS, ".controller.online .bar .arms__button .arms__name")).toMatch(
      /grid-row: 2;\s*grid-column: 1 \/ -1;/
    );
  });

  it("keeps the keys of the aim large enough for a thumb", () => {
    expect(ruleIn(SIDEWAYS, ".controller.online")).toMatch(/--touch: clamp\(2\.75rem, /);
  });

  it("makes Aim and More as high as a thumb needs, and then the rows of More, as far as the window has room (#360)", () => {
    const LOWER = "@media (orientation: landscape) and (max-height: 345px) and (min-width: 520px)";
    const LOWEST = "@media (orientation: landscape) and (max-height: 325px) and (min-width: 600px)";
    const bar = ".controller.online .bar";
    expect(ruleIn(SIDEWAYS, ".controller.online .bar__pages > .button")).toMatch(/min-height: var\(--page-key\);/);
    expect(ruleIn(SIDEWAYS, ".controller.online .bar__tools > .button")).toMatch(/min-height: var\(--more-key\);/);
    expect(ruleIn(LOWEST, `${bar} :is(.bar__aim, .bar__aim > .gear) > .button--small`)).toMatch(
      /min-height: var\(--more-key\);/
    );
    /** How high a kind of key is in a window, in px, by the sum in its rule: what is over the edge less the rest, shared. */
    const height = (kind: "page" | "more", width: number, window: number, homeBar = 0) => {
      const block = window <= 325 && width >= 600 ? LOWEST : window <= 345 ? LOWER : SIDEWAYS;
      const sum = new RegExp(
        `--${kind}-key: clamp\\(([\\d.]+)rem, \\(?var\\(--over-edge\\) - ([\\d.]+)rem(?:\\) / (\\d))?, ([\\d.]+)rem\\);`
      ).exec(ruleIn(block, ".controller.online"))!;
      expect(sum, `${block} ${kind}`).not.toBeNull();
      const [least, rest, share, most] = [sum[1], sum[2], sum[3] ?? "1", sum[4]].map(Number);
      return Math.min(16 * most, Math.max(16 * least, (window - Math.max(4, homeBar) - 16 * rest) / share));
    };
    for (const [width, window] of [
      [568, 320],
      [667, 375],
      [740, 360],
      [800, 390],
      [844, 390],
      [932, 430],
      [956, 376],
      [844, 330],
      [800, 300]
    ]) {
      expect(height("page", width, window), `${width}x${window}`).toBe(44);
      if (window >= 360) expect(height("more", width, window), `${width}x${window}`).toBeGreaterThanOrEqual(40);
    }
    // Over a home bar too, but for the lowest, where the page Aim would need a scroll for it
    expect(height("page", 740, 360, 21)).toBe(44);
    expect(height("page", 844, 330, 21)).toBeGreaterThanOrEqual(40);
    expect(height("page", 800, 300, 21)).toBe(32);
  });

  it("puts the field and the panel in the middle, with the right side clear of the notch", () => {
    expect(css.replace(/\s+/g, " ")).toContain(
      "grid-template-columns: minmax(0, 1fr) min(var(--solo-field-width), 100% - 11rem - var(--solo-right)) 11rem minmax(var(--solo-right), 1fr);"
    );
  });

  it("has the Contact Trigger in the Inventory, and as a button only for one with no Inventory", () => {
    expect(ruleIn(SIDEWAYS, ".controller.online .bar--more .bar__aim > .button:has(+ .gear > .button)")).toMatch(
      hidden
    );
    expect(ruleIn(SIDEWAYS, ".controller.online .gear .gear__contact")).toMatch(/display: contents;/);
  });

  it("gives the list of the weapons the whole screen, with Close in sight as it scrolls", () => {
    expect(ruleIn(LOW, ":root .arms.arms--open > .arms__list")).toMatch(/inset: 0;/);
    expect(ruleIn(LOW, ".arms__head")).toMatch(/position: sticky;/);
  });

  it("puts the players beside how the game ended, and lets only them scroll", () => {
    const list = ruleIn(SIDEWAYS, ".view.controller--finished > .standings");
    expect(list).toMatch(/grid-column: 2;/);
    expect(list).toMatch(/overflow-y: auto;/);
  });

  it("has the keys of the end of a game in a row of one height under both columns (#335)", () => {
    const row = ruleIn(
      SIDEWAYS,
      ".view.controller--finished:has(.standings) > :is(.controller__end, .controller__leave)"
    );
    expect(row).toMatch(/grid-column: 1 \/ -1;/);
    const key = ruleIn(SIDEWAYS, ".view.controller--finished .controller__end > .button");
    expect(key).toMatch(/flex: 1 1 0;/);
    expect(key).toMatch(/min-height: 2\.75rem;/);
  });

  it("shares the height over the keys between the players, whose text is larger the fewer they are (#335)", () => {
    const list = ruleIn(SIDEWAYS, ".view.controller--finished > .standings");
    const [, least, over, most] =
      /--row: clamp\(([\d.]+)rem, \(100dvh - ([\d.]+)rem\) \/ var\(--players\), ([\d.]+)rem\);/.exec(list)!.map(Number);
    expect(list).toMatch(/font-size: clamp\(0\.75rem, min\(var\(--row\) \* 0\.56, 2\.45vw\), 1\.5rem\);/);
    const row = ruleIn(SIDEWAYS, ".view.controller--finished > .standings li");
    expect(row).toMatch(/min-height: calc\(var\(--row\) - 0\.25em\);/);
    expect(row).toMatch(/padding-block: 0;/);
    // On a screen of 844x390 ten rows are no higher than their share, and two are as high as a row gets
    const share = (players: number) => (390 / 16 - over) / players;
    expect(share(10)).toBeGreaterThan(least);
    expect(share(2)).toBeGreaterThan(most);
  });

  it("never lets a dialog be higher than the screen: it scrolls inside itself", () => {
    const plate = ruleIn(LOW, ".ask__plate");
    expect(plate).toMatch(/max-height: 100%;/);
    expect(plate).toMatch(/overflow-y: auto;/);
  });

  it("puts the settings of a game beside the button that starts it, which covers none of them", () => {
    const form = ruleIn(SIDEWAYS, ".view:has(.settings__page) > form");
    expect(form).toMatch(/"choices settings"\s*"start settings"/);
    expect(ruleIn(SIDEWAYS, ":root .view:has(.settings__page) .setup__start")).toMatch(/position: static;/);
    const page = ruleIn(SIDEWAYS, ".view:has(.settings__page) .settings__page");
    expect(page).toMatch(/min-height: 0;/);
    expect(page).toMatch(/overflow-y: auto;/);
  });
});

describe("the keys of the end of a game (#335)", () => {
  it("are in one row, or one under another and all as wide, and never in two rows of different lengths", () => {
    // Where the keys need more than there is, the basis is far over the whole width, and otherwise below nothing
    const key = rule(".controller__end > .button");
    expect(key).toMatch(/flex: 1 1 calc\(\(var\(--keys\) - 100%\) \* 999\);/);
    expect(key).toMatch(/max-width: 100%;/);
    expect(rule(".controller__end")).toMatch(/--keys: 24rem;/);
    expect(rule(".controller__end:has(> .button:nth-child(3))")).toMatch(/--keys: 35rem;/);
  });
});

describe("the phone of a hotseat game", () => {
  const SIDEWAYS = "@media (orientation: landscape) and (max-height: 500px) and (min-width: 520px)";
  const playing = ".controller--playing";

  it("keeps the key that ends the turn at the lower edge while the rest scrolls (#336)", () => {
    const rules = [...css.matchAll(/^\.controller--playing \.fire \{([^}]*)\}/gm)].map((match) => match[1]).join("");
    expect(rules).toMatch(/position: sticky;/);
    expect(rules).toMatch(/bottom: 0;/);
    // Nothing between it and the part of the page that scrolls may cut what is outside of it: it would stick to that
    expect(rule(".view.controller--playing")).not.toMatch(/overflow/);
  });

  it("has keys as high as a thumb needs, with a clear gap between them (#347)", () => {
    const keys = /^\.controller--playing\n {2}:is\(([^)]*)\),\n([^{]*)\{([^}]*)\}/m.exec(css)!;
    for (const key of [
      ".aim__step",
      ".arms__button",
      ".guidance .weapon__select",
      ".guidance .button",
      ".move__button",
      ".gear .button"
    ]) {
      expect(keys[1].split(", ")).toContain(key);
    }
    expect(keys[2]).toContain(`${playing} > .button--small`);
    expect(keys[3]).toMatch(/min-height: 2\.75rem;/);
    expect(rule(`${playing} :is(.gear, .guidance__targets)`)).toMatch(/gap: 0\.5rem;/);
    expect(css).toMatch(/^\.controller--playing > \.button--small \{\s*display: block;\s*margin-top: 0\.5rem;/m);
  });

  it("has the word and the number of the fuel in the middle of a box as high as its arrows (#362)", () => {
    const fuel = rule(`${playing} .move__fuel`);
    expect(fuel).toMatch(/align-self: stretch;/);
    expect(fuel).toMatch(/justify-content: center;/);
    expect(fuel).toMatch(/line-height: 1;/);
    // On the lowest phones the arrows are lower than the box, which keeps the height it had there: FIRE is under it
    expect(fuel).toMatch(/min-height: 2\.25rem;/);
    expect(rule(`${playing} .move__fuel .bar__digits`)).toMatch(/text-align: center;/);
  });

  it("gives the prompt of Auto Defense the whole width held sideways, as its parachute settings need (#357)", () => {
    expect(ruleIn(SIDEWAYS, `.view${playing} > .defense`)).toMatch(/grid-column: 1 \/ -1;/);
  });

  it("keeps clear of the notch held sideways (#359)", () => {
    for (const page of [".app--controller", `.app:has(${playing})`]) {
      const padding = ruleIn(SIDEWAYS, page);
      expect(padding).toMatch(/padding-right: max\([\d.]+rem, env\(safe-area-inset-right\)\);/);
      expect(padding).toMatch(/padding-left: max\([\d.]+rem, env\(safe-area-inset-left\)\);/);
    }
  });
});

describe("the keys of a phone outside the hotseat controller (#347)", () => {
  const UPRIGHT = "@media (max-width: 600px) and (orientation: portrait)";
  const SIDEWAYS = "@media (orientation: landscape) and (max-height: 500px) and (min-width: 520px)";
  const BOTH = `@media (max-width: 600px) and (orientation: portrait),
  (orientation: landscape) and (max-height: 500px) and (min-width: 520px)`;

  it("answer in 44 px around the key, where the key itself is lower", () => {
    for (const key of [
      ".stepper .button",
      ".shop__items .button--small",
      ".players__player .button",
      ".home__games .button",
      ".lobby__top .view__back",
      ".view__back > .button"
    ]) {
      expect(ruleIn(BOTH, key), key).toMatch(/position: relative;/);
      const area = ruleIn(BOTH, `${key}::after`);
      expect(area, key).toMatch(/inset: calc\(50% - 1\.375rem\) min\(0px, 50% - 1\.375rem\);/);
      expect(area, key).toMatch(/content: "";/);
    }
    // The tips of the switches at the top of a page are in ::after
    expect(ruleIn(BOTH, ".app__header .button::before")).toMatch(/inset: calc\(50% - 1\.375rem\) /);
  });

  it("have their rows so far apart that no two areas overlap", () => {
    // A key of 28 px, and half of the gap at each side of it
    for (const row of [".settings .settings__page", ".settings__page > .stepper", ".lobby > .stepper"]) {
      expect(Number(/gap: ([\d.]+)rem;/.exec(ruleIn(BOTH, row))![1]), row).toBeGreaterThanOrEqual((44 - 28) / 16);
    }
    expect(ruleIn(SIDEWAYS, ".view:has(.settings__page) .settings__page")).toMatch(/gap: 1rem;/);
    // One's own team has no room around it there, between the way back and the tabs
    expect(ruleIn(SIDEWAYS, ".screen__controls > .stepper .button::after")).toMatch(/content: none;/);
  });

  it("are as high as a thumb needs where the page has the room: the tabs of the settings", () => {
    expect(ruleIn(UPRIGHT, ".settings__tab")).toMatch(/min-height: calc\(2\.75rem \+ 3px\);/);
    // Held sideways where the tabs are on one row
    const ONE_ROW = "@media (orientation: landscape) and (max-height: 500px) and (min-width: 800px)";
    expect(ruleIn(ONE_ROW, ".view:has(.settings__page) .settings__tab")).toMatch(
      /min-height: calc\(2\.75rem \+ 3px\);/
    );
  });

  it("are as high as a thumb needs in the panel of a round, but where it would scroll", () => {
    const bar = ".controller.online .bar";
    const upright = css.indexOf(`${bar} :is(.arms__button, .bar__aim > .button--small, .gear > .button) {`);
    expect(css.slice(upright, css.indexOf("}", upright))).toMatch(/min-height: 2\.75rem;/);
    expect(css).toContain(`${bar} :is(.bar__aim, .bar__aim > .gear) > .button--small {\n    min-height: 2.75rem;\n  }`);
    // 320x568 has no room for three higher rows, nor a lower one for a higher weapon over FIRE
    const LOW = "@media (max-width: 600px) and (max-height: 600px) and (orientation: portrait)";
    expect(ruleIn(LOW, `${bar} .guidance .weapon__select`)).toMatch(/--menu-height: 2\.25rem;/);
    const LOWER = "@media (max-width: 600px) and (max-height: 567px) and (orientation: portrait)";
    expect(ruleIn(LOWER, `${bar} .bar__aim .arms__button`)).toMatch(/min-height: 2\.25rem;/);
  });
});

describe("what covers something else (#348)", () => {
  it("is not the prompt of Auto Defense on a phone held upright: the turn tells one who waits the same", () => {
    const waits = ruleIn(
      "@media (max-width: 600px) and (orientation: portrait)",
      ".defense--field:not(.defense--mine)"
    );
    expect(waits).toMatch(/display: none;/);
  });

  it("is not a torn corner: it is at the right of a plate, and the keys of a page are at the left", () => {
    expect(rule(".torn")).toMatch(/right: 0;/);
    expect(css).not.toContain(".torn--");
  });
});

describe("a large phone held sideways (#366, #352)", () => {
  /** Where each rule of exactly this selector that sets the size of the text is, with its media query. */
  const sizes = (selector: string) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return [...css.matchAll(new RegExp(`^(@media [^{]+) \\{\\n {2}${escaped} \\{([^}]*font-size:[^}]*)\\}`, "gm"))];
  };

  it("keeps the text of the pages at 16 px in a low window, also in one wide enough for larger text", () => {
    const rules = sizes(":root");
    const wide = rules.filter((rule) => /^@media \(min-width: \d+px\)$/.test(rule[1]));
    expect(wide.map((rule) => rule[1])).toContain("@media (min-width: 900px)");
    const low = rules.filter((rule) => rule[1] === "@media (orientation: landscape) and (max-height: 500px)");
    expect(low).toHaveLength(1);
    expect(low[0][2]).toMatch(/font-size: 16px;/);
    // They are as specific as each other, so the last one that matches is the one that holds
    for (const rule of wide) expect(rule.index, rule[1]).toBeLessThan(low[0].index);
  });

  it("lets the text of a hotseat controller follow the height only in a window that is not low", () => {
    const rules = sizes(":root:has(.view.controller--playing)");
    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) expect(rule[1]).toContain("(min-height: 501px)");
  });
});

describe("the pages outside a round on a phone held sideways (#334, #363, #364, #359, #367)", () => {
  const LOW = "@media (max-height: 500px)";

  it("keeps every page clear of the notch at its side, with the padding of the app", () => {
    const app = ruleIn(LOW, ".app");
    expect(app).toMatch(/--side-left: max\(1rem, env\(safe-area-inset-left, 0px\)\);/);
    expect(app).toMatch(/--side-right: max\(1rem, env\(safe-area-inset-right, 0px\)\);/);
    expect(app.replace(/\s+/g, " ")).toMatch(
      /padding: max\([^;]*\) var\(--side-right\) max\([^;]*\) var\(--side-left\);/
    );
  });

  it("puts the menu of the front page in two columns, the ways to play beside the rest, so that it fits (#427)", () => {
    expect(ruleIn(LOW, ".home__menu")).toMatch(/grid-template-columns: 1fr 1fr;/);
    expect(ruleIn(LOW, ".home__text")).toMatch(/display: none;/);
  });

  it("gives What's new the height of the screen, and the list what its heading leaves", () => {
    const page = ruleIn(LOW, ".view.changelog");
    expect(page).toMatch(/[^-]height: 100%;/);
    expect(page).toMatch(/max-height: none;/);
    expect(rule(".changelog__list")).toMatch(/flex: 1;/);
  });

  it("writes why a game was not created in red, and in the place of the note where there is no room for both", () => {
    expect(rule(".setup__start .error")).toMatch(/color: var\(--error\);/);
    const sideways = "@media (orientation: landscape) and (max-height: 500px) and (min-width: 520px)";
    expect(ruleIn(sideways, ".view:has(.settings__page) .setup__start .note:has(+ .error)")).toMatch(/display: none;/);
  });

  it("has Online games tighter, so that Create a game is in sight", () => {
    expect(ruleIn(LOW, ".app--online .view.lobby")).toMatch(/padding: 0\.75rem 1rem;/);
    expect(ruleIn(LOW, ".app--online .lobby__create")).toMatch(/margin-top: 0\.5rem;/);
  });
});

describe("the layout of the pages", () => {
  it("writes the pages in Oxanium, with the font of the original behind it for the arrows it lacks", () => {
    const root = /:root \{[^}]*font-family: ([^;]*);/g;
    const families = [...css.matchAll(root)].map((match) => match[1]);
    // The rule of the look is the last one that sets the font of the root
    expect(families.at(-1)).toBe('"Oxanium", "IBM VGA", system-ui, sans-serif');
    // A line is as high as its letters, as with the font the layouts were measured with
    expect(css).toMatch(/:root \{[^}]*font-family: "Oxanium"[^}]*line-height: 1;/);
    // The medium weight is the regular one, and every file that is named is there
    const faces = [
      ...css.matchAll(
        /font-family: "Oxanium";\s*src: url\("\.\/(assets\/fonts\/[^"]+)"\)[^;]*;\s*font-weight: ([^;]+);/g
      )
    ];
    expect(faces.map((face) => `${face[1]} ${face[2]}`)).toEqual([
      "assets/fonts/oxanium-500.woff2 400 500",
      "assets/fonts/oxanium-500-ext.woff2 400 500",
      "assets/fonts/oxanium-700.woff2 600 700",
      "assets/fonts/oxanium-700-ext.woff2 600 700"
    ]);
    for (const face of faces) expect(() => readFileSync(resolve(process.cwd(), "client", face[1]))).not.toThrow();
  });

  it("places Ready of the shop for its ring without moving it, so it does not rise over Leave the game (#232)", () => {
    const ready = rule(":root .shop__ready");
    expect(ready).toMatch(/position: relative;/);
    // An older rule gives Ready an offset from below, for when it was sticky
    expect(css).toMatch(/^\.shop__ready \{[^}]*bottom: 0\.75rem;/m);
    expect(ready).toMatch(/bottom: auto;/);
  });

  it("gives the numbers of the bar a width of their own, with figures of one width", () => {
    const digits = rule(".bar__digits");
    expect(digits).toMatch(/display: inline-block;/);
    expect(digits).toMatch(/font-variant-numeric: tabular-nums;/);
    expect(digits).toMatch(/text-align: right;/);
    for (const places of [2, 3, 4]) expect(rule(`.bar__digits--${places}`)).toMatch(`min-width: ${places}ch;`);
    expect(rule(".bar__side")).toMatch(/white-space: pre;/);
  });

  it("lights Fire in the colour of firing of each look, and leaves it a key that is off while it cannot be pressed", () => {
    const fire = rule(":root :is(.button, .online .bar .button).fire:not(:disabled)");
    expect(fire).toMatch(/background: var\(--ui-fire\);/);
    expect(fire).toMatch(/color: var\(--ui-fire-text\);/);
    // The day look is a rule of the root of its own, among others; the night look is the root that says so
    for (const look of [":root \\{", ':root\\[data-theme="night"\\] \\{']) {
      for (const name of ["--ui-fire", "--ui-fire-down", "--ui-fire-text", "--ui-fire-edge", "--ui-fire-glow"]) {
        expect(css, `${look} ${name}`).toMatch(new RegExp(`^${look}[^}]*${name}: `, "m"));
      }
    }
  });

  it("makes the safety threshold as high as the keys beside it", () => {
    const threshold = rule(".gear__threshold output");
    expect(threshold).toMatch(/align-self: stretch;/);
    expect(threshold).toMatch(/display: inline-flex;/);
  });

  it("keeps the app as high as the window, so that the page itself never scrolls", () => {
    const app = rule(".app");
    expect(app).toMatch(/height: 100dvh;/);
    expect(app).toMatch(/min-height: 0;/);
  });

  it("scrolls what does not fit inside main, under the top bar", () => {
    const main = rule(".app > main");
    expect(main).toMatch(/flex: 1 1 auto;/);
    expect(main).toMatch(/min-height: 0;/);
    expect(main).toMatch(/overflow-y: auto;/);
    expect(rule(".app > :not(main)")).toMatch(/flex: none;/);
  });

  it("lays the front page out in a column, so that it is never wider than the window (#195)", () => {
    expect(rule(".app--home main")).toMatch(/flex-direction: column;/);
  });

  it("keeps the computers of single player in one column under the menu of all of them", () => {
    expect(rule(".settings__page .solo__kinds")).toMatch(/flex-wrap: nowrap;/);
    expect(rule(".settings__page .solo__kind--all")).toMatch(/flex-basis: auto;/);
  });

  it("grows the pages above 2400 px by whole pixels of the font, never past the height of the window (#199)", () => {
    expect(css).toMatch(
      /@media \(min-width: 2400px\) \{\s*:root \{\s*font-size: 32px;[^}]*font-size: max\(32px, round\(down, min\(100vw \/ 75, 100vh \/ 42\), 16px\)\);/
    );
    expect(css).toMatch(
      /@media \(min-width: 2400px\) and \(min-height: 501px\) \{\s*:root:has\(\.play--playing\) \{\s*font-size: max\(clamp\(10px, 100vw \/ 90, 32px\), round\(down, min\(100vw \/ 90, 100vh \/ 50\), 16px\)\);/
    );
  });

  it("fits the settings to the window only from 900 px up: on a phone they scroll with the page (#196)", () => {
    // The rule that makes the page of settings a box of the height that is left, scrolling inside itself
    const fit = /@media ([^{]*) \{\s*\.app > main:has\(\.settings__page\),/.exec(css);
    expect(fit).not.toBeNull();
    expect(fit![1]).toBe("(min-width: 900px) and (min-height: 34rem)");
    expect(rule(".settings__page")).not.toMatch(/overflow/);
  });

  it("lets a long name in the bar of a round give way, so that the turn never covers Max (#197)", () => {
    const name = rule(".online .bar__name");
    expect(name).toMatch(/display: block;/);
    expect(name).toMatch(/min-width: 0;/);
    expect(name).toMatch(/overflow: hidden;/);
    expect(name).toMatch(/text-overflow: ellipsis;/);
    expect(rule(".online .bar__max")).toMatch(/flex: none;/);
  });

  it("goes on to a second row in the bar of a round where the room ends, and never cuts the clock of the turn (#321)", () => {
    // The rules of a wide window, which a phone held sideways does not have
    const wide =
      /@media \(min-width: 900px\) and \(min-height: 501px\) \{\s*:root:has\(\.play--playing\) \{[\s\S]*?\n\}/.exec(
        css
      )?.[0];
    expect(wide).toMatch(/\.play--playing \.bar \{\s*flex-wrap: wrap;[^}]*align-content: center;/);
    expect(css).not.toMatch(/\.bar \{[^}]*flex-wrap: nowrap;/);
    // The same room on everyone's turn, so that the bar does not change its rows as the turn passes on
    const turn = /\.play--playing \.bar > \.bar__turn \{([^}]*)\}/.exec(wide!)![1];
    expect(turn).toMatch(/flex: 1 1 [\d.]+rem;/);
    // And no more than "Your turn · 45" needs, which is 6.4rem and its padding. It asked for 10.5rem, and the buttons at
    // the end went alone to a second row with a Heavy Shield up, under a turn with room to spare
    const asked = Number(/flex: 1 1 ([\d.]+)rem;/.exec(turn)![1]);
    const padding = Number(/padding-inline: ([\d.]+)rem;/.exec(turn)![1]);
    expect(asked).toBeGreaterThanOrEqual(6.4 + 2 * padding);
    expect(asked).toBeLessThanOrEqual(7.5);
    expect(turn).toMatch(/display: flex;/);
    expect(rule(".bar__turn-text")).toMatch(/min-width: 0;[^}]*text-overflow: ellipsis;/);
    expect(rule(".bar__turn-clock")).toMatch(/flex: none;/);
  });

  it("keeps the column of the tank narrow until the settings beside it have their tabs on one row (1830 px)", () => {
    expect(css).toMatch(
      /@media \(min-width: 1200px\) and \(max-width: 1829px\) and \(min-height: 34rem\) \{\s*\.view \.home__online:has\(\.setup__choices\) \{\s*grid-template-columns: minmax\(0, 21rem\)/
    );
  });

  it("sets the capitals of Oxanium in the middle of a line, as high as before, so that keys look centred", () => {
    const faces = [...css.matchAll(/font-family: "Oxanium";[^}]*\}/g)].map((face) => face[0]);
    expect(faces).toHaveLength(4);
    for (const face of faces) {
      expect(face).toContain("ascent-override: 84.5%;");
      expect(face).toContain("descent-override: 15.5%;");
    }
  });

  it("lifts a key that shows its tip over the field that comes after the bar", () => {
    expect(rule(".button[data-tip]:is(:hover, :focus-visible)")).toContain("z-index: 31;");
  });

  it("never lets a dialog be higher than the window, whatever its size: it scrolls inside itself", () => {
    expect(rule(".ask__plate")).toMatch(/max-height: 100%;\s*overflow-y: auto;/);
  });

  it("opens a dialog over the key that opened it, which is still lifted for its tip (#342)", () => {
    const layer = (selector: string) => Number(/z-index: (\d+);/.exec(rule(selector))![1]);
    expect(layer(".ask")).toBeGreaterThan(layer(".button[data-tip]:is(:hover, :focus-visible)"));
  });

  it("keeps Close of the Inventory and of the System menu in sight where they scroll (#367)", () => {
    const SCROLLS = "@media (max-width: 600px) and (orientation: portrait), (max-height: 730px)";
    const answers = ruleIn(SCROLLS, ".gear__list + .ask__answers");
    expect(answers).toMatch(/position: sticky;/);
    expect(answers).toMatch(/bottom: 0;/);
    // On a face of its own: the list goes under it
    expect(answers).toMatch(/background: var\(--ui-face-flat\);/);
    // At the very edge of the plate, which a padding under it would lift it from
    expect(ruleIn(SCROLLS, ".ask__plate:has(> .gear__list)")).toMatch(/padding-bottom: 0;/);
    expect(ruleIn("@media (max-height: 480px)", ".ask__plate:has(> .gear__list)")).not.toMatch(/padding-bottom/);
  });

  it("gives the keys of a dialog their own padding, not that of the small keys of the bar it is in (#348)", () => {
    const PANEL = /@media [^{]*\{\s*\.controller\.online \.bar \{\s*display: grid;[\s\S]*?\n\}\n/.exec(css)![0];
    const small = [...PANEL.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(
      (match) => /\.bar__tools [^,{]*\.button/.test(match[1]) && /padding/.test(match[2])
    );
    expect(small).toHaveLength(1);
    expect(small[0][1]).toContain(".controller.online .bar__tools .button:not(:where(.ask *))");
  });

  it("opens the chosen tab into its page, over the line at the top of it", () => {
    expect(css).toMatch(/:root :is\(\.settings__tab, \.shop__tab\) \{\s*margin-bottom: -3px;/);
    expect(css).toMatch(/:root :is\(\.settings__tab--chosen, \.shop__tab--chosen\) \{\s*z-index: 1;/);
  });

  it("gives the switches at the top of a page 2 px more above and below their words", () => {
    expect(rule(".app__sound .button,\n.app__full,\n.app__theme")).toMatch(
      /padding-top: calc\(0\.25rem \+ 2px\);\s*padding-bottom: calc\(0\.25rem \+ 2px\);/
    );
  });

  it("centres the front page only where it fits, so that its top can always be scrolled to", () => {
    expect(rule(".home")).toMatch(/justify-content: safe center;/);
  });

  it("fills a TV with the field, and writes the turn over its top left, clear of the wind at the top right (#248)", () => {
    const cast = rule(".game.big-screen.game--cast");
    expect(cast).toMatch(/gap: 0;/);
    expect(cast).toMatch(/padding-bottom: 0;/);
    const bar = rule(".game--cast .game__bar");
    expect(bar).toMatch(/position: absolute;/);
    expect(bar).toMatch(/left: 0;/);
    expect(bar).not.toMatch(/right:/);
  });

  it("gives the big screen in a round one row of switches under the field, with the turn on it (#255)", () => {
    // The page header is gone, its switches with it: not twice on screen, and none hidden behind the field
    expect(rule(".app:has(.game.big-screen) .app__header")).toMatch(/display: none;/);
    // The field and the bar are a column that fills the window: the field takes what the bar leaves
    const game = rule(".game.big-screen");
    expect(game).toMatch(/position: fixed;/);
    expect(game).toMatch(/inset: 0;/);
    expect(game).toMatch(/flex-direction: column;/);
    const field = rule(".game.big-screen .field--boxed");
    expect(field).toMatch(/flex: 1 1 0;/);
    expect(field).toMatch(/min-height: 0;/);
    expect(field).toMatch(/aspect-ratio: auto;/);
    // The turn is in the bar, not laid over the top of the window where the header was
    const turn = rule(".game__turn");
    expect(turn).not.toMatch(/position: fixed;/);
    expect(turn).toMatch(/margin: 0 0 0 auto;/);
    const bar = rule(".game__bar");
    expect(bar).toMatch(/display: flex;/);
    // As high as the turn also while there is none, so that the field keeps its size
    expect(bar).toMatch(/min-height: calc\(2\.3rem \+ 4px\);/);
  });

  it("writes the result of a round on the phone in a sunken box of the look, not a brown one of its own", () => {
    expect(rule(".controller__result")).not.toMatch(/background/);
    const wells = /:root\n {2}:is\(\n([^)]*)\),\n:root :is\(\.stepper/.exec(css);
    expect(wells?.[1]).toContain(".controller__result,");
  });

  it("writes the clock of the turn and the prompt of Auto Defense in the colour of their own face, not of the plate (#323)", () => {
    const style = document.createElement("style");
    style.textContent = css;
    document.head.append(style);
    onTestFinished(() => {
      style.remove();
      document.body.replaceChildren();
      delete document.documentElement.dataset.theme;
    });
    // As in a round: the inventory is a plate in a view, and the list of the weapons is in the view itself
    document.body.innerHTML = `
      <section class="view">
        <div class="ask__plate">
          <p>A question</p>
          <p class="clock">Your turn</p>
          <p class="clock clock--hurry">Hurry!</p>
          <div class="defense defense--inventory defense--mine">
            <p class="defense__title">Auto Defense</p>
            <p class="defense__text">Raise your shields now.</p>
          </div>
        </div>
        <div class="arms__list">
          <p class="clock">Your turn</p>
          <p class="clock clock--hurry">Hurry!</p>
        </div>
      </section>`;
    const color = (selector: string) => getComputedStyle(document.querySelector(selector)!).color;
    const looks = [
      { theme: "day", dim: "rgb(62, 66, 74)", turn: "rgb(255, 255, 255)" },
      { theme: "night", dim: "rgb(179, 183, 198)", turn: "rgb(26, 15, 8)" }
    ];
    for (const { theme, dim, turn } of looks) {
      document.documentElement.dataset.theme = theme;
      expect(color(".ask__plate > p:not(.clock)"), theme).toBe(dim);
      for (const list of [".ask__plate", ".arms__list"]) {
        expect(color(`${list} .clock:not(.clock--hurry)`), `${theme} ${list}`).toBe(turn);
        expect(color(`${list} .clock--hurry`), `${theme} ${list}`).toBe("rgb(255, 255, 255)");
      }
      expect(color(".defense__title"), theme).toBe("rgb(16, 16, 24)");
      expect(color(".defense__text"), theme).toBe("rgb(16, 16, 24)");
    }
  });
});

describe("the front page on a computer", () => {
  // Measured in a browser: the page is about 52rem tall, and about 40rem with the menu in two columns
  const LOW = "(min-width: 900px) and (min-height: 501px) and (max-height: 800px)";

  it("is sized by the height of the window too, so that Join with a code is in sight without scrolling", () => {
    for (const width of [900, 1600, 2400]) {
      const size = ruleIn(`@media (min-width: ${width}px) and (min-height: 501px)`, ":root:has(.home)");
      const [, vh] = /font-size: min\(.*, ([\d.]+)vh\);/.exec(size)!;
      expect(52 * Number(vh), `${width}`).toBeLessThanOrEqual(100);
    }
    const [, vh] = /font-size: max\(14px, min\(20px, ([\d.]+)vh\)\);/.exec(
      ruleIn(`@media ${LOW}`, ":root:has(.home)")
    )!;
    expect(40 * Number(vh)).toBeLessThanOrEqual(100);
  });

  it("has its menu in two columns in a low window, as on a phone held sideways", () => {
    expect(ruleIn(`@media ${LOW}`, ".home__menu")).toMatch(/grid-template-columns: 1fr 1fr;/);
  });

  it("has the two columns equally high, with entries of one height in each", () => {
    expect(ruleIn(`@media ${LOW}`, ".home__menu")).toMatch(/align-items: stretch;/);
    expect(ruleIn(`@media ${LOW}`, ".home__group")).toMatch(/grid-auto-rows: 1fr;/);
  });
});

describe("the top of the pages in the application for Windows and Mac", () => {
  const MENU = ".app--desktop:is(.app--menu, :has(.setup__start), :has(.view.tutorial))";

  it("uses the home menu Settings entry and has Full screen in the bottom right corner", () => {
    expect(rule(".app--desktop.app--home .app__sound")).toMatch(/display: none;/);
    const full = ruleIn("@media (min-width: 900px) and (min-height: 501px)", `${MENU} .app__full`);
    expect(full).toMatch(/position: fixed;/);
    expect(full).toMatch(/right: [\d.]+rem;\s*bottom: [\d.]+rem;/);
  });
});

describe("the bar of a round on a wide window (#471)", () => {
  const WIDE = "@media (min-width: 900px) and (min-height: 501px)";

  it("has the icons of the fuel and the shield in place of their words, and a phone keeps the words", () => {
    expect(ruleIn(WIDE, ".online .bar .bar__word")).toMatch(/display: none;/);
    expect(ruleIn(WIDE, ".online .bar .bar__value > .icon")).toMatch(/display: block;/);
    // Everywhere else, the controller of a hotseat game too, only the word
    expect(rule(".bar__value > .icon")).toMatch(/display: none;/);
  });

  it("lets the name and the weapon give way when the row is full, and grow to their whole length while it is not", () => {
    for (const selector of [".online .bar > .bar__status", ".online .bar .arms"]) {
      const declarations = ruleIn(WIDE, selector);
      // They take what is left of the row before the turn does, which grows by 1
      expect(declarations, selector).toMatch(/flex: 100 1 6rem;/);
      expect(declarations, selector).toMatch(/max-width: max-content;/);
    }
    expect(ruleIn(WIDE, ".online .bar .arms")).toMatch(/min-width: 0;/);
    // The name of the weapon is cut with an ellipsis inside its button, which may now be narrower than it
    expect(ruleIn(WIDE, ".online .bar .arms__button")).toMatch(/max-width: 100%;/);
  });

  it("takes the same room whether a guidance system and its target are chosen or not, so that the field stays", () => {
    expect(rule(".guidance__room")).toMatch(/display: none;/);
    // The menu of the target and the room that is kept for it are as wide
    for (const selector of [".online .bar .guidance > .weapon", ".online .bar .guidance__room"])
      expect(ruleIn(WIDE, selector), selector).toMatch(/flex: 1 1 0;/);
    // One line, whatever is chosen
    expect(ruleIn(WIDE, ".online .bar .guidance .weapon__select")).toMatch(/white-space: nowrap;/);
    // "Choose a target" is no wider than "Fire"
    expect(ruleIn(WIDE, ".online .bar .fire")).toMatch(/width: 6rem;/);
    expect(ruleIn(WIDE, ".online .bar .fire__label--long")).toMatch(/white-space: normal;/);
  });

  it("still wraps rather than putting anything past the edge (#321), and then has the name and the weapon whole", () => {
    expect(ruleIn(WIDE, ".play--playing .bar")).toMatch(/flex-wrap: wrap;/);
    // useBarWraps marks the bar that takes a second row even with the two cut short
    expect(ruleIn(WIDE, ".online .bar[data-wraps] > .bar__status")).toMatch(/flex: none;/);
    expect(ruleIn(WIDE, ".online .bar[data-wraps] .arms")).toMatch(/flex: none;/);
  });
});
