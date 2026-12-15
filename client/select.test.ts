import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { menuLabels } from "./components/menuLabels";

// The menus are measured in a browser (see the pull request of #288): what is pinned here is what they rest on, which
// a later rule of a face or a padding could undo by the way.
const css = readFileSync(resolve(process.cwd(), "client", "index.css"), "utf8");

/** The declarations of the first rule with exactly this selector, at this indent. */
function rule(selector: string, indent = "") {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`^${indent}${escaped} \\{([^}]*)\\}`, "m").exec(css);
  expect(match, selector).not.toBeNull();
  return match![1];
}

/** The rules where the browser lets its menus be styled. */
function customizable() {
  const start = css.indexOf("@supports (appearance: base-select) {");
  expect(start).toBeGreaterThan(-1);
  const end = css.indexOf("\n}\n", start);
  return css.slice(start, end);
}

describe("the menus (#288)", () => {
  it("draws a solid arrow of its own, in the colour of the text, with room between it and the edge", () => {
    // One wedge of a cone, pointing down from the middle of the bottom of a box 0.8 wide and 0.5 high
    const angle = (Math.atan(0.4 / 0.5) * 180) / Math.PI;
    expect(css).toMatch(
      `--select-arrow: conic-gradient(from -${angle.toFixed(2)}deg at 50% 100%, currentColor ${(2 * angle).toFixed(2)}deg, transparent ${(2 * angle).toFixed(2)}deg);`
    );
    const select = rule(":root select");
    expect(select).toMatch(/appearance: none;/);
    // The room of the arrow wins over the paddings that the rules of each menu give
    expect(select).toMatch(/padding-inline-end: 2\.1em !important;/);
    expect(select).toMatch(/background-image: var\(--select-arrow\), var\(--select-face, none\) !important;/);
    // The arrow ends before the room does: 0.75em from the edge and 0.8em wide, in 2.1em
    expect(select).toMatch(/background-position:\s*right 0\.75em center,\s*0 0 !important;/);
    expect(select).toMatch(/background-size:\s*0\.8em 0\.5em,\s*100% 100% !important;/);
    expect(select).toMatch(/background-repeat: no-repeat !important;/);
  });

  it("gives the weapon, which opens a list of its own, the same arrow", () => {
    const arrow = rule(".arms__arrow");
    expect(arrow).toMatch(/background: var\(--select-arrow\);/);
    expect(arrow).toMatch(/width: 0\.8em;/);
    expect(arrow).toMatch(/height: 0\.5em;/);
  });

  it("keeps the menus of Reassign Players sunken boxes, though the System menu is in the bar", () => {
    const menu = rule(":root .online .bar .reassign__tank .weapon__select");
    expect(menu).toMatch(/background-color: var\(--ui-well\);/);
    expect(menu).toMatch(/color: var\(--ui-well-text\);/);
  });

  it("keeps the face of a key of the phone under the arrow", () => {
    expect(css).toMatch(
      /:root \.controller\.online \.bar \.guidance \.weapon__select \{\s*--select-face: var\(--ui-key\);/
    );
    // That is the face the key has
    expect(css).toMatch(
      /:root \.controller\.online \.bar :is\(\.arms__button, \.guidance \.weapon__select\) \{[^}]*background: var\(--ui-key\);/
    );
  });

  it("drops the list down below the menu where the browser lets it be styled, and opens it above only for want of room", () => {
    const rules = customizable();
    expect(rules).toMatch(/^ {2}:root select \{\s*appearance: base-select;/m);
    expect(rules).toMatch(/^ {2}:root select::picker-icon \{\s*display: none;/m);
    const picker = /^ {2}:root select::picker\(select\) \{([^}]*)\}/m.exec(rules)?.[1] ?? "";
    expect(picker).toMatch(/appearance: base-select;/);
    // The browser would open it on whichever side has the more room: below is tried first, also made short
    expect(picker).toMatch(/position-try-order: normal;/);
    expect(picker).toMatch(/position-try-fallbacks:\s*--select-below-short,\s*flip-block,\s*--select-above-short;/);
    expect(rules).toMatch(
      /@position-try --select-below-short \{\s*position-area: block-end span-inline-end;\s*min-height: 6\.5rem;\s*max-height: calc\(100% - 4px\);/
    );
    expect(rules).toMatch(
      /@position-try --select-above-short \{\s*position-area: block-start span-inline-end;\s*max-height: calc\(100% - 4px\);/
    );
    // The face of the look, by day and by night, as the list of the weapons has
    expect(picker).toMatch(/background: var\(--ui-face\);/);
    expect(picker).toMatch(/color: var\(--ui-text\);/);
    expect(rules).toMatch(/option::checkmark \{[^}]*color: var\(--ui-accent\);[^}]*content: "▸";/);
    expect(rules).toMatch(/option:checked \{[^}]*background: var\(--ui-row\);/);
    expect(rules).toMatch(/option:is\(:hover, :focus-visible\) \{[^}]*background: var\(--ui-row-hover\);/);
  });

  it("keeps such a menu as wide as its widest choice, so that what is beside it does not move", () => {
    const rules = customizable();
    const sizer = /^ {2}:root select\[data-labels\]::before \{([^}]*)\}/m.exec(rules)?.[1] ?? "";
    expect(sizer).toMatch(/content: attr\(data-labels\);/);
    expect(sizer).toMatch(/white-space: pre;/);
    expect(sizer).toMatch(/height: 0;/);
    expect(sizer).toMatch(/visibility: hidden;/);
    // The choice is in the middle of a menu that is higher than it, as that of the guidance on a phone is (#324)
    expect(rules).toMatch(
      /^ {2}:root select\[data-labels\] \{\s*flex-direction: column;\s*justify-content: center;\s*row-gap: 0;/m
    );
    expect(menuLabels(["None", "Heat Guidance × 2"])).toBe("None\nHeat Guidance × 2");
  });
});
