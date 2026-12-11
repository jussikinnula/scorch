import { afterEach, describe, expect, it, vi } from "vitest";

import { createAdBreaks, hasPrivacyChoices, LONGEST_AD, loadAds, SHOPS_BETWEEN_ADS, WAIT_FOR_AD } from "./ads";
import { NO_ADS } from "./config";

const ON = { client: "ca-pub-1", slot: "42", interstitials: true };

/** An ad break as AdSense is given it. */
interface Break {
  type: string;
  beforeAd: () => void;
  afterAd: () => void;
  adBreakDone: () => void;
}

describe("the script of AdSense", () => {
  afterEach(() => {
    document.head.innerHTML = "";
    delete window.adsbygoogle;
  });

  it("is not on the page of a build without ads, which has no consent message either", () => {
    expect(loadAds(NO_ADS)).toBe(false);
    expect(document.querySelector("script")).toBeNull();
    expect(hasPrivacyChoices(NO_ADS)).toBe(false);
  });

  it("is added once, with the publisher, and the full-screen ads are made ready when they are on", () => {
    expect(loadAds(ON)).toBe(true);
    expect(loadAds(ON)).toBe(true);
    const scripts = document.querySelectorAll("script");
    expect(scripts).toHaveLength(1);
    expect(scripts[0].src).toBe("https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1");
    expect(scripts[0].dataset.adClient).toBe("ca-pub-1");
    expect(window.adsbygoogle).toEqual([{ preloadAdBreaks: "on", sound: "on" }]);
    expect(hasPrivacyChoices(ON)).toBe(true);
  });

  it("does not prepare full-screen ads before they are switched on", () => {
    loadAds({ ...ON, interstitials: false });
    expect(document.querySelector("script")?.dataset.adFrequencyHint).toBeUndefined();
    expect(window.adsbygoogle ?? []).toEqual([]);
  });
});

describe("a full-screen ad after the shop", () => {
  afterEach(() => vi.useRealTimers());

  const setup = (config = ON) => {
    vi.useFakeTimers();
    const breaks: Break[] = [];
    const silence = vi.fn();
    const ads = createAdBreaks(config, { push: (item) => breaks.push(item as Break), silence });
    const done = vi.fn();
    /** Done with as many shops as asked, without an ad for any of them. */
    const shops = (count: number) => {
      for (let shop = 0; shop < count; shop++) ads.afterShop(done);
    };
    return { ads, breaks, silence, done, shops };
  };

  it("is never shown by a build without full-screen ads", () => {
    const { breaks, done, shops } = setup({ ...ON, interstitials: false });
    shops(SHOPS_BETWEEN_ADS * 3);
    expect(breaks).toHaveLength(0);
    expect(done).toHaveBeenCalledTimes(SHOPS_BETWEEN_ADS * 3);
  });

  it("is asked for at most after every few shops", () => {
    const { breaks, done, shops } = setup();
    shops(SHOPS_BETWEEN_ADS - 1);
    expect(breaks).toHaveLength(0);
    expect(done).toHaveBeenCalledTimes(SHOPS_BETWEEN_ADS - 1);
    shops(1);
    expect(breaks).toHaveLength(1);
    expect(breaks[0].type).toBe("next");
    // The player is ready only when the ad is over
    expect(done).toHaveBeenCalledTimes(SHOPS_BETWEEN_ADS - 1);
    breaks[0].adBreakDone();
    expect(done).toHaveBeenCalledTimes(SHOPS_BETWEEN_ADS);
  });

  it("silences the game while it plays, and is done once", () => {
    const { breaks, silence, done, shops } = setup();
    shops(SHOPS_BETWEEN_ADS);
    breaks[0].beforeAd();
    expect(silence).toHaveBeenLastCalledWith(true);
    vi.advanceTimersByTime(WAIT_FOR_AD * 2);
    expect(done).toHaveBeenCalledTimes(SHOPS_BETWEEN_ADS - 1);
    breaks[0].afterAd();
    breaks[0].adBreakDone();
    breaks[0].adBreakDone();
    expect(silence).toHaveBeenLastCalledWith(false);
    expect(done).toHaveBeenCalledTimes(SHOPS_BETWEEN_ADS);
  });

  it("is not waited for when it does not come, e.g. behind an ad blocker", () => {
    const { done, shops } = setup();
    shops(SHOPS_BETWEEN_ADS);
    vi.advanceTimersByTime(WAIT_FOR_AD);
    expect(done).toHaveBeenCalledTimes(SHOPS_BETWEEN_ADS);
  });

  it("is not waited for longer than the shop would be open", () => {
    const { breaks, silence, done, shops } = setup();
    shops(SHOPS_BETWEEN_ADS);
    breaks[0].beforeAd();
    vi.advanceTimersByTime(LONGEST_AD);
    expect(done).toHaveBeenCalledTimes(SHOPS_BETWEEN_ADS);
    expect(silence).toHaveBeenLastCalledWith(false);
  });
});
