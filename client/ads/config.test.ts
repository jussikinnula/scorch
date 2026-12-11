import { describe, expect, it } from "vitest";

import { adsConfig, NO_ADS } from "./config";

describe("the ads of a build", () => {
  const all = { client: "ca-pub-1", slot: "42", interstitials: "true" };

  it("are shown by a production build at the root of the site", () => {
    expect(adsConfig({ ...all, mode: "production", base: "/" })).toEqual({
      client: "ca-pub-1",
      slot: "42",
      interstitials: true
    });
  });

  it("are not shown in development, in tests or in the previews of pull requests", () => {
    expect(adsConfig({ ...all, mode: "development", base: "/" })).toEqual(NO_ADS);
    expect(adsConfig({ ...all, mode: "test", base: "/" })).toEqual(NO_ADS);
    expect(adsConfig({ ...all, mode: "production", base: "/pr-12/" })).toEqual(NO_ADS);
  });

  it("are not shown without a publisher", () => {
    expect(adsConfig({ ...all, client: " ", mode: "production", base: "/" })).toEqual(NO_ADS);
    expect(adsConfig({ mode: "production", base: "/" })).toEqual(NO_ADS);
  });

  it("can go live with AdSense alone: the banners and the full-screen ads are switched on each by itself", () => {
    expect(adsConfig({ client: "ca-pub-1", mode: "production", base: "/" })).toEqual({
      client: "ca-pub-1",
      slot: "",
      interstitials: false
    });
    expect(adsConfig({ ...all, interstitials: "false", mode: "production", base: "/" }).interstitials).toBe(false);
  });
});
