/**
 * What stands for `client/sound/sound.ts` on the site (site/astro.config.mjs puts it in its place): the screen of the
 * weapons draws the field of the game, and has no sound. So the site needs no choice of sound of its own, does not
 * touch that of the game, which is remembered under the same address, and has none of its music.
 */
import type { Effects } from "../sound/effects";
import type { SoundSettings } from "../sound/sound";

/** Every sound of the game, none of which is heard. */
export const effects = new Proxy({} as Effects, { get: () => () => {} });

export const soundSettings = (): SoundSettings => ({
  music: false,
  effects: false,
  flightSounds: "off",
  volume: "desktop",
  castVolume: "tv"
});
