import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { textSource } from "./plugin";
import { parseRoute } from "../routes";

// The tests are run from the root of the repository
const PAGES = resolve(process.cwd(), "site/src/content/pages");
const names = readdirSync(PAGES).map((file) => basename(file, ".md"));
const parse = (name: string) => {
  const { title, html } = textSource(readFileSync(resolve(PAGES, `${name}.md`), "utf8"));
  return { title, page: new DOMParser().parseFromString(html, "text/html") };
};

/**
 * The text of the site as it is written. What the build makes of it is checked by site/check.mjs, as the tests are run
 * without the packages of the site.
 */
describe("the pages of text of the site", () => {
  it("reads the head of a page in both kinds of quotes", () => {
    const page = (lead: string) => textSource(`---\ntitle: "A \\"name\\""\nlead: ${lead}\n---\n\n## A *part*\n`);
    expect(page('"One."')).toEqual({ title: 'A "name"', html: "<p>One.</p>\n<h2>A <em>part</em></h2>\n" });
    expect(page(`'It''s "one".'`).html).toContain(`<p>It's "one".</p>`);
    expect(() => page("bare")).toThrow("lead");
  });

  it.each(names)("%s has a title, and headings only under it", (name) => {
    const { title, page } = parse(name);
    expect(title).toBeTruthy();
    expect(page.querySelector("h1")).toBeNull();
    expect(page.body.textContent!.trim().length).toBeGreaterThan(200);
  });

  it.each(names)("%s links to pages and views that exist, by paths that work in the previews too", (name) => {
    for (const link of parse(name).page.querySelectorAll("a")) {
      const href = link.getAttribute("href")!;
      if (href.startsWith("https://") || href === "mailto:contact@scorch.mobile") continue;
      const [, target, hash] = /^\.\.\/([a-z-]+)\/(#.*)?$/.exec(href) ?? [];
      expect(["play", ...names], href).toContain(target);
      if (target === "play" && hash) expect(parseRoute(hash).view, href).not.toBe("home");
    }
  });

  it.each(names)("%s has its pictures, each told in words", (name) => {
    for (const picture of parse(name).page.querySelectorAll("img")) {
      expect(existsSync(resolve(PAGES, picture.getAttribute("src")!)), picture.src).toBe(true);
      expect(picture.alt).toBeTruthy();
    }
  });

  it("tell in the privacy policy about the counting, the ads, the reports of errors, the device and whom to write to", () => {
    const { page } = parse("privacy");
    expect([...page.querySelectorAll("h2")].map((each) => each.textContent)).toEqual([
      "Analytics",
      "Ads",
      "Errors",
      "The application for Windows and Mac",
      "On this device",
      "Contact"
    ]);
    for (const word of ["Umami", "Google AdSense", "Sentry", "Privacy choices", "contact@scorch.mobile"])
      expect(page.body.textContent).toContain(word);
  });
});
