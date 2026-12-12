import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { privacyUrl } from "../routes";

// The tests are run from the root of the repository
const page = new DOMParser().parseFromString(
  readFileSync(resolve(process.cwd(), "client", "privacy", "index.html"), "utf8"),
  "text/html"
);

describe("the privacy policy", () => {
  afterEach(() => document.querySelectorAll("base").forEach((base) => base.remove()));

  it("tells about the counting, the ads, the reports of errors and the device", () => {
    expect([...page.querySelectorAll("h2")].map((heading) => heading.textContent)).toEqual([
      "Analytics",
      "Ads",
      "Errors",
      "On this device"
    ]);
    expect(page.body.textContent).toContain("Umami");
    expect(page.body.textContent).toContain("Google AdSense");
    expect(page.body.textContent).toContain("Sentry");
    expect(page.body.textContent).toContain("Privacy choices");
  });

  it("has no scripts: nothing is counted and no ads are loaded on it", () => {
    expect(page.querySelectorAll("script")).toHaveLength(0);
  });

  it("works at the root of the site and in the previews of pull requests", () => {
    // Its own paths are relative, so that /pr-N/privacy/ finds the game and the icon of the preview
    expect(page.querySelector(".back a")?.getAttribute("href")).toBe("../");
    for (const link of page.querySelectorAll("link[href]")) expect(link.getAttribute("href")).toMatch(/^\.\.?\//);
    // The game links to it by its base
    const base = document.createElement("base");
    base.href = "https://scorch.mobile/pr-12/";
    document.head.appendChild(base);
    expect(privacyUrl()).toBe("https://scorch.mobile/pr-12/privacy/");
    base.href = "https://scorch.mobile/";
    expect(privacyUrl()).toBe("https://scorch.mobile/privacy/");
  });
});
