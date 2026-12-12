import { Layers } from "./effects";
import { HORIZON, NEAR, PICTURE, Point } from "./scene";

/**
 * The picture of the front page cut into three layers by depth (issue 219): the sky with its smoke, the far
 * hills, and the near ground with the tanks. The masks are made here, from the lines of the scene, with soft
 * edges. The layers then sway a little against each other (drawScene in client/front/effects.ts), which gives
 * the picture depth.
 */

/** How many pixels of the picture a pixel of a mask is: drawn small and stretched, its edge becomes soft. */
const MASK = 8;
/** How many pixels of the picture a pixel of the blurred picture is. */
const BLUR = 24;

function canvasOf(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  return canvas;
}

/** A mask of what is under a line of the picture, moved down by some pixels: opaque there, and clear above it. */
function maskUnder(line: Point[], down = 0) {
  const canvas = canvasOf(PICTURE.width / MASK, PICTURE.height / MASK);
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  context.scale(1 / MASK, 1 / MASK);
  context.beginPath();
  context.moveTo(-MASK, PICTURE.height + MASK);
  context.lineTo(-MASK, line[0].y + down);
  for (const point of line) context.lineTo(point.x, point.y + down);
  context.lineTo(PICTURE.width + MASK, line[line.length - 1].y + down);
  context.lineTo(PICTURE.width + MASK, PICTURE.height + MASK);
  context.fill();
  return canvas;
}

/** Draws something on a canvas of the size of the picture, kept only where a mask is opaque. */
function masked(source: CanvasImageSource, mask: HTMLCanvasElement) {
  const canvas = canvasOf(PICTURE.width, PICTURE.height);
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, PICTURE.width, PICTURE.height);
  context.globalCompositeOperation = "destination-in";
  context.drawImage(mask, 0, 0, PICTURE.width, PICTURE.height);
  return canvas;
}

/**
 * Makes the three layers, each a canvas of the size of the picture. What a layer hides of the one behind it is
 * blurred there, a little inside the edge: when the layers move apart, a sliver of the blur shows at the
 * edge rather than the same hill twice. Null where there is no canvas to draw on.
 */
export function makeLayers(picture: HTMLImageElement): Layers | null {
  const [sky, hills, near] = [0, 1, 2].map(() => canvasOf(PICTURE.width, PICTURE.height));
  const contexts = [sky, hills, near].map((canvas) => canvas.getContext("2d"));
  if (contexts.some((context) => !context)) return null;
  const [skyContext, hillsContext, nearContext] = contexts as CanvasRenderingContext2D[];

  const blurred = canvasOf(PICTURE.width / BLUR, PICTURE.height / BLUR);
  const blur = blurred.getContext("2d");
  if (!blur) return null;
  blur.imageSmoothingQuality = "high";
  blur.drawImage(picture, 0, 0, blurred.width, blurred.height);

  skyContext.drawImage(picture, 0, 0);
  skyContext.drawImage(masked(blurred, maskUnder(HORIZON, 18)), 0, 0);

  hillsContext.drawImage(picture, 0, 0);
  hillsContext.drawImage(masked(blurred, maskUnder(NEAR, 18)), 0, 0);
  hillsContext.globalCompositeOperation = "destination-in";
  hillsContext.drawImage(maskUnder(HORIZON), 0, 0, PICTURE.width, PICTURE.height);

  nearContext.drawImage(picture, 0, 0);
  nearContext.globalCompositeOperation = "destination-in";
  nearContext.drawImage(maskUnder(NEAR), 0, 0, PICTURE.width, PICTURE.height);
  return { sky, hills, near };
}
