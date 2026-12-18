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

/** Whether the effects are spread by where they happen, or all heard from the middle. */
export type Stereo = "stereo" | "mono";

/** The ways in the order the switch steps through them. */
export const STEREOS: readonly Stereo[] = ["stereo", "mono"];

/** The way the switch goes to next. */
export function nextStereo(now: Stereo): Stereo {
  return now === "stereo" ? "mono" : "stereo";
}

/** The name of the switch, which tells how the effects are heard now. */
export function stereoName(now: Stereo) {
  return now === "mono" ? "Mono sound" : "Stereo sound";
}

/**
 * A saved choice of how the effects are heard. Before there was only stereo and mono, the trial of PR 431 had a wide and
 * a narrow stereo: both are stereo now.
 */
export function readStereo(saved: unknown): Stereo | undefined {
  if (saved === "mono") return "mono";
  if (saved === "stereo" || saved === "wide" || saved === "narrow") return "stereo";
  return undefined;
}

/**
 * How far to a side a sound at the edge of the field is panned, from 0 (the middle) to 1 (only one speaker). It does
 * not go all the way, so that a sound at the edge is still heard from a speaker on the other side: from a TV whose
 * speakers are on one side, from one earbud. With the pan of equal power of the browser, a sound at the edge is 5 dB
 * softer on the far side than on the near side, and a mono speaker plays it 0.3 dB softer than one in the middle.
 * Chosen by ear on a trial page (PR 431) of this, a wide one of 0.7 and mono: the narrow one was the best.
 */
export const STEREO_WIDTH = 0.35;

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
  return stereo === "mono" ? 0 : (clamp(at ?? 0.5) * 2 - 1) * STEREO_WIDTH + 0;
}

/** The mean place of some things on a field, or undefined when there are none. */
export function meanPlace(xs: readonly number[], width: number) {
  if (xs.length === 0) return undefined;
  return placeOf(xs.reduce((sum, x) => sum + x, 0) / xs.length, width);
}
