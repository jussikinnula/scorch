/**
 * The light of the sky on the ground (issue 302), our own: the original draws its dirt in the same colour under every
 * sky. Warm from the low sun of a sunset, a little blue from a blue sky, and dim and blue at night, so that the ground
 * belongs to the sky over it. It is fixed to the field and does not follow the slopes or the edge of the dirt, and it
 * does not know what the ground is made of.
 */
import type { Sky } from "../../shared/protocol";

/** How much of the red, the green and the blue of the ground is seen: one leaves it as it is. */
export type Gain = [number, number, number];

/** The light of each sky at the top, the middle and the bottom of the field: our own values, chosen on a trial page. */
export const SKY_LIGHT: Record<Sky, [Gain, Gain, Gain]> = {
  shaded: [
    [0.93, 0.97, 1.08],
    [0.97, 0.99, 1.04],
    [1.02, 1.01, 1]
  ],
  plain: [
    [0.82, 0.86, 1.06],
    [0.84, 0.87, 1.04],
    [0.87, 0.89, 1]
  ],
  // The sun is low, so its light is warmest at the bottom, where the sky is warm too
  sunset: [
    [0.9, 0.83, 1],
    [1, 0.89, 0.91],
    [1.1, 0.94, 0.8]
  ],
  stars: [
    [0.7, 0.75, 0.92],
    [0.65, 0.7, 0.86],
    [0.6, 0.64, 0.8]
  ],
  black: [
    [0.76, 0.77, 0.82],
    [0.71, 0.72, 0.77],
    [0.66, 0.67, 0.72]
  ],
  storm: [
    [0.7, 0.75, 0.9],
    [0.72, 0.76, 0.89],
    [0.74, 0.77, 0.88]
  ],
  // The least light in the middle of the field, as the cave itself is darkest there
  cavern: [
    [1, 1, 1],
    [0.74, 0.74, 0.77],
    [1, 1, 1]
  ]
};

/** The colour a light is multiplied with, which takes away what is under one of it. */
export const takenAway = (gain: Gain) => gain.map((part) => Math.round(255 * Math.min(1, part)));

/** The colour a light is dodged with, which adds what is over one of it: dodging with 1 - 1/g makes a colour g times as light. */
export const added = (gain: Gain) => gain.map((part) => Math.round(255 * (1 - 1 / Math.max(1, part))));

/** Lays the light of a sky over a picture of the ground of the whole field. */
export function lightUp(context: CanvasRenderingContext2D, width: number, height: number, sky: Sky) {
  const lay = (mode: GlobalCompositeOperation, colorOf: (gain: Gain) => number[]) => {
    const colors = SKY_LIGHT[sky].map(colorOf);
    const gradient = context.createLinearGradient(0, 0, 0, height);
    colors.forEach((color, i) => gradient.addColorStop(i / 2, `rgb(${color.join(", ")})`));
    context.globalCompositeOperation = mode;
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
  };
  lay("multiply", takenAway);
  if (SKY_LIGHT[sky].flat().some((part) => part > 1)) lay("color-dodge", added);
  context.globalCompositeOperation = "source-over";
}
