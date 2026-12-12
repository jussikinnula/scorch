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

  it("keeps Ready on the right of the shop, with the shields of Auto Defense wrapping beside it", () => {
    expect(rule(".shop__foot")).not.toMatch(/flex-wrap: wrap;/);
    expect(rule(".shop__choices")).toMatch(/flex-wrap: wrap;/);
    expect(rule(".shop__foot .shop__defense")).toMatch(/min-width: 0;/);
    expect(rule(".shop__foot .shop__ready")).toMatch(/flex: 1 0 14rem;/);
    // In a wide row the shields start at the same place on every row, right of the words; in a narrower one
    // they wrap from the left edge
    expect(rule(".shop__foot .shop__defense > .weapon__label")).toMatch(/flex: none;/);
    expect(css).toMatch(/@container shop-foot \(max-width: 50rem\) \{[^@]*\.shop__choices \{\s*display: contents;/);
  });

  it("centres the front page only where it fits, so that its top can always be scrolled to", () => {
    expect(rule(".home")).toMatch(/justify-content: safe center;/);
  });
});
