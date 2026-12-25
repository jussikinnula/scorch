/**
 * The picture of the ground of a round (issue 302): its material (dirtTexture.ts, or mountainPicture.ts for a scanned
 * mountain) at the pixels of the screen, as the sky and the tanks are drawn, soft patches of light and dark over the
 * whole field, and the light of the sky on it (skyLight.ts). It is drawn where there is dirt (Field.tsx), and is fixed
 * to the field: it does not move when the dirt is carved or falls.
 */
import { onPicturesLost } from "../lostPictures";
import type { Scenery } from "../../shared/protocol";
import { ORIGINAL_SCALE } from "../../shared/sim/shots";
import {
  dirtLookOf,
  dirtPalette,
  dirtTextureOf,
  dirtTile,
  hash,
  Pixels,
  Rgb,
  STONE_CELL,
  STONE_KINDS,
  stonePixels
} from "./dirtTexture";
import { icePicture, mountainFace, mountainRelief } from "./mountainPicture";
import { deferred, ordered, picturesArrived, picturesMissed } from "./pictureJobs";
import { lightUp } from "./skyLight";

/** How strong the patches of the grass and the moss are: stronger than those of dirt, as they hide that their tile repeats. */
const GRASS_PATCHES = 0.136;
/** The patches are worked out at every so many pixels of the field, and eased between. */
export const PATCH_STEP = 8;

/**
 * Soft patches of light and dark over the whole field, a pixel of them to PATCH_STEP of the field, to lay over the
 * tile: of three sizes, so that it is not seen that the tile repeats. A light one is a lighter shade of the colour
 * itself: towards white it would look like mist.
 */
export function patchPixels(
  base: Rgb,
  fieldWidth: number,
  fieldHeight: number,
  seed: number,
  strength: number
): Pixels {
  const [width, height] = [Math.ceil(fieldWidth / PATCH_STEP) + 1, Math.ceil(fieldHeight / PATCH_STEP) + 1];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const noise = (x: number, y: number, size: number, salt: number) => {
    const [ix, iy] = [Math.floor(x / size), Math.floor(y / size)];
    const [u, v] = [ease(x / size - ix), ease(y / size - iy)];
    const corner = (i: number, j: number) => hash(ix + i, iy + j, seed + salt);
    const top = corner(0, 0) + (corner(1, 0) - corner(0, 0)) * u;
    const bottom = corner(0, 1) + (corner(1, 1) - corner(0, 1)) * u;
    return top + (bottom - top) * v - 0.5;
  };
  const lighter = base.map((value) => Math.min(255, value * 1.6 + 25));
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [fx, fy] = [x * PATCH_STEP, y * PATCH_STEP];
      const tone = (noise(fx, fy, 28, 11) + noise(fx, fy, 75, 18) + noise(fx, fy, 170, 19)) * strength * 1.2;
      const at = (y * width + x) * 4;
      if (tone > 0) data.set(lighter, at);
      data[at + 3] = (tone > 0 ? Math.min(1, tone / 0.6) : -tone) * 255;
    }
  }
  return { width, height, data };
}

/** The stones of a field, `chance` of its squares with one: which of the STONE_KINDS each is, and where its middle is, in pixels of the field. */
export function stonesOf(seed: number, fieldWidth: number, fieldHeight: number, chance: number) {
  const stones: { kind: number; x: number; y: number }[] = [];
  for (let cy = 0; cy * STONE_CELL < fieldHeight; cy++) {
    for (let cx = 0; cx * STONE_CELL < fieldWidth; cx++) {
      if (hash(cx, cy, seed + 20) >= chance) continue;
      stones.push({
        kind: Math.floor(hash(cx, cy, seed + 21) * STONE_KINDS),
        x: (cx + 0.15 + 0.7 * hash(cx, cy, seed + 22)) * STONE_CELL,
        y: (cy + 0.15 + 0.7 * hash(cx, cy, seed + 23)) * STONE_CELL
      });
    }
  }
  return stones;
}

/** A picture as a canvas, or null where there is none to draw on. */
function canvasOf({ width, height, data }: Pixels) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const image = context.createImageData(width, height);
  image.data.set(data);
  context.putImageData(image, 0, 0);
  return canvas;
}

