/**
 * The rainbow that a small rain cloud brings now and then on a day sky (issue 388), our own: the original has no
 * weather but the band of its storm. It is worked out as the light of the sun coming back from drops of water: for
 * each colour of the sunlight the angle at which a drop sends it back most strongly (bowAngle), the light that also
 * comes back inside that angle and fades away from it, blurred by the size of the sun and of the drops, and all of
 * the colours added up as the eye sees them (bowColours). So the colours melt into each other, red outside and violet
 * inside, pale where they overlap, and the sky is lighter inside the bow. A faint second bow stands further out with
 * its colours the other way round, and the sky between the two is a little darker (the dark band of Alexander).
 *
 * The bow stands opposite the sun, which is behind the one who looks: its middle is under the horizon, so it is at
 * most half a circle, and it is drawn behind the land. It adds light to the sky (it is drawn with "screen"), so it is
 * clear in front of a dark cloud and nearly gone where the sky is bright. It is painted once for a round and a size of
 * the screen, finely and dithered so that no steps are seen between its colours, and each frame only copies it.
 */
import type { Sky } from "../../shared/protocol";
import { hash } from "./stormCloud";

/** The looks of the bow on the trial page: how blurred, how strong, how strong its second bow and the dark band. */
export const BOW_LOOKS = ["pale", "natural", "vivid", "broad"] as const;
export type BowLook = (typeof BOW_LOOKS)[number];
interface BowStyle {
  /** How far the colours are blurred, in degrees: by the sun, half a degree wide, and by the size of the drops. */
  blur: number;
  /** How much light the brightest of the bow adds to the sky, from 0 to 1. */
  strength: number;
  /** How strong the second bow is, as a share of the first. */
  second: number;
  /** How much darker the sky is between the two bows. */
  band: number;
  /** How far apart the colours are, as a share of how far water spreads them: wider is easier to see on a small screen. */
  spread: number;
}
export const BOW_STYLES: Record<BowLook, BowStyle> = {
  pale: { blur: 0.5, strength: 0.2, second: 0.3, band: 0.04, spread: 1 },
  natural: { blur: 0.34, strength: 0.3, second: 0.4, band: 0.07, spread: 1 },
  vivid: { blur: 0.24, strength: 0.45, second: 0.45, band: 0.1, spread: 1 },
  broad: { blur: 0.4, strength: 0.34, second: 0.4, band: 0.07, spread: 1.7 }
};

/** Where the bow is seen: only where the rain is, or the whole arc, fainter away from the rain. */
export const BOW_PLACES = ["rain", "arc"] as const;
export type BowPlace = (typeof BOW_PLACES)[number];
/** How faint the arc is away from the rain, with BowPlace "arc". */
const ARC_AWAY = 0.35;

