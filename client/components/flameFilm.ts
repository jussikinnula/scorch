/**
 * The film of the fire that burns on a wreck (issue 299): flames that lick upwards, worked out from the same billows and
 * in the same colours as the explosions (fireFilm.ts), so that the two are one fire. The film goes round without an
 * end: the noise it is made of repeats, and rises by a whole turn of it in the time of the film. It has no chance in
 * it, so every screen makes the same pictures.
 */
import { onPicturesLost } from "../lostPictures";
import { billow, billows, clamp, fireColor, rise } from "./fireFilm";

/** How many pictures the film has, how long it takes, in milliseconds, and how many films there are. */
export const FLAME_FRAMES = 32;
export const FLAME_TIME = 1700;
export const FLAME_FILMS = 2;
/** The size of a picture in pixels: as fine as a flame on a screen of 4K. */
export const FLAME_WIDE = 56;
export const FLAME_HIGH = 80;

/** How hot a flame is at a place of it, about 0 to 1, at a time of the film: from -1 to 1 across, and from 0 at its foot to 1 up. */
export function flameHeat(across: number, up: number, time: number, film: number) {
  const noise = billows();
  const deep = film * 0.43 + 0.1;
  // Pulled aside more and more on the way up, so that its tongues wind
  const bend = billow(noise, up * 0.4 - time, deep, 0.3) - 0.62;
  const x = across + bend * 1.5 * up;
  const large = billow(noise, x * 0.24 + deep, up * 0.5 - time, deep);
  const small = billow(noise, x * 0.5 + deep, up * 0.85 - 2 * time, deep + 0.5);
  const rough = large * 0.62 + small * 0.38;
  // Wide at its foot and narrow at its tip
  const width = 0.92 * Math.sqrt(Math.max(0.02, 1 - up * 0.85));
  const aside = (x / width) ** 2;
  return 1.02 - 0.95 * up - 0.62 * aside + (rough - 0.62) * 2.1;
}

/** The pixels of a picture of the film, as an ImageData has them. */
export function flamePixels(film: number, frame: number): Uint8ClampedArray<ArrayBuffer> {
  const data = new Uint8ClampedArray(FLAME_WIDE * FLAME_HIGH * 4);
  for (let row = 0, at = 0; row < FLAME_HIGH; row++) {
    const up = 1 - (row + 0.5) / FLAME_HIGH;
    for (let column = 0; column < FLAME_WIDE; column++, at += 4) {
      const across = ((column + 0.5) / FLAME_WIDE) * 2 - 1;
      const heat = flameHeat(across, up, frame / FLAME_FRAMES, film);
      const edge = (1 - rise(Math.abs(across), 0.75, 1)) * rise(up, 0, 0.22) * (1 - rise(up, 0.85, 1));
      const alpha = rise(heat, 0.12, 0.5) * edge;
      if (alpha <= 0.004) continue;
      const [red, green, blue] = fireColor(clamp(0.3 + heat * 0.62, 0, 0.94));
      data[at] = red;
      data[at + 1] = green;
      data[at + 2] = blue;
      data[at + 3] = 255 * alpha * 0.95;
    }
  }
  return data;
}

const films = new Map<number, HTMLCanvasElement>();
onPicturesLost(() => films.clear());

/** A picture of the film, made the first time it is needed. */
export function flamePicture(film: number, frame: number) {
  const key = film * FLAME_FRAMES + frame;
  let made = films.get(key);
  if (!made) {
    made = document.createElement("canvas");
    made.width = FLAME_WIDE;
    made.height = FLAME_HIGH;
    const context = made.getContext("2d");
    const image = context?.createImageData(FLAME_WIDE, FLAME_HIGH);
    if (image) {
      image.data.set(flamePixels(film, frame));
      context!.putImageData(image, 0, 0);
    }
    films.set(key, made);
  }
  return made;
}
