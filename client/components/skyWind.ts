/**
 * How the wind is followed on the skies without a storm (issues 278 and 282), our own: the original shows the wind
 * only as text in the corner. The thin clouds drift as the cloud of a storm does (driftSpeed in storm.ts), and the
 * debris is blown much faster. Both follow a change of the wind smoothly, and while the wind stays the same, both are
 * where the seed and the clock put them, so every screen sees the same.
 */
import type { FieldState } from "../../shared/protocol";
import { DRIFT_WIND_MOST, driftSpeed } from "./storm";
import { hash } from "./stormCloud";

/** How slowly what is drawn follows a change of the wind: about two thirds of the way in this many seconds. */
export const WIND_EASE = 1.5;
/** How much slower the debris is blown when less motion is asked for. */
export const SOFT_DEBRIS = 0.5;

/**
 * The wind as it is shown, kept from a frame to the next: the wind eased towards the one now, how far the debris has
 * been blown (in seconds of a wind of 100) and how far the thin clouds have drifted to the right, in
 * pixels of the field, round the width of the field.
 */
export interface SkyWindFollow {
  seed: number;
  wind: number;
  debris: number;
  clouds: number;
  at: number;
}

/** How far the debris is blown in a second in a wind, in seconds of a wind of 100: each look of debris is as fast as it is in that wind. */
export function debrisRate(wind: number, soft = false) {
  const blown = Math.max(-DRIFT_WIND_MOST, Math.min(DRIFT_WIND_MOST, wind));
  return (blown / 100) * (soft ? SOFT_DEBRIS : 1);
}

/** Moves the debris and the clouds on to a time (Date.now()), towards how the wind now blows. */
export function followSkyWind(
  follow: SkyWindFollow | null,
  field: Pick<FieldState, "width" | "height" | "scenery">,
  wind: number,
  time: number,
  soft: boolean
): SkyWindFollow {
  const seed = field.scenery?.seed ?? 0;
  const wrap = (x: number) => ((x % field.width) + field.width) % field.width;
  if (!follow || follow.seed !== seed) {
    const seconds = time / 1000;
    return {
      seed,
      wind,
      debris: debrisRate(wind, soft) * seconds,
      clouds: wrap(hash(seed, 0, 41) * field.width + driftSpeed(field, wind, soft) * seconds),
      at: time
    };
  }
  const seconds = Math.max(0, (time - follow.at) / 1000);
  const eased = follow.wind + (wind - follow.wind) * (1 - Math.exp(-seconds / WIND_EASE));
  // Moved on at the rate between the one at the last frame and the one now
  const debris = ((debrisRate(follow.wind, soft) + debrisRate(eased, soft)) / 2) * seconds;
  const clouds = ((driftSpeed(field, follow.wind, soft) + driftSpeed(field, eased, soft)) / 2) * seconds;
  return { seed, wind: eased, debris: follow.debris + debris, clouds: wrap(follow.clouds + clouds), at: time };
}
