import React from "react";

import { createRandom } from "../../shared/sim/random";
import { useTheme } from "../theme";

/**
 * The halo of the one who leads (issue 317): uneven rays of light, painted once for each look of the game on two
 * pictures, which then only turn against each other.
 *
 * The light is painted as how much of it each point has, from its angle and its distance to the middle.
 */

/** How many pixels a picture is wide and high. Light is soft, so it can be shown larger: a slow phone paints it fast. */
const SIZE = 256;

const TAU = Math.PI * 2;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/**
 * The light by what is behind it: its colours from its middle outwards, and how strong it is. Pale light is not seen on
 * the pale plate of the day, so there it is deep. On a gilded plate by day it is nearly white.
 */
const LIGHT = {
  day: { core: [255, 206, 70], rim: [238, 132, 0], strength: 0.8 },
  night: { core: [255, 244, 205], rim: [255, 176, 46], strength: 0.8 },
  gilt: { core: [255, 255, 250], rim: [255, 246, 196], strength: 1 }
} as const;

/** How many rays each of the two pictures has. */
const RAYS = [13, 9];

/** Paints rays at about the same distance from each other, each of a width, a length and a strength of its own. */
function paintRays(context: CanvasRenderingContext2D, count: number, light: keyof typeof LIGHT, random: () => number) {
  const rays = Array.from({ length: count }, (_, index) => ({
    at: ((index + (random() - 0.5) * 0.7) / count) * TAU,
    half: 0.035 + 0.055 * random(),
    length: 0.62 + 0.38 * random(),
    strength: 0.55 + 0.45 * random()
  }));
  const image = context.createImageData(SIZE, SIZE);
  const { core, rim, strength: whole } = LIGHT[light];
  const middle = (SIZE - 1) / 2;
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const dx = (x - middle) / middle;
      const dy = (y - middle) / middle;
      const r = Math.hypot(dx, dy);
      if (r >= 1) continue;
      const angle = Math.atan2(dy, dx) + Math.PI;
      let strength = 0.62 * Math.exp(-Math.pow(r / 0.3, 2));
      for (const ray of rays) {
        const off = Math.abs(((((angle - ray.at) % TAU) + TAU * 1.5) % TAU) - Math.PI);
        if (off > 0.4) continue;
        strength +=
          ray.strength * Math.exp(-Math.pow(off / ray.half, 2)) * Math.pow(clamp(1 - r / ray.length), 0.9) * 0.95;
      }
      const warm = smooth(0.2, 0.8, r);
      const at = (y * SIZE + x) * 4;
      for (let i = 0; i < 3; i++) image.data[at + i] = core[i] + (rim[i] - core[i]) * warm;
      image.data[at + 3] = 255 * clamp(strength) * whole * smooth(1, 0.92, r);
    }
  context.putImageData(image, 0, 0);
}

const painted = new Map<string, string[]>();

/** The two pictures of the halo, as addresses. None where a canvas cannot be drawn on. */
function haloPictures(light: keyof typeof LIGHT): string[] {
  const known = painted.get(light);
  if (known) return known;
  // The same rays each time: only their own looks are drawn by lot
  const random = createRandom(317);
  const pictures: string[] = [];
  for (const count of RAYS) {
    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    const context = canvas.getContext("2d");
    if (!context) return [];
    paintRays(context, count, light, random);
    pictures.push(canvas.toDataURL());
  }
  painted.set(light, pictures);
  return pictures;
}

interface Props {
  /** Whether it is on a gilded plate, as in the standings. By night that plate is dark, as everything is. */
  gilt?: boolean;
}

/** The light behind the one who leads. Its size is `--halo` (index.css), and with reduced motion it stands still. */
export default function Halo({ gilt = false }: Props) {
  const { theme } = useTheme();
  return (
    <span className="halo" aria-hidden="true">
      {haloPictures(theme === "night" ? "night" : gilt ? "gilt" : "day").map((url, index) => (
        <span key={index} className="halo__light" style={{ backgroundImage: `url(${url})` }} />
      ))}
    </span>
  );
}