const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** The refractive index of water for light of a wavelength in nanometres (a fit of Cauchy's form to measurements). */
export const waterIndex = (nm: number) => 1.3245 + 3046 / (nm * nm);

/**
 * The angle from the point opposite the sun, in degrees, at which a drop sends back the most of the light of a
 * wavelength after so many reflections inside it: about 42 degrees for one (the first bow) and 51 for two (the
 * second), the angle of least deviation of Descartes.
 */
export function bowAngle(nm: number, reflections: 1 | 2) {
  const n = waterIndex(nm);
  const k = reflections;
  const incidence = Math.acos(Math.sqrt((n * n - 1) / (k * (k + 2))));
  const refraction = Math.asin(Math.sin(incidence) / n);
  const deviation = 2 * (incidence - refraction) + k * (Math.PI - 2 * refraction);
  return Math.abs(180 - (deviation * 180) / Math.PI);
}

/** How the eye sees light of a wavelength: the colour matching functions of CIE 1931, as fitted by Wyman, Sloan and Shirley. */
function eye(nm: number): [number, number, number] {
  const lobe = (mean: number, below: number, above: number) => {
    const t = (nm - mean) / (nm < mean ? below : above);
    return Math.exp(-0.5 * t * t);
  };
  return [
    1.056 * lobe(599.8, 37.9, 31.0) + 0.362 * lobe(442.0, 16.0, 26.7) - 0.065 * lobe(501.1, 20.4, 26.2),
    0.821 * lobe(568.8, 46.9, 40.5) + 0.286 * lobe(530.9, 16.3, 31.1),
    1.217 * lobe(437.0, 11.8, 36.0) + 0.681 * lobe(459.0, 26.0, 13.8)
  ];
}

/** The light of a body as hot as kelvin at a wavelength (Planck), as a share of that at 560 nm. */
function warmth(nm: number, kelvin: number) {
  const planck = (m: number) => 1 / (m ** 5 * (Math.exp(1.4388e7 / (m * kelvin)) - 1));
  return planck(nm) / planck(560);
}

/** The colour of the sunlight on each sky, as how hot it seems: the sun of a sunset is low, and red. */
const SUNLIGHT: Partial<Record<Sky, number>> = { plain: 5800, shaded: 5800, sunset: 2400 };

/** The angles from the point opposite the sun that the colours are worked out for, and how far apart, in degrees. */
export const BOW_FROM = 30;
export const BOW_TO = 60;
const BOW_STEP = 0.02;

/** How far inside the first bow and outside the second the light they add reaches, in degrees. */
const GLOW_INSIDE = 4;
const GLOW_OUTSIDE = 2.5;
/** How sharp the edge of a bow is before it is blurred, in degrees. */
const EDGE = 0.08;

/**
 * The light that a bow adds to the sky at an angle beyond (outside > 0) or before the angle of a colour: much just
 * at it and less further from it, on its own side, as the light that drops send back piles up at that angle.
 */
function caustic(outside: number, glow: number) {
  if (outside <= 0) return Math.exp(-((outside / EDGE) ** 2)) / Math.sqrt(EDGE);
  // Most of it close to the bow, and a faint glow further: the light of the drops that are seen there is not all of
  // the sky's, which the bow is drawn over
  return ((0.22 + 0.78 * Math.exp(-outside / 0.5)) * Math.exp(-outside / glow)) / Math.sqrt(outside + EDGE);
}

/** The colours of a bow as red, green and blue of light (not of the screen), from BOW_FROM degrees on, by BOW_STEP. */
export interface BowColours {
  light: Float32Array;
  /** How much darker the sky is at each angle, between the bows. */
  shade: Float32Array;
}

const colourMemo = new Map<string, BowColours>();

/**
 * Works out the light of the bows at each angle from the point opposite the sun, for a look and a sky: each
 * wavelength of the sunlight at its own angle, blurred, and seen by the eye. Balanced so that sunlight of the day is
 * white, and the brightest of the first bow is the strength of the look.
 */
export function bowColours(look: BowLook, sky: Sky): BowColours {
  const key = `${look} ${sky}`;
  const made = colourMemo.get(key);
  if (made) return made;
  const style = BOW_STYLES[look];
  const kelvin = SUNLIGHT[sky] ?? 5800;
  const count = Math.round((BOW_TO - BOW_FROM) / BOW_STEP) + 1;
  const xyz = new Float32Array(count * 3);
  const day = [0, 0, 0];
  // The blur, as a few samples of a bell curve
  const samples = 25;
  const blur = Array.from({ length: samples }, (_, s) => {
    const at = ((s / (samples - 1)) * 2 - 1) * 2.5 * style.blur;
    return { at, weight: Math.exp(-0.5 * (at / style.blur) ** 2) };
  });
  const total = blur.reduce((sum, { weight }) => sum + weight, 0);
  // The angle of each colour, its distance from that of yellow spread as the look has it
  const spread = (nm: number, reflections: 1 | 2) =>
    bowAngle(589, reflections) + (bowAngle(nm, reflections) - bowAngle(589, reflections)) * style.spread;
  for (let nm = 400; nm <= 700; nm += 4) {
    const seen = eye(nm);
    const sun = warmth(nm, kelvin);
    for (let c = 0; c < 3; c++) day[c] += seen[c] * warmth(nm, 5800);
    const [first, second] = [spread(nm, 1), spread(nm, 2)];
    for (let i = 0; i < count; i++) {
      const angle = BOW_FROM + i * BOW_STEP;
      let sum = 0;
      for (const { at, weight } of blur) {
        const a = angle + at;
        // The first bow: its light is inside it. The second: outside, with the colours the other way round
        sum += weight * (caustic(first - a, GLOW_INSIDE) + style.second * caustic(a - second, GLOW_OUTSIDE));
      }
      for (let c = 0; c < 3; c++) xyz[i * 3 + c] += (sum / total) * sun * seen[c];
    }
  }
  // From what the eye sees to the red, green and blue of the screen, in light, white for the sunlight of the day
  const toRgb = (x: number, y: number, z: number) => [
    3.2406 * x - 1.5372 * y - 0.4986 * z,
    -0.9689 * x + 1.8758 * y + 0.0415 * z,
    0.0557 * x - 0.204 * y + 1.057 * z
  ];
  const white = toRgb(day[0], day[1], day[2]);
  const light = new Float32Array(count * 3);
  let brightest = 0;
  for (let i = 0; i < count; i++) {
    const rgb = toRgb(xyz[i * 3], xyz[i * 3 + 1], xyz[i * 3 + 2]).map((v, c) => v / white[c]);
    // A colour purer than the screen can show is made paler, as the eye sees it in the sky, and never darker
    const low = Math.min(0, ...rgb);
    for (let c = 0; c < 3; c++) light[i * 3 + c] = rgb[c] - low;
    brightest = Math.max(brightest, ...rgb.map((v) => v - low));
  }
  // The ends fade out, so that nothing is cut at them
  const shade = new Float32Array(count);
  const [firstRed, secondRed] = [spread(700, 1), spread(700, 2)];
  for (let i = 0; i < count; i++) {
    const angle = BOW_FROM + i * BOW_STEP;
    const ends = smooth(BOW_FROM, BOW_FROM + 3, angle) * (1 - smooth(BOW_TO - 3, BOW_TO, angle));
    for (let c = 0; c < 3; c++) light[i * 3 + c] *= (style.strength / brightest) * ends;
    shade[i] = style.band * smooth(firstRed, firstRed + 1.2, angle) * (1 - smooth(secondRed - 1.6, secondRed, angle));
  }
  const colours = { light, shade };
  colourMemo.set(key, colours);
  return colours;
}

/** The light of the bows at an angle, read between the angles they are worked out for. */
export function bowAt(colours: BowColours, angle: number): [number, number, number, number] {
  const at = clamp((angle - BOW_FROM) / BOW_STEP, 0, colours.shade.length - 1.001);
  const i = Math.floor(at);
  const t = at - i;
  const { light, shade } = colours;
  const mix = (k: number, stride: number, of: Float32Array) =>
    of[i * stride + k] * (1 - t) + of[(i + 1) * stride + k] * t;
  return [mix(0, 3, light), mix(1, 3, light), mix(2, 3, light), mix(0, 1, shade)];
}

/** Light as it is written on the screen (sRGB), from 0 to 1. */
const encode = (value: number) =>
  value <= 0.0031308 ? 12.92 * value : 1.055 * Math.pow(Math.min(1, value), 1 / 2.4) - 0.055;

/**
 * Where the bow of a round stands, in pixels of the field: the point opposite the sun (its middle), under the
 * horizon, and how many pixels a degree is. A round has its own, from its seed: the middle is near the middle of the
 * field, so that a rain cloud that drifts across most of it has the bow behind it.
 */
export interface BowGeometry {
  x: number;
  y: number;
  degree: number;
}

/** How many rows of the original a degree is, and how high the sun is over the horizon, in degrees, on each sky. */
const DEGREE = 7.8;
const SUN_HEIGHT: Partial<Record<Sky, number>> = { plain: 9, shaded: 9, sunset: 2 };

export function bowGeometry(seed: number, sky: Sky, field: { width: number; height: number }): BowGeometry {
  const row = field.height / 440;
  const degree = DEGREE * row;
  return {
    x: field.width * (0.5 + 0.24 * (hash(seed, 1, 3884) - 0.5)),
    y: field.height + (SUN_HEIGHT[sky] ?? 9) * degree,
    degree
  };
}

/** A picture of the bows, its place on the field and how many of its pixels there are to one of the field. */
interface BowPicture {
  light: HTMLCanvasElement;
  shade: HTMLCanvasElement;
  left: number;
  top: number;
  unit: number;
  /** The same size, for the bows as they are seen now. */
  scratch: HTMLCanvasElement;
}

/** At most so many pixels of a picture of the bows to a row of the original: drawn larger, they stay smooth. */
const PAINT_MOST = 2;

const pictures = new Map<string, BowPicture | null>();

/**
 * Paints the bows on two pictures as large as the part of the field they are on: the light they add, on black
 * (drawn with "screen"), and the dark band between them (drawn over the sky). Dithered by a fixed noise, so that the
 * smallest step of the colours of the screen is not seen as a line.
 */
function paintBow(look: BowLook, sky: Sky, place: BowGeometry, field: { width: number; height: number }, unit: number) {
  const reach = BOW_TO * place.degree;
  const left = Math.max(0, Math.floor(place.x - reach));
  const right = Math.min(field.width, Math.ceil(place.x + reach));
  const top = Math.max(0, Math.floor(place.y - reach));
  const bottom = field.height;
  if (right <= left || bottom <= top) return null;
  const [wide, high] = [Math.ceil((right - left) * unit), Math.ceil((bottom - top) * unit)];
  const canvas = () => Object.assign(document.createElement("canvas"), { width: wide, height: high });
  const [light, shade, scratch] = [canvas(), canvas(), canvas()];
  const lit = light.getContext("2d");
  const dark = shade.getContext("2d");
  if (!lit || !dark) return null;
  const colours = bowColours(look, sky);
  const [glow, band] = [lit.createImageData(wide, high), dark.createImageData(wide, high)];
  for (let j = 0; j < high; j++) {
    const dy = top + (j + 0.5) / unit - place.y;
    for (let i = 0; i < wide; i++) {
      const at = (j * wide + i) * 4;
      glow.data[at + 3] = 255;
      const dx = left + (i + 0.5) / unit - place.x;
      const angle = Math.hypot(dx, dy) / place.degree;
      if (angle <= BOW_FROM || angle >= BOW_TO) continue;
      const [r, g, b, s] = bowAt(colours, angle);
      const dither = hash(i, j, 3885) - 0.5;
      glow.data[at] = Math.round(255 * encode(r) + dither);
      glow.data[at + 1] = Math.round(255 * encode(g) + dither);
      glow.data[at + 2] = Math.round(255 * encode(b) + dither);
      band.data[at + 3] = Math.round(255 * s + dither);
    }
  }
  lit.putImageData(glow, 0, 0);
  dark.putImageData(band, 0, 0);
  return { light, shade, scratch, left, top, unit };
}

function bowPicture(
  look: BowLook,
  sky: Sky,
  place: BowGeometry,
  field: { width: number; height: number },
  scale: number
) {
  if (typeof document === "undefined" || typeof ImageData === "undefined") return null;
  const unit = Math.min(scale, (PAINT_MOST * 440) / field.height);
  const key = [look, sky, place.x, place.y, place.degree, field.width, field.height, unit.toFixed(3)].join(" ");
  if (pictures.has(key)) return pictures.get(key) ?? null;
  const painted = paintBow(look, sky, place, field, unit);
  if (pictures.size > 1) pictures.delete(pictures.keys().next().value!);
  pictures.set(key, painted);
  return painted;
}

/** Where the rain is that the bow is seen in, in pixels of the field: across from left to right, and down from top. */
export interface RainPlace {
  left: number;
  right: number;
  top: number;
  /** How soft the sides of the rain are. */
  soft: number;
}

/**
 * Lays over a picture of the bows a mask of where they are seen: where the rain is, or (arc) the whole arc, fainter
 * away from it. White is seen and black not, or, for the dark band, the other way round in how clear it is.
 */
function maskBow(
  context: CanvasRenderingContext2D,
  picture: BowPicture,
  rain: RainPlace,
  place: BowPlace,
  light: boolean
) {
  const { left, top, unit } = picture;
  const { width, height } = picture.scratch;
  const x = (field: number) => (field - left) * unit;
  const away = place === "arc" ? ARC_AWAY : 0;
  const stops = (gradient: CanvasGradient, from: number, to: number, value: (t: number) => number) => {
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      gradient.addColorStop(clamp(from + (to - from) * t), colourOf(value(t)));
    }
  };
  const colourOf = (seen: number) =>
    light
      ? `rgb(${Math.round(255 * seen)}, ${Math.round(255 * seen)}, ${Math.round(255 * seen)})`
      : `rgba(0, 0, 0, ${seen})`;
  context.globalCompositeOperation = light ? "multiply" : "destination-in";
  const across = context.createLinearGradient(0, 0, width, 0);
  const [a, b, c, d] = [
    x(rain.left - rain.soft),
    x(rain.left + rain.soft),
    x(rain.right - rain.soft),
    x(rain.right + rain.soft)
  ];
  across.addColorStop(0, colourOf(away));
  if (width > 0) {
    stops(across, a / width, b / width, (t) => away + (1 - away) * t * t * (3 - 2 * t));
    stops(across, c / width, d / width, (t) => away + (1 - away) * (1 - t * t * (3 - 2 * t)));
  }
  across.addColorStop(1, colourOf(away));
  context.fillStyle = across;
  context.fillRect(0, 0, width, height);
  if (place === "rain") {
    // Under the cloud only, where the rain is
    const y = (rain.top - top) * unit;
    const soft = rain.soft * unit;
    const down = context.createLinearGradient(0, 0, 0, height);
    if (height > 0) stops(down, (y - soft) / height, (y + soft) / height, (t) => t * t * (3 - 2 * t));
    context.fillStyle = down;
    context.fillRect(0, 0, width, height);
  }
  context.globalCompositeOperation = "source-over";
}

