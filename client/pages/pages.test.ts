import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { NO_ADS } from "../ads/config";
import { ITEMS } from "../../shared/economy";
import { formatMoney } from "../money";
import { parseChangelog } from "../releases";
import { pageUrl } from "../routes";
import { arsenalOf, PageOptions, releasesOf, renderPage } from "./render";
import { addressOf, LINKED_PAGES, OTHER_PATHS, PAGES, SITE, sitemap } from "./site";

// The tests are run from the root of the repository
const CLIENT = resolve(process.cwd(), "client");
const source = (path: string) => readFileSync(resolve(CLIENT, path, "index.html"), "utf8");
const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");

const RELEASES = [
  { version: "1.1.0", date: "2026-12-04", groups: [{ title: "Added", items: ["A page <for> all"] }] },
  { version: "1.0.0", date: "2026-11-27", groups: [{ title: "Fixed", items: ["A bug"] }] }
];
const PLAIN: PageOptions = { ads: NO_ADS, umamiWebsiteId: "", releases: RELEASES };
/** As the build writes the pages: with the releases of the changelog itself. */
const BUILD: PageOptions = {
  ...PLAIN,
  releases: parseChangelog(readFileSync(resolve(process.cwd(), "CHANGELOG.md"), "utf8"))
};
const page = (path: string, options = PLAIN) =>
  parse(
    renderPage(
      source(path),
      PAGES.find((each) => each.path === path)!,
      options
    )
  );

