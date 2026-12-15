/**
 * The picture of the ground of a round in a material (issue 305, materials.ts), as fine as the screen shows it. A
 * fine picture takes long to paint, so it is painted coarsely at once, which is quick, and then finely piece by
 * piece between the frames, a few milliseconds at a time, so that the start of a round does not stutter.
 */
import type { Scenery } from "../../shared/protocol";
import { LOOKS } from "./materialLooks";
import { materialPixels, rgbOf } from "./materials";
import type { Look, MaterialChoice } from "./materials";
import type { Rgb } from "./materialNoise";
import { dirtColor } from "./Scenery";

/** A picture of the ground: `version` grows each time more of it has been painted finely, until it is `done`. */
export interface GroundPicture {
  canvas: HTMLCanvasElement;
  version: number;
  done: boolean;
  dropped: boolean;
}

/** How many points of the picture a pixel of the field is painted with at most, each way. */
export const FINEST = 3;
/** About how many points the coarse picture that is painted at once has. */
const COARSE_POINTS = 60_000;
/** The size of the pieces the fine picture is painted in, in its points, and how long a frame may paint them for. */
const [PIECE_WIDTH, PIECE_HEIGHT, FRAME_TIME] = [256, 128, 7];

/** The look a round is painted in by what is chosen, and the colour of its dirt, or null for the ground of now. */
export function lookOf(scenery: Pick<Scenery, "mountain" | "seed" | "sky">, choice: MaterialChoice) {
  const color = dirtColor(scenery);
  const cave = !scenery.mountain && scenery.sky === "cavern" ? (choice.looks.cavern ?? 0) : 0;
  const kind = cave ? "cavern" : (scenery.mountain ?? color);
  const number = cave || (choice.looks[kind] ?? 0);
  const look: Look | undefined = LOOKS[kind]?.[number];
  if (!look?.paint) return null;
  return { look, base: rgbOf(color) as Rgb, kind, number, key: `${kind} ${number} ${color}` };
}

/** A piece of a picture for a worker to paint, and the piece painted. */
export interface PieceOrder {
  id: number;
  kind: string;
  number: number;
  base: Rgb;
  seed: number;
  fieldWidth: number;
  fieldHeight: number;
  detail: number;
  left: number;
  top: number;
  wide: number;
  high: number;
  strength: number;
}
export interface PiecePainted {
  id: number;
  pixels: Uint8ClampedArray;
}

/** The workers that paint the pieces beside the page, so that the game does not wait for them; none where there cannot be. */
let workers: { worker: Worker; busy: boolean }[] | null | undefined;
/** The pieces that wait for a worker, and what to do with each when it is painted. */
const waiting: { order: PieceOrder; of: GroundPicture }[] = [];
const painted = new Map<number, (pixels: Uint8ClampedArray) => void>();
let orders = 0;

function workersOf() {
  if (workers !== undefined) return workers;
  workers = null;
  if (typeof Worker === "undefined") return null;
  try {
    // One core is left to the game
    const count = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
    workers = Array.from({ length: count }, () => {
      const one = {
        worker: new Worker(new URL("./materialWorker.ts", import.meta.url), { type: "module" }),
        busy: false
      };
      one.worker.onmessage = (event: MessageEvent<PiecePainted>) => {
        one.busy = false;
        painted.get(event.data.id)?.(event.data.pixels);
        painted.delete(event.data.id);
        hand();
      };
      // A worker that cannot start or fails: the pieces are painted on the page instead
      one.worker.onerror = () => {
        workers = null;
        const left = [...painted.values()];
        painted.clear();
        waiting.length = 0;
        left.forEach((give) => give(new Uint8ClampedArray(0)));
      };
      return one;
    });
  } catch {
    workers = null;
  }
  return workers;
}

/** Hands the pieces that wait to the workers that are free. */
function hand() {
  for (const one of workers ?? []) {
    if (one.busy) continue;
    let next = waiting.shift();
    // The pieces of a picture that is no longer kept are not painted
    while (next && next.of.dropped) {
      painted.delete(next.order.id);
      next = waiting.shift();
    }
    if (!next) return;
    one.busy = true;
    one.worker.postMessage(next.order);
  }
}

/** The pictures that were made, by their look, seed and size: only those of the latest rounds are kept. */
const pictures = new Map<string, GroundPicture>();