/**
 * Draws the bows of a round, as strong as level (0 to 1, as they fade in and out), seen where the rain is, in pixels
 * of the field, over the sky and under the land, which is drawn after them.
 */
export function drawRainbow(
  context: CanvasRenderingContext2D,
  field: { width: number; height: number; scenery?: { sky: Sky; seed: number } },
  look: BowLook,
  place: BowPlace,
  level: number,
  rain: RainPlace,
  scale: number
) {
  if (!field.scenery || level <= 0) return;
  const { sky, seed } = field.scenery;
  const picture = bowPicture(look, sky, bowGeometry(seed, sky, field), field, scale);
  const scratch = picture?.scratch.getContext("2d");
  if (!picture || !scratch) return;
  const { width, height } = picture.scratch;
  const [x, y, w, h] = [picture.left, picture.top, width / picture.unit, height / picture.unit];
  context.save();
  context.globalAlpha = level;
  for (const light of [false, true]) {
    scratch.globalCompositeOperation = "copy";
    scratch.drawImage(light ? picture.light : picture.shade, 0, 0);
    maskBow(scratch, picture, rain, place, light);
    context.globalCompositeOperation = light ? "screen" : "source-over";
    context.drawImage(picture.scratch, x, y, w, h);
  }
  context.restore();
}
