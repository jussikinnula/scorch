import { Scenery } from "../../shared/protocol";
import { createRandom } from "../../shared/sim/random";

const SKY_COLORS: Record<Scenery["sky"], string[]> = {
  plain: ["#203e7d"],
  storm: ["#151c38", "#39425d", "#65667e"],
  stars: ["#090c1d", "#171b37"],
  shaded: ["#122345", "#2f6398", "#87adc1"],
  sunset: ["#1a2052", "#73478c", "#e66e63", "#f7b467"]
};

const GROUND_COLORS: Record<Scenery["ground"], string[]> = {
  earth: ["#a67848", "#79512f"],
  sand: ["#e6b082", "#a46d52"],
  grass: ["#b7b08a", "#648248", "#24542f"],
  snow: ["#e0e6f4", "#879aa9", "#596875"],
  rock: ["#b1a3a0", "#786b65", "#4b424b"]
};

function gradient(context: CanvasRenderingContext2D, top: number, height: number, colors: string[]) {
  if (colors.length === 1) return colors[0];
  const paint = context.createLinearGradient(0, top, 0, top + height);
  colors.forEach((color, i) => paint.addColorStop(i / (colors.length - 1), color));
  return paint;
}

/** Draws an original, seeded sky and returns the terrain paint for this round. */
export function drawScenery(
  context: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  scenery: Scenery = { sky: "sunset", ground: "earth", seed: 0 }
) {
  const { sky, ground, seed } = scenery;
  const random = createRandom(seed);
  context.fillStyle = gradient(context, top, height, SKY_COLORS[sky]);
  context.fillRect(left, top, width, height);

  if (sky === "stars") {
    for (let i = 0; i < 420; i++) {
      const x = Math.floor(left + random() * width);
      const y = Math.floor(top + random() * height);
      context.fillStyle = random() < 0.14 ? "#e1ecff" : "#79809b";
      context.fillRect(x, y, 1, 1);
    }
  } else if (sky === "sunset") {
    context.fillStyle = "#ffcf63";
    context.beginPath();
    context.arc(left + width * (0.25 + 0.5 * random()), top + height * 0.78, height * 0.19, 0, 2 * Math.PI);
    context.fill();
  } else if (sky === "storm") {
    for (let layer = 0; layer < 3; layer++) {
      context.fillStyle = ["#20263d", "#252c46", "#343b54"][layer];
      context.beginPath();
      context.moveTo(left, top);
      for (let i = 0; i <= 18; i++) {
        const x = left + (i * width) / 18;
        const y = top + height * (0.09 + layer * 0.065 + random() * 0.075);
        context.lineTo(x, y);
      }
      context.lineTo(left + width, top);
      context.fill();
    }
  }
  return gradient(context, top + height * 0.2, height * 0.8, GROUND_COLORS[ground]);
}
