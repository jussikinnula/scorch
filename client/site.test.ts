import { afterEach, describe, expect, it } from "vitest";

import { pageUrl, privacyUrl, siteHost, toUrl } from "./routes";
import { siteOf } from "./site";

describe("the game and the site beside it", () => {
  const base = document.createElement("base");
  const at = (address: string) => {
    base.href = address;
    document.head.appendChild(base);
  };
  afterEach(() => base.remove());

  it("tells the site of a game", () => {
    expect(siteOf("/play/")).toBe("/");
    expect(siteOf("/pr-12/play/")).toBe("/pr-12/");
    expect(siteOf("https://scorch.mobile/play/")).toBe("https://scorch.mobile/");
    // The game alone, as in development and in the application
    expect(siteOf("/")).toBe("/");
    expect(siteOf("/display/")).toBe("/display/");
  });

  it("leads to the game at its own address, and to the pages of the site above it", () => {
    at("https://scorch.mobile/play/");
    expect(toUrl({ view: "join", token: "xyz" })).toBe("https://scorch.mobile/play/#/join/xyz");
    expect(privacyUrl()).toBe("https://scorch.mobile/privacy/");
    expect(pageUrl("history")).toBe("https://scorch.mobile/history/");
    expect(siteHost()).toBe("scorch.mobile");
  });

  it("stays in the preview of a pull request", () => {
    at("https://previews.scorch.mobile/pr-12/play/");
    expect(toUrl({ view: "join", token: "xyz" })).toBe("https://previews.scorch.mobile/pr-12/play/#/join/xyz");
    expect(pageUrl("how-to-play")).toBe("https://previews.scorch.mobile/pr-12/how-to-play/");
  });
});
