import { Scenery } from "../../shared/protocol";
import { createRandom } from "../../shared/sim/random";

/** The height of the playing area of the original in 640x480, to which its skies were measured. */
const ORIGINAL_HEIGHT = 440;

/** The flat dirt colours of the original, one of which a round draws. */
export const DIRT_COLORS = ["#d7d7be", "#9a6545", "#51fb51", "#248e24", "#db9271", "#92db71"];

/**
 * The dirt colour of a round. The server draws one of five palettes, whose names are from before the
 * colours of the original were measured; the original has six colours, so the colour is drawn from
 * the seed of the round instead, the same on every screen, and the protocol stays as it was.
 */
export function dirtColor(scenery: Pick<Scenery, "seed">) {
  // A generator of its own, so that the details of the sky do not change the colour
  const random = createRandom(scenery.seed ^ 0x5eed);
  return DIRT_COLORS[Math.floor(random() * DIRT_COLORS.length)];
}

/** How many of the Sunset skies have a sun: our own value, as the original has it in some of them. */
export const SUN_CHANCE = 0.5;

/** The bands of the Sunset sky of the original, from the top: where each starts (in its 440 rows) and its colour. */
const SUNSET: [number, string][] = [
  [0, "#2c2c8a"],
  [1, "#343496"],
  [16, "#3838a2"],
  [32, "#4545ae"],
  [47, "#4d4dbe"],
  [63, "#5151cb"],
  [79, "#5959d7"],
  [94, "#6565e3"],
  [110, "#6d6def"],
  [126, "#7575ff"],
  [141, "#8271eb"],
  [157, "#8e6ddb"],
  [173, "#9e69cb"],
  [188, "#aa65b6"],
  [204, "#ba61a6"],
  [220, "#c75d96"],
  [235, "#d35982"],
  [251, "#e35571"],
  [266, "#ef5161"],
  [282, "#ff5151"],
  [298, "#ff6149"],
  [313, "#ff7141"],
  [329, "#fb8234"],
  [345, "#ff962c"],
  // The terrain covered the rest when it was measured: these go on as the bands above
  [360, "#ffa624"],
  [376, "#ffb21c"],
  [392, "#ffc314"],
  [407, "#ffd30c"],
  [423, "#ffe304"]
];

function hex(red: number, green: number, blue: number) {
  return `rgb(${Math.round(red)}, ${Math.round(green)}, ${Math.round(blue)})`;
}

/** Fills the sky with horizontal bands, each from its row (of the original's 440) to the next. */
function drawBands(
  context: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  bands: [number, string][]
) {
  const unit = height / ORIGINAL_HEIGHT;
  bands.forEach(([row, color], i) => {
    const from = Math.floor(top + row * unit);
    const to = i + 1 < bands.length ? Math.floor(top + bands[i + 1][0] * unit) : Math.ceil(top + height);
    context.fillStyle = color;
    context.fillRect(left, from, width, to - from);
  });
}

/** Draws the sky of the round as the original does and returns the colour of its dirt. */
export function drawScenery(
  context: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  scenery: Scenery = { sky: "sunset", ground: "earth", seed: 0 }
) {
  const { sky, seed } = scenery;
  const random = createRandom(seed);
  const unit = height / ORIGINAL_HEIGHT;

  if (sky === "plain") {
    context.fillStyle = "#24247d";
    context.fillRect(left, top, width, height);
  } else if (sky === "shaded") {
    // From pure blue, 4 lighter every 15.5 rows, to #7575ff at the bottom
    const bands: [number, string][] = [];
    for (let i = 0; i * 15.5 < ORIGINAL_HEIGHT; i++) bands.push([i * 15.5, hex(i * 4, i * 4, 255)]);
    drawBands(context, left, top, width, height, bands);
  } else if (sky === "stars") {
    context.fillStyle = "#141428";
    context.fillRect(left, top, width, height);
    // Grey points of any shade, as in the original: 35 in a thousand pixels at the top, and fewer down
    // to a quarter of that at the bottom
    const candidates = Math.round(((width * height) / unit ** 2) * 0.035);
    const size = Math.max(1, Math.round(unit));
    for (let i = 0; i < candidates; i++) {
      const x = Math.floor(left + random() * width);
      const depth = random();
      const brightness = random();
      if (random() > 1 - 0.75 * depth) continue;
      const grey = 0x1c + Math.floor(brightness * (0xd0 - 0x1c));
      context.fillStyle = hex(grey, grey, grey);
      context.fillRect(x, Math.floor(top + depth * height), size, size);
    }
  } else if (sky === "sunset") {
    drawBands(context, left, top, width, height, SUNSET);
    // A yellow sun half set in the middle of the bottom, as wide as half the field is high. The
    // original has it in some of its sunsets only: half of ours have it
    if (random() < SUN_CHANCE) {
      context.fillStyle = "#ffff00";
      context.beginPath();
      context.arc(left + width / 2, top + height, 215 * unit, Math.PI, 2 * Math.PI);
      context.fill();
    }
  } else {
    // Storm: from #20209a, 4 darker every 49 rows, to #000079
    const bands: [number, string][] = [];
    for (let i = 0; i * 49 < ORIGINAL_HEIGHT; i++) bands.push([i * 49, hex(32 - i * 4, 32 - i * 4, 154 - i * 4)]);
    drawBands(context, left, top, width, height, bands);
    // A band of cloud at the top, black at the edge of the field and lighter by 8 every 2 rows to a ragged
    // edge about 24 rows down
    const columns = 64;
    const edges = Array.from({ length: columns + 1 }, () => 21 + random() * 5);
    for (let row = 0; row < 26; row += 2) {
      const grey = Math.min(0x61, row * 4);
      context.fillStyle = hex(grey, grey, grey);
      context.beginPath();
      context.moveTo(left, top + row * unit);
      for (let i = 0; i <= columns; i++) {
        const y = Math.max(row, Math.min(edges[i], row + 2));
        context.lineTo(left + (i * width) / columns, top + y * unit);
      }
      context.lineTo(left + width, top + row * unit);
      context.fill();
    }
  }
  return dirtColor(scenery);
}
