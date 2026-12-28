import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

// The tests are run from the root of the repository
const CLIENT = resolve(process.cwd(), "client");
/** What the site has at its root as it is. */
const ROOT_FILES = resolve(process.cwd(), "site", "public");
const SITE = "https://scorch.mobile/";
const GAME = `${SITE}play/`;

const page = new DOMParser().parseFromString(readFileSync(resolve(CLIENT, "index.html"), "utf8"), "text/html");

const meta = (key: string) =>
  page.querySelector(`meta[property="${key}"], meta[name="${key}"]`)?.getAttribute("content") ?? undefined;

/** The width and the height of a PNG in client/public, from its header. */
function sizeOf(file: string) {
  const bytes = readFileSync(resolve(CLIENT, "public", file));
  expect(bytes.subarray(1, 4).toString("latin1")).toBe("PNG");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/** The width and the height of a JPEG in site/public, from its frame header (SOF0 or SOF2). */
function sizeOfJpeg(file: string) {
  const bytes = readFileSync(resolve(ROOT_FILES, file));
  expect(bytes.readUInt16BE(0)).toBe(0xffd8);
  let at = 2;
  while (at < bytes.length) {
    const marker = bytes.readUInt16BE(at);
    if (marker === 0xffc0 || marker === 0xffc2) {
      return { width: bytes.readUInt16BE(at + 7), height: bytes.readUInt16BE(at + 5) };
    }
    at += 2 + bytes.readUInt16BE(at + 2);
  }
  throw new Error(`No frame header in ${file}`);
}

describe("the head of the page", () => {
  it("tells what a shared link shows", () => {
    expect(meta("description")).toBeTruthy();
    expect(meta("og:type")).toBe("website");
    expect(meta("og:title")).toBe("Scorch");
    expect(meta("og:description")).toBe(meta("description"));
    expect(meta("twitter:card")).toBe("summary_large_image");
    expect(meta("twitter:title")).toBe(meta("og:title"));
    expect(meta("twitter:description")).toBe(meta("og:description"));
    expect(meta("og:image:alt")).toBeTruthy();
    expect(meta("twitter:image:alt")).toBe(meta("og:image:alt"));
  });

  it("gives whole addresses of production, which do not follow the path of a preview", () => {
    expect(meta("og:url")).toBe(GAME);
    expect(page.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(GAME);
    expect(meta("og:image")).toBe(`${SITE}preview.jpg`);
    expect(meta("twitter:image")).toBe(meta("og:image"));
  });

  it("has a preview picture of the size it tells", () => {
    const size = sizeOfJpeg("preview.jpg");
    expect(size).toEqual({ width: 1200, height: 630 });
    expect(meta("og:image:width")).toBe(String(size.width));
    expect(meta("og:image:height")).toBe(String(size.height));
  });

  it("has the icons, with paths that follow the base of the page", () => {
    const href = (selector: string) => page.querySelector(selector)?.getAttribute("href");
    expect(href('link[rel="icon"][type="image/svg+xml"]')).toBe("./favicon.svg");
    expect(href('link[rel="icon"][type="image/png"]')).toBe("./favicon.png");
    expect(href('link[rel="apple-touch-icon"]')).toBe("./apple-touch-icon.png");

    expect(readFileSync(resolve(CLIENT, "public", "favicon.svg"), "utf8")).toContain("<svg");
    expect(sizeOf("favicon.png")).toEqual({ width: 32, height: 32 });
    expect(sizeOf("apple-touch-icon.png")).toEqual({ width: 180, height: 180 });
    expect(meta("theme-color")).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("has a web app manifest, so that the game added to the home screen of a phone opens on the whole screen", () => {
    expect(page.querySelector('link[rel="manifest"]')?.getAttribute("href")).toBe("./manifest.webmanifest");
    const manifest = JSON.parse(readFileSync(resolve(CLIENT, "public", "manifest.webmanifest"), "utf8")) as {
      name: string;
      display: string;
      start_url: string;
      scope: string;
      theme_color: string;
      icons: { src: string; sizes: string; type: string }[];
    };
    expect(manifest.name).toBe(meta("og:site_name"));
    expect(manifest.display).toBe("fullscreen");
    // Relative, so that a preview of a pull request opens itself and not production
    expect(manifest.start_url).toBe("./");
    expect(manifest.scope).toBe("./");
    expect(manifest.theme_color).toBe(meta("theme-color"));
    for (const icon of manifest.icons.filter((icon) => icon.type === "image/png")) {
      const [width, height] = icon.sizes.split("x").map(Number);
      expect(sizeOf(icon.src.replace("./", ""))).toEqual({ width, height });
    }
    expect(manifest.icons.map((icon) => icon.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  });

  it("keeps the browser from translating the game, which would take the texts of the page from under React", () => {
    expect(page.documentElement.getAttribute("translate")).toBe("no");
    // Chrome asks to translate a page in another language all the same, unless it is told this too
    expect(meta("google")).toBe("notranslate");
  });

  it("leads to the site for one who reads it without scripts", () => {
    const without = new DOMParser().parseFromString(page.querySelector("noscript")!.innerHTML, "text/html");
    const links = [...without.querySelectorAll("a")].map((link) => link.getAttribute("href")!);
    expect(links).toContain("../");
    // Relative, so that a preview of a pull request leads to its own pages
    for (const link of links)
      expect(new URL(link, GAME).toString()).toMatch(/^https:\/\/scorch\.mobile\/([a-z-]+\/)?$/);
  });

  it("tells AdSense whose the site is, as ads.txt does", () => {
    const account = meta("google-adsense-account");
    expect(account).toMatch(/^ca-pub-\d+$/);
    const adsTxt = readFileSync(resolve(ROOT_FILES, "ads.txt"), "utf8");
    expect(adsTxt).toContain(`google.com, ${account?.replace("ca-", "")}, DIRECT, f08c47fec0942fa0`);
  });
});