/**
 * The picture of the ground of a round in the look chosen for it, for a field drawn `scale` pixels of the screen to
 * one of the field, or null where the round is drawn as now or there is no canvas. It covers the whole field, and is
 * drawn where there is dirt.
 */
export function materialPicture(
  scenery: Pick<Scenery, "mountain" | "seed" | "sky">,
  fieldWidth: number,
  fieldHeight: number,
  scale: number,
  choice: MaterialChoice
): GroundPicture | null {
  if (typeof document === "undefined" || typeof ImageData === "undefined") return null;
  const found = lookOf(scenery, choice);
  if (!found) return null;
  const { look, base } = found;
  const strength = choice.strength ?? 1;
  // As fine as the screen, in steps, so that a window that is being resized does not paint a picture for every size
  const detail = Math.min(FINEST, Math.max(0.5, Math.round(scale * 8) / 8));
  const key = `${found.key} ${scenery.seed} ${fieldWidth} ${fieldHeight} ${detail} ${strength}`;
  const made = pictures.get(key);
  if (made) return made;
  const [width, height] = [Math.ceil(fieldWidth * detail), Math.ceil(fieldHeight * detail)];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const picture: GroundPicture = { canvas, version: 0, done: false, dropped: false };
  const paint = (at: number, left: number, top: number, wide: number, high: number) =>
    new ImageData(
      materialPixels(look, base, scenery.seed, fieldWidth, fieldHeight, at, left, top, wide, high, strength) as never,
      wide,
      high
    );

  // The whole ground at once, coarsely, and stretched smoothly to the size of the picture
  const coarser = Math.ceil(Math.sqrt((width * height) / COARSE_POINTS));
  if (coarser <= 1) {
    context.putImageData(paint(detail, 0, 0, width, height), 0, 0);
    picture.done = true;
  } else {
    const small = document.createElement("canvas");
    small.width = Math.ceil(width / coarser);
    small.height = Math.ceil(height / coarser);
    small.getContext("2d")?.putImageData(paint(detail / coarser, 0, 0, small.width, small.height), 0, 0);
    context.imageSmoothingQuality = "high";
    context.drawImage(small, 0, 0, small.width * coarser, small.height * coarser);
    // Then finely, piece by piece from the top: by the workers, or where there are none on the page, for a few
    // milliseconds of each frame
    let [left, top] = [0, 0];
    const onPage = () => {
      if (picture.dropped) return;
      const until = performance.now() + FRAME_TIME;
      do {
        const [wide, high] = [Math.min(PIECE_WIDTH, width - left), Math.min(PIECE_HEIGHT, height - top)];
        context.putImageData(paint(detail, left, top, wide, high), left, top);
        left += PIECE_WIDTH;
        if (left >= width) [left, top] = [0, top + PIECE_HEIGHT];
      } while (top < height && performance.now() < until);
      picture.version++;
      if (top < height) requestAnimationFrame(onPage);
      else picture.done = true;
    };
    if (workersOf()) {
      let [pieces, failed] = [0, false];
      for (let y = 0; y < height; y += PIECE_HEIGHT) {
        for (let x = 0; x < width; x += PIECE_WIDTH) {
          const [wide, high] = [Math.min(PIECE_WIDTH, width - x), Math.min(PIECE_HEIGHT, height - y)];
          const id = orders++;
          pieces++;
          painted.set(id, (pixels) => {
            if (picture.dropped || picture.done || (failed && pixels.length > 0)) return;
            if (pixels.length !== wide * high * 4) {
              // The workers failed: the whole picture is painted on the page
              if (!failed) requestAnimationFrame(onPage);
              failed = true;
              return;
            }
            context.putImageData(new ImageData(pixels as never, wide, high), x, y);
            picture.version++;
            if (--pieces === 0) picture.done = true;
          });
          waiting.push({
            order: {
              id,
              kind: found.kind,
              number: found.number,
              base,
              seed: scenery.seed,
              fieldWidth,
              fieldHeight,
              detail,
              left: x,
              top: y,
              wide,
              high,
              strength
            },
            of: picture
          });
        }
      }
      hand();
    } else requestAnimationFrame(onPage);
  }
  if (pictures.size > 3) {
    const oldest = pictures.keys().next().value!;
    pictures.get(oldest)!.dropped = true;
    pictures.delete(oldest);
  }
  pictures.set(key, picture);
  return picture;
}
