/**
 * Draws the explosions of fire (issue 301) from short films of a billowing ball (fireFilm.ts): each picture is made
 * once and then only placed in each frame, so that an explosion costs a picture to draw, however much happens in it.
 * The pictures are made in a worker when a field is shown, and one that is needed before that, when it is drawn.
 *
 * The body of a ball is solid out to the edge of its crater; only its billows and its soft edge are outside that. Which
 * film an explosion gets and which way round comes from its seed, so every screen shows the same.
 */
import { onPicturesLost } from "../lostPictures";
import type { FilmMessage } from "./film.worker";
import {
  chance,
  clamp,
  filmPixels,
  FILMS,
  fireColor,
  FireKind,
  FRAMES,
  FUNKY_HUES,
  funkyIndex,
  Picture,
  REACH,
  rise,
  Rgb,
  adoptBillows
} from "./fireFilm";

// The films

/** How large the pictures of the films are, in pixels: the smallest that is as fine as the ball needs is used. */
export const FILM_SIZES = [96, 176, 288];
/**
 * How large a picture a ball is drawn from that is this large on the screen. It may be drawn up to 1.6 times as large
 * as it is, which does not show in fire.
 */
const filmSize = (pixels: number) =>
  FILM_SIZES.find((each) => each * 1.6 >= pixels) ?? FILM_SIZES[FILM_SIZES.length - 1];

const films = new Map<string, HTMLCanvasElement>();
onPicturesLost(() => films.clear());
const keyOf = ({ kind, hue, film, frame, size, smoke }: Picture) => [kind, hue, film, frame, size, ...smoke].join("|");

/** Keeps a picture, from its pixels or from what makes them. */
function keep(picture: Picture, pixels: () => Uint8ClampedArray<ArrayBuffer>) {
  const { size } = picture;
  const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size });
  canvas.getContext("2d")?.putImageData(new ImageData(pixels(), size, size), 0, 0);
  films.set(keyOf(picture), canvas);
  return canvas;
}

/** A picture of a film, made now if it is not there yet. */
const pictureOf = (picture: Picture) => films.get(keyOf(picture)) ?? keep(picture, () => filmPixels(picture));

/**
 * Which film a ball is drawn from, by its seed, and the hue of its smoke. The bombs of a Funky Bomb take the hues in
 * turn, and each hue has one film: four hues of every film would be twice the pictures.
 */
export function filmOf(kind: FireKind, seed: number, part: number) {
  const hue = kind === "funky" ? funkyIndex(part) : 0;
  return { hue, film: kind === "funky" ? hue % FILMS : Math.floor(seed * 64) % FILMS };
}

/** The pictures of the explosions that can come, the first to be made first. Each is there once. */
export function picturesFor(balls: { kind: FireKind; radius: number }[], smoke: Rgb, scale: number): Picture[] {
  const wanted = new Map<string, Picture>();
  for (const { kind, radius } of balls) {
    const size = filmSize(2 * REACH * radius * scale);
    for (let film = 0; film < FILMS; film++)
      for (let frame = 0; frame < FRAMES; frame++)
        for (let hue = 0; hue < (kind === "funky" ? FUNKY_HUES.length : 1); hue++) {
          if (kind === "funky" && hue % FILMS !== film) continue;
          const picture = { kind, hue, film, frame, size, smoke };
          wanted.set(keyOf(picture), picture);
        }
  }
  return [...wanted.values()];
}

/**
 * The pictures that each view of the field has asked for, by the view: a phone held upright shows the field twice, the
 * whole of it and a close-up at a larger scale, and each draws its explosions from pictures of its own size.
 */
const asked = new Map<string, Set<string>>();

/**
 * Makes the pictures of the explosions that can come, in a worker, so that the first explosion does not wait for them
 * and the game does not stop while they are made. Those of another sky or size are let go, unless another view asked
 * for them. Returns what stops it. Without a worker each picture is made when it is first drawn.
 *
 * @param scale Pixels of the screen for a pixel of the field: how fine the pictures have to be.
 * @param view Which view of the field they are for. Each view keeps what it asked for last, until it stops.
 */
