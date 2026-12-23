/**
 * The stars of the Stars sky (issue 292). The original draws single grey pixels: 35 in a thousand pixels at the top,
 * fewer down to a quarter of that at the bottom. That density is kept, and the places come from the seed of the round,
 * so that every screen sees the same sky; how a star looks is our own: a small soft point of light in a faint colour,
 * its size from its brightness and the density of the display, not from the scale of the field, so that it does not
 * grow into a block on a large screen. On a small field, as on a phone, the points are finer, as there are as many of
 * them in less room. They are drawn into the sky layer once for a round and a size of the screen.
 */
import { createRandom } from "../../shared/sim/random";
import { ordered } from "./pictureJobs";
import { hash2 } from "./skyBodies";

/** The height of the playing area of the original in 640x480, to which the density is measured. */
const ORIGINAL_HEIGHT = 440;

/** The share of the pixels of the original with a star at the top, where they are densest. */
export const STAR_DENSITY = 0.035;

/**
 * The size of a pixel of the original, in pixels of the page, under which the stars get finer with the field: our own
 * value, a field 616 pixels high. From there up, on a laptop and on anything larger, they have their full size.
 */
const FULL_SIZE_FROM = 1.4;

/**
 * The size of the stars in pixels of the screen, for a field of a height in them, with ratio of them to a pixel of the
 * page. There are as many stars on a small field as on a large one: with points of the same size they would fill a
 * phone with light, so there the points shrink with the field, and the same share of the sky is lit.
 */
export const starSize = (height: number, ratio: number) =>
  ratio * Math.min(1, height / ratio / ORIGINAL_HEIGHT / FULL_SIZE_FROM);

/** A star: where it is in parts of the width and the height of the field, and its brightness and tint from 0 to 1. */
export interface Star {
  x: number;
  y: number;
  light: number;
  tint: number;
}

/** The stars of a round, for a field as wide as a number of pixels of the original: the same on every screen. */
export function starsOf(seed: number, columns: number): Star[] {
  const random = createRandom(seed);
  const candidates = Math.round(columns * ORIGINAL_HEIGHT * STAR_DENSITY);
  const tints = hash2(seed, 292) * 4294967296;
  const stars: Star[] = [];
  for (let i = 0; i < candidates; i++) {
    const x = random();
    const y = random();
    const light = random();
    // All of them at the top, a quarter at the bottom
    if (random() > 1 - 0.75 * y) continue;
    stars.push({ x, y, light, tint: hash2(tints, i) });
  }
  return stars;
}

type Color = [number, number, number];

/** The colour of the Stars sky, measured from the original: #141428. */
const NIGHT: Color = [0x14, 0x14, 0x28];

/** The faint colours of the stars: three in ten are bluish, half white and two in ten warm. */
const BLUISH: Color = [205, 220, 255];
const WHITE: Color = [255, 255, 255];
const WARM: Color = [255, 232, 200];
const colorOf = (tint: number) => (tint < 0.3 ? BLUISH : tint < 0.8 ? WHITE : WARM);

/**
 * How far the light of a star of a brightness spreads (the deviation of its soft edge), in pixels of the page on a
 * field large enough (see starSize): most are fine points, and only the brightest are larger.
 */
const spreadOf = (light: number) => 0.38 + 0.85 * light ** 5.5;

/** How opaque the middle of a star of a brightness is: most stars are faint, and a few bright. */
const opacityOf = (light: number) => 0.16 + 0.84 * light ** 1.55;

/** A star is drawn out to where it adds under two of the 235 levels from the night to white. */
const FAINTEST = 235 / 2;

/**
 * The pixels of the Stars sky with stars on it, in RGBA, for a field of a width and height in whole pixels of the
 * screen, with stars of a size (see starSize). They are computed in one go: thousands of small pictures drawn
 * one by one took longer on a phone.
 */
export function starPixels(stars: Star[], width: number, height: number, size: number) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  pixels.set([...NIGHT, 255]);
  // Each copy doubles what is filled
  for (let filled = 4; filled < pixels.length; filled *= 2) pixels.copyWithin(filled, 0, filled);

  const across: number[] = [];
  for (const star of stars) {
    const spread = spreadOf(star.light) * size;
    // The light that falls on the whole of a pixel, not only on its middle: the brightness of a point finer than a
    // pixel would otherwise depend on where in the pixel it is
    const square = spread ** 2 + 1 / 12;
    const opacity = (opacityOf(star.light) * spread ** 2) / square;
    const [red, green, blue] = colorOf(star.tint);
    const far = 2 * square * Math.log(FAINTEST * opacity);
    if (!(far > 0)) continue;
    const reach = Math.sqrt(far);
    const [x, y] = [star.x * width - 0.5, star.y * height - 0.5];
    const first = Math.max(0, Math.ceil(x - reach));
    const last = Math.min(width - 1, Math.floor(x + reach));
    for (let column = first; column <= last; column++)
      across[column - first] = Math.exp(-((column - x) ** 2) / (2 * square));
    const bottom = Math.min(height - 1, Math.floor(y + reach));
    for (let row = Math.max(0, Math.ceil(y - reach)); row <= bottom; row++) {
      const down = opacity * Math.exp(-((row - y) ** 2) / (2 * square));
      // The point is round: a row far from its middle is short
      const half = Math.sqrt(far - (row - y) ** 2);
      const right = Math.min(last, Math.floor(x + half));
      for (let column = Math.max(first, Math.ceil(x - half)); column <= right; column++) {
        const at = (row * width + column) * 4;
        const light = down * across[column - first];
        pixels[at] += (red - pixels[at]) * light;
        pixels[at + 1] += (green - pixels[at + 1]) * light;
        pixels[at + 2] += (blue - pixels[at + 2]) * light;
      }
    }
  }
  return pixels;
}

/**
 * Draws the stars of a round with the sky behind them, the field at left and top and of a width and height in pixels
 * of the screen, with ratio of them to a pixel of the page. Nothing where there is no canvas.
 */
export function drawStars(
  context: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  seed: number,
  ratio: number
) {
  if (typeof document === "undefined" || typeof ImageData === "undefined") return;
  const [wide, high] = [Math.max(1, Math.round(width)), Math.max(1, Math.round(height))];
  const [columns, size] = [(width / height) * ORIGINAL_HEIGHT, starSize(high, ratio)];
  // As large as the sky, so it takes long: where the sky may wait for it, it is made beside the page, and the sky is
  // dark without stars until then (issue 508)
  const pixels = ordered(
    `stars ${seed} ${columns} ${wide} ${high} ${size}`,
    { t: "stars", seed, columns, width: wide, height: high, size },
    () => starPixels(starsOf(seed, columns), wide, high, size),
    false
  );
  if (!pixels) {
    context.fillStyle = `rgb(${NIGHT.join(", ")})`;
    context.fillRect(Math.round(left), Math.round(top), wide, high);
    return;
  }
  const canvas = document.createElement("canvas");
  canvas.width = wide;
  canvas.height = high;
  const picture = canvas.getContext("2d");
  if (!picture) return;
  picture.putImageData(new ImageData(pixels as never, wide, high), 0, 0);
  // At whole pixels, so that the fine points are not smeared between two
  context.drawImage(canvas, Math.round(left), Math.round(top));
}