/** The most pixels the picture is made of, those of a 4K screen: on a larger one it is drawn a little larger. */
const MOST_PIXELS = 3840 * 2160;

/** How many pixels of the picture of the ground there are to one of the field, for a field drawn at a scale. */
export const pictureScale = (fieldWidth: number, fieldHeight: number, scale: number) =>
  Math.min(scale, Math.sqrt(MOST_PIXELS / (fieldWidth * fieldHeight)));

/** The pictures that were made, by their round and size: a picture is made once for a round and a size of the screen. */
const pictures = new Map<string, HTMLCanvasElement>();
/**
 * The pictures of mountains that are in the flat colour of their dirt until the face of the mountain has been made
 * beside the page (pictureJobs.ts), each with how to paint it and how many pictures had come when it was tried.
 */
const unfinished = new Map<HTMLCanvasElement, { paint: () => boolean; arrived: number }>();
onPicturesLost(() => {
  pictures.clear();
  unfinished.clear();
});
let painted = 0;

/**
 * How many times a picture of the ground was painted after it was first given: what has drawn one draws it again
 * when this grows. It also paints those whose mountain has come since.
 */
export function groundPainted() {
  for (const [canvas, waits] of unfinished) {
    if (waits.arrived === picturesArrived()) continue;
    waits.arrived = picturesArrived();
    if (!waits.paint()) continue;
    unfinished.delete(canvas);
    painted++;
  }
  return painted;
}

/**
 * The picture of the ground of a round for a field of a size in its pixels, drawn at `scale` pixels of the screen to
 * one of the field, or null where it cannot be drawn. The picture has pictureScale pixels to one of the field.
 */