export function prepareFilms(balls: { kind: FireKind; radius: number }[], smoke: Rgb, scale: number, view = "field") {
  const wanted = picturesFor(balls, smoke, scale);
  asked.set(view, new Set(wanted.map(keyOf)));
  for (const key of films.keys()) if (![...asked.values()].some((keys) => keys.has(key))) films.delete(key);
  const missing = wanted.filter((picture) => !films.has(keyOf(picture)));
  let stopWorker = () => {};
  // A view that stops no longer keeps its pictures from being let go
  const stop = () => {
    stopWorker();
    asked.delete(view);
  };
  if (missing.length === 0 || typeof Worker === "undefined") return stop;
  let left = missing.length;
  try {
    const worker = new Worker(new URL("./film.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<FilmMessage>) => {
      if ("billows" in data) return adoptBillows(data.billows);
      if (!films.has(keyOf(data.picture))) keep(data.picture, () => data.pixels);
      if (--left === 0) worker.terminate();
    };
    worker.onerror = () => worker.terminate();
    worker.postMessage(missing);
    stopWorker = () => worker.terminate();
  } catch {
    // Without a worker the pictures are made when they are drawn
  }
  return stop;
}

// A ball of fire

/** How much of a film a ball shows at its age, from 0 to 1. With less motion asked for: less of it, and not its hottest. */
export const filmTime = (age: number, soft: boolean) => clamp(soft ? 0.25 + 0.75 * age : age);

/**
 * The canvases that pictures are melted into, by their size, used in turn. A canvas that is drawn from and then
 * painted on again in the same frame is copied by the browser each time, which was half the time of a ball on a slow
 * large screen (issue 508): with one for each ball of a frame, none is painted on before the frame is shown. When a
 * frame has more balls of a size than this, the oldest is used again, as before.
 */
const MELTS = 32;
const melts = new Map<number, { next: number; canvases: HTMLCanvasElement[] }>();

/** The canvas to melt the next pair of pictures of a size into. */
export function meltInto(size: number) {
  let ring = melts.get(size);
  if (!ring) melts.set(size, (ring = { next: 0, canvases: [] }));
  ring.next = (ring.next + 1) % MELTS;
  return (ring.canvases[ring.next] ??= Object.assign(document.createElement("canvas"), { width: size, height: size }));
}

/**
 * A picture of a film melted into the next one: so much of the one less as there is of the other more, added
 * together, so that where they are partly clear the opacity goes evenly from the one to the other. The next laid over
 * the whole of the first let the first show through it to the end, so that the smoke grew thicker and fell back each
 * time the picture changed (issue 372). Put together in the size of the pictures and then drawn once: to draw both of
 * them, turned and enlarged, takes a phone that draws without a GPU twice the time.
 */
function melt(first: HTMLCanvasElement, next: HTMLCanvasElement, much: number) {
  const melted = meltInto(first.width);
  const context = melted.getContext("2d");
  if (!context) return first;
  // In whole steps of the opacity of a pixel, so that the two shares of what is solid in both add up to solid
  const share = Math.round(much * 255);
  context.globalCompositeOperation = "copy";
  context.globalAlpha = (255 - share) / 255;
  context.drawImage(first, 0, 0);
  context.globalCompositeOperation = "lighter";
  context.globalAlpha = share / 255;
  context.drawImage(next, 0, 0);
  return melted;
}

/**
 * Draws a ball of fire. Its body is solid out to its radius and the margin, as the crater under it is, and its billows
 * stand out of that.
 *
 * @param seed The seed of the explosion, from 0 to 1: which film it is and which way round.
 * @param part Which of the bombs of a Funky Bomb it is of, or 0.
 * @param pixel A pixel of the screen, in pixels of the field.
 * @param wisp How far its last smoke has thinned after the ball is gone, from 0 to 1.
 */
export function drawFire(
  context: CanvasRenderingContext2D,
  kind: FireKind,
  ball: { x: number; y: number; radius: number; full: number; margin: number; age: number; seed: number; part: number },
  pixel: number,
  soft: boolean,
  smoke: Rgb,
  wisp = 0
) {
  const { x, y, radius, full, margin, age, seed, part } = ball;
  const half = REACH * (radius + margin) * (1 + 0.16 * wisp);
  const size = filmSize((2 * REACH * full) / pixel);
  const at = filmTime(age, soft) * (FRAMES - 1);
  const frame = Math.min(FRAMES - 1, Math.floor(at));
  const picture = { kind, ...filmOf(kind, seed, part), size, smoke };
  const first = pictureOf({ ...picture, frame });
  const next = frame + 1 < FRAMES ? pictureOf({ ...picture, frame: frame + 1 }) : null;
  const fade = (soft ? 1 - 0.5 * rise(age, 0.75, 1) : 1) * (1 - wisp) ** 1.6;
  context.save();
  context.imageSmoothingEnabled = true;
  context.translate(x, y - (soft ? 0 : 0.3 * radius * wisp));
  // A little turned, and every other one the other way round: the light still comes from above
  context.rotate((((seed * 977) % 1) - 0.5) * 0.7);
  if (Math.floor(seed * 4096) % 2 === 1) context.scale(-1, 1);
  context.globalAlpha = fade;
  // Melted into the next picture, so that it moves smoothly
  context.drawImage(next && at > frame ? melt(first, next, at - frame) : first, -half, -half, 2 * half, 2 * half);
  context.restore();
}

/**
 * How long the last smoke of a ball hangs where it was, in milliseconds, while the smoke that the wind takes comes
 * out of it (smoke.ts); that of the bombs of a Funky Bomb is shorter, as they leave no such smoke.
 */
export const WISP_LINGER = 1100;
export const FUNKY_WISP_LINGER = 600;

/** How long after the ball is gone the embers it threw are still seen at most, in milliseconds. */
export const EMBERS_LINGER = 450;

/**
 * The embers an explosion throws: short streaks along the way they fly, yellow at first and then dark red. Few and
 * small, so that they are seen as a part of the blast and not as a shower of points.
 *
 * @param time How long ago it went off, in milliseconds.
 * @param lasts How long the embers are seen, in milliseconds.
 */
export function drawEmbers(
  context: CanvasRenderingContext2D,
  ball: { x: number; y: number; full: number; seed: number },
  time: number,
  lasts: number
) {
  if (time >= lasts) return;
  const { x, y, full, seed } = ball;
  const seconds = time / 1000;
  const of = Math.round(seed * 1e6);
  const row = Math.sqrt(full / 40);
  const count = Math.round(4 + Math.min(6, full / 16));
  // Slowed by the air, and pulled down
  const slowed = Math.exp(-2.6 * seconds);
  const edge = full * 0.55 * (1 - Math.exp(-14 * seconds));
  // The streak grows with the ball: a ball that has just gone off has no crown of rays
  const long = 0.016 * (1 - Math.exp(-9 * seconds));
  context.save();
  context.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const life = lasts * (0.5 + 0.45 * chance(of, i, 2, 7));
    const left = 1 - time / life;
    if (left <= 0) continue;
    const angle = -Math.PI * (0.12 + 0.76 * chance(of, i, 2, 5));
    const speed = 330 * row * (0.6 + 0.7 * chance(of, i, 2, 6));
    const far = edge + (speed * (1 - slowed)) / 2.6;
    const atX = x + Math.cos(angle) * far;
    const atY = y + Math.sin(angle) * far + 170 * row * seconds * seconds;
    const [red, green, blue] = fireColor(0.25 + 0.65 * left);
    context.globalAlpha = Math.min(1, left * 1.8) * 0.9;
    context.strokeStyle = `rgb(${Math.round(red)}, ${Math.round(green)}, ${Math.round(blue)})`;
    context.lineWidth = (0.5 + 0.5 * chance(of, i, 2, 8)) * Math.sqrt(row);
    context.beginPath();
    context.moveTo(atX, atY);
    context.lineTo(
      atX - Math.cos(angle) * speed * slowed * long,
      atY - (Math.sin(angle) * speed * slowed + 340 * row * seconds) * long
    );
    context.stroke();
  }
  context.restore();
}
