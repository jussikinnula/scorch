import { SHOP_TIME } from "../../shared/economy";
import { effects, music, soundSettings } from "../sound/sound";
import { AdsConfig } from "./config";

declare global {
  interface Window {
    /** The queue of AdSense: banners, and the ad breaks and the configuration of the H5 Games Ads. */
    adsbygoogle?: unknown[];
    /** The consent message of Google (Privacy & messaging), which the script of AdSense brings. */
    googlefc?: { callbackQueue?: unknown[]; showRevocationMessage?: () => void; getConsentStatus?: () => number };
  }
}

/** The ads of this build (see client/ads/config.ts and vite.config.mts). */
export const ADS: AdsConfig = __ADS__;

const SCRIPT = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js";

/** A full-screen ad is shown after every this many shops of a player, at most. */
export const SHOPS_BETWEEN_ADS = 3;

/** How long the game waits for an ad to start before it goes on without one, in milliseconds. */
export const WAIT_FOR_AD = 2500;

/** The longest the game waits for an ad that has started: the shop would close by itself by then anyway. */
export const LONGEST_AD = SHOP_TIME;

/** Gives AdSense something to do: an ad break, its configuration, or a banner to fill. */
export function pushAd(item: unknown) {
  (window.adsbygoogle ??= []).push(item);
}

/**
 * Adds the script of AdSense to the page, when the build shows ads. The same script brings the consent
 * message of Google to those in the EU, the UK and Switzerland, as it is set up in the account.
 */
export function loadAds(config: AdsConfig = ADS, doc: Document = document): boolean {
  if (!config.client) return false;
  if (doc.querySelector(`script[src^="${SCRIPT}"]`)) return true;
  const script = doc.createElement("script");
  script.async = true;
  script.crossOrigin = "anonymous";
  script.src = `${SCRIPT}?client=${encodeURIComponent(config.client)}`;
  // The ad breaks read the publisher from the script, and are not shown more often than this
  script.dataset.adClient = config.client;
  if (config.interstitials) script.dataset.adFrequencyHint = "120s";
  doc.head.appendChild(script);
  if (config.interstitials) pushAd({ preloadAdBreaks: "on", sound: "on" });
  return true;
}

/** Whether there is a consent message whose choices can be changed: only when the build shows ads. */
export function hasPrivacyChoices(config: AdsConfig = ADS) {
  return config.client !== "";
}

/** How long the consent message has to open before the page says it cannot, in milliseconds. */
export const WAIT_FOR_CHOICES = 2000;

/** ConsentStatusEnum.UNKNOWN of the consent message: no choice has been asked for. */
const UNKNOWN_CONSENT = 0;

/**
 * Opens the consent message of Google again, so that the choices made in it can be changed. Tells whether it
 * opened, as there are two ways for it not to, and the button would seem to do nothing: a blocker of ads (Brave's
 * shields, for example) stops the script that brings it, so that the queue is never read; or no consent message is
 * in use for the page in the account (Privacy & messaging), so that the consent stays unknown and there is nothing
 * to open again.
 */
export function showPrivacyChoices(
  setTimer: (run: () => void, ms: number) => unknown = setTimeout,
  win: Pick<Window, "googlefc"> = window
): Promise<boolean> {
  return new Promise((resolve) => {
    const fc = (win.googlefc ??= {});
    (fc.callbackQueue ??= []).push(() => {
      const fc = win.googlefc;
      fc?.showRevocationMessage?.();
      resolve(Boolean(fc?.showRevocationMessage) && (fc?.getConsentStatus?.() ?? UNKNOWN_CONSENT) !== UNKNOWN_CONSENT);
    });
    setTimer(() => resolve(false), WAIT_FOR_CHOICES);
  });
}

interface AdBreaksOptions {
  push?: (item: unknown) => void;
  /** Silences the game while an ad plays, and gives it back its sound after. */
  silence?: (on: boolean) => void;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
}

/** The game is silent while an ad plays, and has after it the sound that the player had chosen. */
function silenceGame(on: boolean) {
  const settings = soundSettings();
  music.setEnabled(!on && settings.music);
  effects.setEnabled(!on && settings.effects);
}

/**
 * The full-screen ads of a player who has a device of their own (online and single player), never of a hotseat
 * phone. One is shown when the player is done in the shop, at most after every few shops: the player has bought
 * what they wanted, so the ad takes none of the time of the shop, and it is never during a round.
 */
export function createAdBreaks(config: AdsConfig = ADS, options: AdBreaksOptions = {}) {
  const push = options.push ?? pushAd;
  const silence = options.silence ?? silenceGame;
  const setTimer = options.setTimer ?? ((run, ms) => setTimeout(run, ms));
  const clearTimer = options.clearTimer ?? ((timer) => clearTimeout(timer as ReturnType<typeof setTimeout>));
  let shops = 0;

  return {
    /** Done with the shop: then, maybe after an ad, `done` is called, always exactly once. */
    afterShop(done: () => void) {
      if (!config.client || !config.interstitials) return done();
      shops += 1;
      if (shops % SHOPS_BETWEEN_ADS !== 0) return done();

      let started = false;
      let finished = false;
      const timers: unknown[] = [];
      const finish = () => {
        if (finished) return;
        finished = true;
        timers.forEach(clearTimer);
        if (started) silence(false);
        done();
      };
      // Without the script (e.g. an ad blocker) or without an ad to show, the game does not wait
      timers.push(
        setTimer(() => {
          if (!started) finish();
        }, WAIT_FOR_AD)
      );
      timers.push(setTimer(finish, LONGEST_AD));
      push({
        type: "next",
        name: "after-shop",
        beforeAd: () => {
          if (finished) return;
          started = true;
          silence(true);
        },
        afterAd: () => {
          if (started) silence(false);
        },
        adBreakDone: finish
      });
    }
  };
}

/** The ad breaks of this page. */
export const adBreaks = createAdBreaks();