export function groundPicture(
  scenery: Scenery,
  color: string,
  fieldWidth: number,
  fieldHeight: number,
  scale: number
): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const { mountain, seed, sky } = scenery;
  const fine = pictureScale(fieldWidth, fieldHeight, scale);
  const key = [mountain ?? color, seed, sky, fieldWidth, fieldHeight, fine].join(" ");
  const made = pictures.get(key);
  if (made) return made;
  const canvas = document.createElement("canvas");
  // A pixel more each way, for a field that does not begin at a whole pixel of the screen
  canvas.width = Math.ceil(fieldWidth * fine) + 1;
  canvas.height = Math.ceil(fieldHeight * fine) + 1;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.imageSmoothingQuality = "high";
  // The tile is of half the field each way, so it repeats as often on a field of any size
  const [wide, high] = [Math.ceil(fieldWidth / 2), Math.ceil(fieldHeight / 2)];
  const repeat = (tile: Pixels) => {
    const picture = canvasOf(tile);
    const pattern = picture && context.createPattern(picture, "repeat");
    if (!pattern) return;
    context.fillStyle = pattern;
    context.fillRect(0, 0, canvas.width, canvas.height);
  };
  /** Draws a picture of the whole field with soft steps, a pixel of it as large as `size` of the field. */
  const spread = (pixels: Pixels, size: number) => {
    const picture = canvasOf(pixels);
    if (picture) context.drawImage(picture, 0, 0, pixels.width * size * fine, pixels.height * size * fine);
  };
  if (mountain === "ice") {
    // The ice was chosen as it was before issue 302, at the pixels of the field; only the light of the sky is new
    const picture = canvasOf(icePicture(seed, Math.ceil(fieldWidth), Math.ceil(fieldHeight)));
    context.imageSmoothingEnabled = false;
    if (picture) context.drawImage(picture, 0, 0, picture.width * fine, picture.height * fine);
  } else if (mountain) {
    const [columns, rows] = [Math.ceil(fieldWidth / ORIGINAL_SCALE) + 1, Math.ceil(fieldHeight / ORIGINAL_SCALE) + 1];
    // The face and the relief of a mountain take long to work out, more than all else of the first frame of a round
    // on a TV (issue 508): they are made beside the page where they can be, and the ground is in the flat colour of
    // its dirt until they have come
    const paint = (again: boolean) => {
      const before = picturesMissed();
      const made = deferred(() =>
        ordered(
          `mountain ${key}`,
          { t: "mountain", kind: mountain, seed, columns, rows, fine, wide, high },
          () => ({ face: mountainFace(mountain, seed, columns, rows), relief: mountainRelief(seed, fine, wide, high) }),
          false
        )
      );
      if (!made || picturesMissed() !== before) return false;
      // Over the flat colour it had while it waited
      if (again) context.clearRect(0, 0, canvas.width, canvas.height);
      spread(made.face, ORIGINAL_SCALE);
      repeat(made.relief);
      lightUp(context, canvas.width, canvas.height, sky);
      return true;
    };
    if (!paint(false)) {
      context.fillStyle = color;
      context.fillRect(0, 0, canvas.width, canvas.height);
      lightUp(context, canvas.width, canvas.height, sky);
      unfinished.set(canvas, { paint: () => paint(true), arrived: picturesArrived() });
    }
    // Only that of the round before is kept beside it, as below
    if (pictures.size > 1) {
      const oldest = pictures.keys().next().value!;
      unfinished.delete(pictures.get(oldest)!);
      pictures.delete(oldest);
    }
    pictures.set(key, canvas);
    return canvas;
  } else {
    const palette = dirtPalette(color);
    const grains = dirtTextureOf(color) === "grains";
    const look = dirtLookOf(color, sky === "cavern");
    repeat(dirtTile(color, seed, fine, wide, high, look));
    spread(patchPixels(palette[0], fieldWidth, fieldHeight, seed, grains ? look.patches : GRASS_PATCHES), PATCH_STEP);
    // No stones lie on the grass and the moss
    if (grains) {
      const kinds = Array.from({ length: STONE_KINDS }, (_, kind) =>
        canvasOf(stonePixels(palette, kind, seed, fine, look.stoneCover))
      );
      for (const { kind, x, y } of stonesOf(seed, fieldWidth, fieldHeight, look.stones)) {
        const stone = kinds[kind];
        if (stone)
          context.drawImage(stone, Math.round(x * fine - stone.width / 2), Math.round(y * fine - stone.height / 2));
      }
    }
  }
  lightUp(context, canvas.width, canvas.height, sky);
  // Only that of the round before is kept beside it: each is as large as the field on the screen
  if (pictures.size > 1) pictures.delete(pictures.keys().next().value!);
  pictures.set(key, canvas);
  return canvas;
}

/**
 * The shadow of burnt dirt, a pixel of it to one of the field, to be laid over the ground with soft edges: how dark a
 * pixel is comes from `darkness`, from 0 (as it was) to 1, for a place and how deep it lies under the top of its mark.
 * A mark goes on a little over its top, outside the dirt, so that its top is as dark as the rest once it is softened.
 */
export function burntPixels(
  burnt: number[][],
  width: number,
  height: number,
  darkness: (x: number, y: number, depth: number) => number
): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  burnt.forEach((marks, x) => {
    for (let i = 0; i + 1 < marks.length; i += 2) {
      for (let y = Math.max(0, marks[i] - 2); y < Math.min(height, marks[i + 1]); y++) {
        const at = Math.max(y, marks[i]);
        data[(y * width + x) * 4 + 3] = darkness(x, at, at - marks[i]) * 255;
      }
    }
  });
  return { width, height, data };
}

/**
 * Lays the shadow of the burnt dirt of a field over its ground (burntPixels), where the field is on the canvas: with
 * soft edges, or on ice at the pixels of the field, as the ice itself is.
 */
export function drawBurnt(
  context: CanvasRenderingContext2D,
  burnt: number[][],
  darkness: (x: number, y: number, depth: number) => number,
  field: { width: number; height: number },
  at: { left: number; top: number; scale: number },
  soft: boolean
) {
  const layer = canvasOf(burntPixels(burnt, field.width, field.height, darkness));
  if (!layer) return;
  context.imageSmoothingEnabled = soft;
  context.drawImage(layer, at.left, at.top, field.width * at.scale, field.height * at.scale);
  context.imageSmoothingEnabled = true;
}
