/**
 * Draws the explosions of fire (issue 301) from short films of a billowing ball (fireFilm.ts): each picture is made
 * once and then only placed in each frame, so that an explosion costs a picture to draw, however much happens in it.
 * The pictures are made in a worker when a field is shown, and one that is needed before that, when it is drawn.
 *
 * The body of a ball is solid out to the edge of its crater; only its billows and its soft edge are outside that. Which
 * film an explosion gets and which way round comes from its seed, so every screen shows the same.
 */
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
  const hue = kind === "funky" ? ((part % FUNKY_HUES.length) + FUNKY_HUES.length) % FUNKY_HUES.length : 0;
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
 * Makes the pictures of the explosions that can come, in a worker, so that the first explosion does not wait for them
 * and the game does not stop while they are made. Those of another sky or size are let go. Returns what stops it.
 * Without a worker each picture is made when it is first drawn.
 *
 * @param scale Pixels of the screen for a pixel of the field: how fine the pictures have to be.
 */
export function prepareFilms(balls: { kind: FireKind; radius: number }[], smoke: Rgb, scale: number) {
  const wanted = picturesFor(balls, smoke, scale);
  const keys = new Set(wanted.map(keyOf));
  for (const key of films.keys()) if (!keys.has(key)) films.delete(key);
  const missing = wanted.filter((picture) => !films.has(keyOf(picture)));
  if (missing.length === 0 || typeof Worker === "undefined") return () => {};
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
    return () => worker.terminate();
  } catch {
    return () => {};
  }
}

// A ball of fire

/** How much of a film a ball shows at its age, from 0 to 1. With less motion asked for: less of it, and not its hottest. */
export const filmTime = (age: number, soft: boolean) => clamp(soft ? 0.25 + 0.75 * age : age);

let melted: HTMLCanvasElement | null = null;

/**
 * A picture of a film melted into the next one. Put together in the size of the pictures and then drawn once: to draw
 * both of them, turned and enlarged, takes a phone that draws without a GPU twice the time.
 */
function melt(first: HTMLCanvasElement, next: HTMLCanvasElement, much: number) {
  melted ??= document.createElement("canvas");
  if (melted.width !== first.width) melted.width = melted.height = first.width;
  const context = melted.getContext("2d");
  if (!context) return first;
  context.globalAlpha = 1;
  context.globalCompositeOperation = "copy";
  context.drawImage(first, 0, 0);
  context.globalCompositeOperation = "source-over";
  context.globalAlpha = much;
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

/** How long after the ball is gone the bits it threw are still seen at most, in milliseconds. */
export const BITS_LINGER = 450;

/** What an explosion can throw: nothing, a few embers, or clods of dirt and the embers. */
export type Bits = "none" | "embers" | "dirt";
/** What the explosions of fire throw. */
export const BITS: Bits = "embers";
/** The colour of a clod of dirt. */
const CLOD: Rgb = [74, 56, 42];

/**
 * The bits an explosion throws: clods of dirt that tumble and fall, and a few embers that go out. Few and small, so
 * that they are seen as a part of the blast and not as a shower of points.
 *
 * @param time How long ago it went off, in milliseconds, and how long what it throws is seen.
 */
export function drawBits(
  context: CanvasRenderingContext2D,
  ball: { x: number; y: number; full: number; seed: number },
  time: number,
  lasts: number,
  bits: Bits = BITS
) {
  if (bits === "none" || time >= lasts) return;
  const { x, y, full, seed } = ball;
  const seconds = time / 1000;
  const of = Math.round(seed * 1e6);
  const row = Math.sqrt(full / 40);
  const path = (i: number, salt: number, speed: number) => {
    const angle = -Math.PI * (0.12 + 0.76 * chance(of, i, salt, 5));
    const fast = speed * row * (0.6 + 0.7 * chance(of, i, salt, 6));
    // Slowed by the air, and pulled down
    const way = (fast * (1 - Math.exp(-2.6 * seconds))) / 2.6;
    const edge = full * 0.55 * (1 - Math.exp(-14 * seconds));
    return {
      x: x + Math.cos(angle) * (edge + way),
      y: y + Math.sin(angle) * (edge + way) + 170 * row * seconds * seconds,
      vx: Math.cos(angle) * fast * Math.exp(-2.6 * seconds),
      vy: Math.sin(angle) * fast * Math.exp(-2.6 * seconds) + 340 * row * seconds
    };
  };
  context.save();
  if (bits === "dirt") {
    const count = Math.round(6 + Math.min(10, full / 9));
    for (let i = 0; i < count; i++) {
      const life = lasts * (0.75 + 0.25 * chance(of, i, 1, 7));
      const left = clamp((life - time) / (life * 0.35));
      if (left <= 0) continue;
      const at = path(i, 1, 260);
      const size = (0.7 + 1.5 * chance(of, i, 1, 8) ** 2) * Math.sqrt(row);
      const turn = chance(of, i, 1, 9) * 6 + seconds * 9 * (chance(of, i, 1, 10) - 0.5);
      context.globalAlpha = left;
      context.fillStyle = `rgb(${CLOD.map((part) => Math.round(part * (0.7 + 0.6 * chance(of, i, 1, 11)))).join()})`;
      context.beginPath();
      for (let corner = 0; corner < 5; corner++) {
        const angle = turn + (corner / 5) * 2 * Math.PI;
        const far = size * (0.65 + 0.6 * chance(of, i, corner, 12));
        context.lineTo(at.x + Math.cos(angle) * far, at.y + Math.sin(angle) * far);
      }
      context.fill();
    }
  }
  // Embers: short streaks along the way they fly, yellow at first and then dark red
  const embers = Math.round(4 + Math.min(6, full / 16));
  context.lineCap = "round";
  for (let i = 0; i < embers; i++) {
    const life = lasts * (0.5 + 0.45 * chance(of, i, 2, 7));
    const left = 1 - time / life;
    if (left <= 0) continue;
    const at = path(i, 2, 330);
    const [red, green, blue] = fireColor(0.25 + 0.65 * left);
    context.globalAlpha = Math.min(1, left * 1.8) * 0.9;
    context.strokeStyle = `rgb(${Math.round(red)}, ${Math.round(green)}, ${Math.round(blue)})`;
    context.lineWidth = (0.5 + 0.5 * chance(of, i, 2, 8)) * Math.sqrt(row);
    context.beginPath();
    context.moveTo(at.x, at.y);
    // The streak grows with the ball: a ball that has just gone off has no crown of rays
    const long = 0.016 * (1 - Math.exp(-9 * seconds));
    context.lineTo(at.x - at.vx * long, at.y - at.vy * long);
    context.stroke();
  }
  context.restore();
}