describe("the pages of text beside the game", () => {
  afterEach(() => document.querySelectorAll("base").forEach((base) => base.remove()));

  it.each(PAGES.map((each) => each.path))("%s tells what it is, and has something to read", (path) => {
    const built = page(path, BUILD);
    expect(built.title).toMatch(/ – Scorch$/);
    expect(built.querySelector('meta[name="description"]')?.getAttribute("content")?.length).toBeGreaterThan(80);
    expect(built.querySelectorAll("h1")).toHaveLength(1);
    expect(built.querySelectorAll("main h2").length).toBeGreaterThan(2);
    // A page of a few lines is what a search engine calls thin content
    expect(built.querySelector("main")!.textContent!.split(/\s+/).length).toBeGreaterThan(400);
    expect(built.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(`${SITE}${path}/`);
    // Whose the site is in AdSense, as the game tells it
    expect(built.querySelector('meta[name="google-adsense-account"]')?.getAttribute("content")).toBe(
      parse(readFileSync(resolve(CLIENT, "index.html"), "utf8"))
        .querySelector('meta[name="google-adsense-account"]')
        ?.getAttribute("content")
    );
  });

  it.each(PAGES.map((each) => each.path))("%s has every mark filled, and links to the others and the game", (path) => {
    const html = renderPage(
      source(path),
      PAGES.find((each) => each.path === path)!,
      PLAIN
    );
    expect(html).not.toContain("<!--page:");
    const built = parse(html);
    const links = [...built.querySelectorAll(".site nav a")];
    expect(links.map((link) => link.getAttribute("href"))).toEqual(LINKED_PAGES.map((each) => `../${each.path}/`));
    const current = links.filter((link) => link.hasAttribute("aria-current")).map((link) => link.getAttribute("href"));
    expect(current).toEqual(LINKED_PAGES.some((each) => each.path === path) ? [`../${path}/`] : []);
    expect(built.querySelector(".site__play")?.getAttribute("href")).toBe("../");
    expect(built.querySelector('.site-foot a[href="../privacy/"]')).not.toBeNull();
  });

  it.each(PAGES.map((each) => each.path))("%s works at the root of the site and in the previews", (path) => {
    // Its own paths are relative, so that /pr-N/<page>/ finds the game, the other pages and the pictures of the preview
    const built = parse(source(path));
    for (const link of built.querySelectorAll("link[href]")) expect(link.getAttribute("href")).toMatch(/^\.\.\//);
    for (const picture of built.querySelectorAll("img")) {
      expect(picture.getAttribute("src")).toMatch(/^\.\.\//);
      expect(existsSync(resolve(CLIENT, path, picture.getAttribute("src")!)), picture.getAttribute("src")!).toBe(true);
      expect(picture.getAttribute("alt")).toBeTruthy();
      // With its size, the text does not jump when the picture loads
      expect(Number(picture.getAttribute("width"))).toBeGreaterThan(0);
      expect(Number(picture.getAttribute("height"))).toBeGreaterThan(0);
    }
    for (const link of built.querySelectorAll("main a[href]")) {
      const href = link.getAttribute("href")!;
      if (href.startsWith("https://")) continue;
      expect(href).toMatch(/^\.\.\/([a-z-]+\/)?$/);
      const target = href.slice(3, -1);
      if (target) expect([...PAGES.map((each) => each.path), "privacy"]).toContain(target);
    }
  });

  it("has no scripts in a build without ads and counting", () => {
    for (const each of PAGES) expect(page(each.path).querySelectorAll("script, ins")).toHaveLength(0);
  });

  it("has an ad under its text and the script of the ads, in a build that shows them", () => {
    const ads = { client: "ca-pub-1", slot: "42", interstitials: false };
    const built = page("history", { ...PLAIN, ads });
    const script = built.querySelector<HTMLScriptElement>("head script[src]");
    expect(script?.getAttribute("src")).toBe(
      "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1"
    );
    expect(script?.async).toBe(true);
    const unit = built.querySelector("ins.adsbygoogle");
    expect(unit?.getAttribute("data-ad-client")).toBe("ca-pub-1");
    expect(unit?.getAttribute("data-ad-slot")).toBe("42");
    // Under the text, never inside it
    expect(unit?.closest("main")).toBeNull();
    expect(built.querySelectorAll("ins.adsbygoogle")).toHaveLength(1);
    // Without a unit for the banners, only the script, which brings the consent message
    const bare = page("history", { ...PLAIN, ads: { ...ads, slot: "" } });
    expect(bare.querySelectorAll("ins")).toHaveLength(0);
    expect(bare.querySelectorAll("head script[src]")).toHaveLength(1);
  });

  it("is counted by itself, in a build that counts", () => {
    const script = page("weapons", { ...PLAIN, umamiWebsiteId: "site-1" }).querySelector("head script[src]");
    expect(script?.getAttribute("src")).toBe("https://cloud.umami.is/script.js");
    expect(script?.getAttribute("data-website-id")).toBe("site-1");
  });

  it("refuses a mark it does not know, so that none is published as it is", () => {
    expect(() => renderPage("<!--page:nothing-->", PAGES[0], PLAIN)).toThrow(/nothing/);
  });

  it("tells every weapon and accessory, with the numbers of the game", () => {
    const built = parse(arsenalOf());
    expect([...built.querySelectorAll("article")].map((item) => item.id).sort()).toEqual(
      ITEMS.map((item) => item.id).sort()
    );
    for (const item of ITEMS) {
      const entry = built.getElementById(item.id)!;
      expect(entry.querySelector("h3")?.textContent).toBe(item.name);
      expect(entry.querySelector(".summary")?.textContent).toBeTruthy();
      if (Number.isFinite(item.bundle)) expect(entry.textContent).toContain(formatMoney(item.price));
    }
    // The list of the groups leads to each of them
    for (const link of built.querySelectorAll(".index a")) {
      expect(built.querySelector(`section${link.getAttribute("href")}`)).not.toBeNull();
    }
    expect(page("weapons").querySelectorAll("article")).toHaveLength(ITEMS.length);
  });

  it("tells the releases of the changelog, the newest first", () => {
    const built = parse(releasesOf(RELEASES));
    expect([...built.querySelectorAll("h2")].map((heading) => heading.textContent)).toEqual([
      "1.1.0 2026-12-04",
      "1.0.0 2026-11-27"
    ]);
    expect(built.querySelector("time")?.getAttribute("datetime")).toBe("2026-12-04");
    expect([...built.querySelectorAll("li")].map((item) => item.textContent)).toEqual(["A page <for> all", "A bug"]);
    expect(page("whats-new").querySelector(".lead")?.textContent?.replace(/\s+/g, " ")).toContain("version 1.1.0.");
  });

  it("is listed in the sitemap, which robots.txt points to", () => {
    const map = sitemap("2026-12-04");
    const addresses = [...map.matchAll(/<loc>(.*)<\/loc>/g)].map((match) => match[1]);
    expect(addresses).toEqual([SITE, ...LINKED_PAGES.map((each) => `${SITE}${each.path}/`), `${SITE}privacy/`]);
    expect(map.match(/<lastmod>2026-12-04<\/lastmod>/g)).toHaveLength(addresses.length);
    // What the sitemap lists is there
    for (const path of [...OTHER_PATHS, ...LINKED_PAGES.map((each) => each.path)]) {
      expect(existsSync(resolve(CLIENT, path, "index.html")), path).toBe(true);
      expect(addresses).toContain(addressOf(path));
    }
    const robots = readFileSync(resolve(CLIENT, "public", "robots.txt"), "utf8");
    expect(robots).toContain(`Sitemap: ${SITE}sitemap.xml`);
    expect(robots).toMatch(/^User-agent: \*$/m);
    expect(robots).not.toMatch(/^Disallow: \/$/m);
  });

  it("is found from the game: the front page links to the pages, also without scripts", () => {
    const base = document.createElement("base");
    base.href = "https://scorch.mobile/pr-12/";
    document.head.appendChild(base);
    expect(pageUrl("how-to-play")).toBe("https://scorch.mobile/pr-12/how-to-play/");
    base.href = SITE;
    expect(pageUrl("history")).toBe(`${SITE}history/`);

    const front = parse(readFileSync(resolve(CLIENT, "index.html"), "utf8"));
    expect(front.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(SITE);
    const without = parse(front.querySelector("noscript")!.innerHTML);
    expect([...without.querySelectorAll("a")].map((link) => link.getAttribute("href"))).toEqual([
      ...LINKED_PAGES.map((each) => `./${each.path}/`),
      "./privacy/"
    ]);
  });

  it("tells the version beside each download", () => {
    const downloads = [...page("download").querySelectorAll('main li:has(a[href*="/releases/latest/download/"])')];
    expect(downloads).toHaveLength(3);
    for (const download of downloads) expect(download.textContent?.replace(/\s+/g, " ")).toContain("version 1.1.0");
  });

  it("does not tell of a hidden page, which search engines are asked to leave out", () => {
    const hidden = { path: "history", name: "History", hidden: true };
    const robots = (each: typeof hidden) =>
      parse(renderPage(source("history"), each, PLAIN))
        .querySelector('meta[name="robots"]')
        ?.getAttribute("content");
    expect(robots(hidden)).toBe("noindex");
    expect(robots({ ...hidden, hidden: false })).toBeUndefined();
    // The application for Windows and Mac is being tried: its page is only for those who are given its address
    expect(LINKED_PAGES.map((each) => each.path)).not.toContain("download");
    expect(sitemap("2026-12-04")).not.toContain("download");
  });
});
