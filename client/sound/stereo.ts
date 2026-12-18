/**
 * Where an effect is heard (issue 411): from the left, the middle or the right, as where it happens on the field. A
 * place is a share of the width of the field, from 0 at its left edge to 1 at its right. The music, the sounds of
 * the pages and what has no place on the field are heard from the middle. All of this is our own: the original
 * played its sounds on the PC speaker, which has one channel.
 *
 * The device that shows the field plays the effects, and so it is the one that pans them: the big screen (or the
 * TV it casts to) in a hotseat game, the player's own device online and in a single player game. A phone that is a
 * controller of a hotseat game plays no effects.
 */

/** How wide the effects are spread: wide, narrow, or all from the middle. */
export type Stereo = "wide" | "narrow" | "mono";

/** The ways in the order the switch steps through them. */
export const STEREOS: readonly Stereo[] = ["wide", "narrow", "mono"];

/** The way the switch goes to next. */
export function nextStereo(now: Stereo): Stereo {
  return STEREOS[(STEREOS.indexOf(now) + 1) % STEREOS.length];
}

/** The name of the switch, which tells how the effects are heard now. */
export function stereoName(now: Stereo) {
  return now === "mono" ? "Mono sound" : `Stereo: ${now}`;
}

/**
 * How far to a side a sound at the edge of the field is panned, from 0 (the middle) to 1 (only one speaker). Neither
 * goes all the way, so that a sound at the edge is still heard from a speaker on the other side: from a TV whose
 * speakers are on one side, from one earbud. With the pan of equal power of the browser, a sound at the edge is on
 * the far side 5 dB (narrow) or 12 dB (wide) softer than on the near side, and a mono speaker plays it 0.3 dB
 * (narrow) or 1.4 dB (wide) softer than one in the middle.
 */
export const STEREO_SPREAD: Record<Stereo, number> = { wide: 0.7, narrow: 0.35, mono: 0 };

/**
 * How many steps across the field a sound can be placed at, besides the edges. The sounds that do not move share a
 * panner for each step, so that however many go off at once there are at most this many and one more.
 */
export const PLACE_STEPS = 32;

/**
 * What the panned sounds are lifted by: the pan of the browser plays a sound in the middle 3 dB softer on each side,
 * where without it the sound was played on both at full. So the middle is as loud as before, and every place is as
 * loud to the ear as it.
 */
export const PAN_MAKEUP = Math.SQRT2;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/**
 * The place of something on a field as a share of its width. What is past an edge (a shot that flies out) is heard
 * at the edge.
 */
export function placeOf(x: number, width: number) {
  return width > 0 ? clamp(x / width) : 0.5;
}

/** The step that a place is heard at (see PLACE_STEPS). No place is the middle. */
export function placeStep(at: number | undefined) {
  return Math.round(clamp(at ?? 0.5) * PLACE_STEPS);
}

/**
 * The pan of a place, from -1 (left) to 1 (right): straight from the left edge to the right, the middle of the field
 * in the middle. No place is the middle.
 */
export function panOf(at: number | undefined, stereo: Stereo) {
  // Plus nothing, so that the middle is 0 and not -0
  return (clamp(at ?? 0.5) * 2 - 1) * STEREO_SPREAD[stereo] + 0;
}

/** The mean place of some things on a field, or undefined when there are none. */
export function meanPlace(xs: readonly number[], width: number) {
  if (xs.length === 0) return undefined;
  return placeOf(xs.reduce((sum, x) => sum + x, 0) / xs.length, width);
}
