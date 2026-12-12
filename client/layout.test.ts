import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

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

describe("the layout of the pages", () => {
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

  it("fits the settings to the window only from 900 px up: on a phone they scroll with the page (#196)", () => {
    // The rule that makes the page of settings a box of the height that is left, scrolling inside itself
    const fit = /@media ([^{]*) \{\s*\.app > main:has\(\.settings__page\),/.exec(css);
    expect(fit).not.toBeNull();
    expect(fit![1]).toBe("(min-width: 900px) and (min-height: 34rem)");
    expect(rule(".settings__page")).not.toMatch(/overflow/);
  });

  it("centres the front page only where it fits, so that its top can always be scrolled to", () => {
    expect(rule(".home")).toMatch(/justify-content: safe center;/);
  });
});
