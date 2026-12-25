/**
 * The picture of the ground of a round whose dirt has a material (issue 305, materials.ts), as fine as the screen
 * shows it, in place of that of groundPicture.ts. The light of the sky is laid on it where it is drawn (Field.tsx). A
 * fine picture takes long to paint, so it is painted coarsely first, which is quick, and then finely piece by piece:
 * by workers beside the page, or where there are none on the page, the coarse picture at once and the fine one
 * between the frames, a few milliseconds at a time, so that the start of a round does not stutter.
 */
import { onPicturesLost } from "../lostPictures";
import type { Scenery } from "../../shared/protocol";
import { MATERIALS } from "./materialDirt";
import { materialPixels, rgbOf } from "./materials";
import type { Rgb } from "./materialNoise";
import { dirtColor } from "./Scenery";

/** A picture of the ground: `version` grows each time more of it has been painted finely, until it is `done`. */
export interface GroundPicture {
  canvas: HTMLCanvasElement;
  version: number;
  done: boolean;
  dropped: boolean;
  /** Whether the whole ground is on it, at least coarsely: until then it is in the flat colour of the dirt. */
  whole: boolean;
}

/** How many points of the picture a pixel of the field is painted with at most, each way. */
export const FINEST = 3;
/** About how many points the coarse picture that is painted at once has. */
const COARSE_POINTS = 60_000;
/** The size of the pieces the fine picture is painted in, in its points, and how long a frame may paint them for. */
const [PIECE_WIDTH, PIECE_HEIGHT, FRAME_TIME] = [256, 128, 7];

/**
 * The material the ground of a round is painted in and the colour of its dirt, or null for a round that has none: a
 * scanned mountain, dirt of a colour without one, and all dirt under the Cavern, which was chosen to stay as it was.
 */
export function materialOf(scenery: Pick<Scenery, "mountain" | "seed" | "sky" | "form">) {
  if (scenery.mountain || scenery.sky === "cavern") return null;
  const color = dirtColor(scenery);
  const paint = MATERIALS[color];
  return paint ? { paint, color, base: rgbOf(color) as Rgb } : null;
}

/** A piece of a picture for a worker to paint, and the piece painted. */
export interface PieceOrder {
  id: number;
  color: string;
  base: Rgb;
  seed: number;
  fieldWidth: number;
  fieldHeight: number;
  detail: number;
  left: number;
  top: number;
  wide: number;
  high: number;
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

/** The pictures that were made, by their colour, seed and size: only those of the latest rounds are kept. */
const pictures = new Map<string, GroundPicture>();
onPicturesLost(() => {
  // What the workers still paint of them is not wanted
  pictures.forEach((picture) => (picture.dropped = true));
  pictures.clear();
});

/**
 * The picture of the ground of a round in its material, for a field drawn `scale` pixels of the screen to one of the
 * field, or null where the round has none (materialOf) or there is no canvas. It covers the whole field, and is drawn
 * where there is dirt.
 */
export function materialPicture(
  scenery: Pick<Scenery, "mountain" | "seed" | "sky" | "form">,
  fieldWidth: number,
  fieldHeight: number,
  scale: number
): GroundPicture | null {
  if (typeof document === "undefined" || typeof ImageData === "undefined") return null;
  const found = materialOf(scenery);
  if (!found) return null;
  const { paint: material, base } = found;
  // As fine as the screen, in steps, so that a window that is being resized does not paint a picture for every size
  const detail = Math.min(FINEST, Math.max(0.5, Math.round(scale * 8) / 8));
  const key = `${found.color} ${scenery.seed} ${fieldWidth} ${fieldHeight} ${detail}`;
  const made = pictures.get(key);
  if (made) return made;
  const [width, height] = [Math.ceil(fieldWidth * detail), Math.ceil(fieldHeight * detail)];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const picture: GroundPicture = { canvas, version: 0, done: false, dropped: false, whole: true };
  const paint = (at: number, left: number, top: number, wide: number, high: number) =>
    new ImageData(
      materialPixels(material, base, scenery.seed, fieldWidth, fieldHeight, at, left, top, wide, high) as never,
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
    /** The fine pieces that were painted before the coarse picture came, which it must not cover. */
    const fine: [number, number, number, number][] = [];
    const coarse = (pixels: ImageData) => {
      small.getContext("2d")?.putImageData(pixels, 0, 0);
      context.save();
      context.beginPath();
      context.rect(0, 0, width, height);
      for (const piece of fine) context.rect(...piece);
      context.clip("evenodd");
      context.imageSmoothingQuality = "high";
      context.drawImage(small, 0, 0, small.width * coarser, small.height * coarser);
      context.restore();
    };
    // Where there are workers the coarse picture is made by one too, as the first of what they paint: on a TV it
    // was a quarter of the first frame of a round (issue 508). The ground is in the flat colour of its dirt until
    // it comes
    const beside = !!workersOf();
    if (beside) {
      context.fillStyle = found.color;
      context.fillRect(0, 0, width, height);
      picture.whole = false;
    } else coarse(paint(detail / coarser, 0, 0, small.width, small.height));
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
    if (beside) {
      let [pieces, failed] = [0, false];
      const whole = orders++;
      painted.set(whole, (pixels) => {
        if (picture.dropped || picture.done) return;
        // The workers failed: the page paints the coarse picture, and then the fine one (below)
        const made =
          pixels.length === small.width * small.height * 4
            ? new ImageData(pixels as never, small.width, small.height)
            : paint(detail / coarser, 0, 0, small.width, small.height);
        coarse(made);
        picture.whole = true;
        picture.version++;
      });
      waiting.push({
        order: {
          id: whole,
          color: found.color,
          base,
          seed: scenery.seed,
          fieldWidth,
          fieldHeight,
          detail: detail / coarser,
          left: 0,
          top: 0,
          wide: small.width,
          high: small.height
        },
        of: picture
      });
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
            fine.push([x, y, wide, high]);
            picture.version++;
            if (--pieces === 0) picture.done = true;
          });
          waiting.push({
            order: {
              id,
              color: found.color,
              base,
              seed: scenery.seed,
              fieldWidth,
              fieldHeight,
              detail,
              left: x,
              top: y,
              wide,
              high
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
