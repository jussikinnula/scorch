import {
  chance,
  EXPLOSION_TIME,
  FIRES,
  isNear,
  NAPALM_TIME,
  NUKE_PLACE,
  NUKE_TIME,
  nukeAt,
  PICTURE,
  shellAt,
  SHIMMERS,
  Shot,
  shotsAt,
  SMOKE_PIECES,
  TANKS
} from "./scene";

/**
 * The picture of the front page drawn alive on a canvas (issue 219): its fires flicker, embers rise, the air
 * shimmers, smoke drifts, the tanks fire, shells fly and explode, napalm burns and a nuke flashes. The picture
 * itself is drawn too, under all that: light can only be added to what is on the same canvas.
 *
 * What makes it look like a part of the painting is that most of it is made of the painting itself: the flames
 * are the fire of the picture drawn again over itself, brighter and a little moved, the shimmer is the picture
 * drawn a little aside, and the puffs of smoke are pieces of its own smoke. Only the shells, the flashes and the
 * explosions are new, and they are added as light, in the colours of the explosions of the game.
 */

/** How many pixels of the picture a pixel of the fire map is. */
const MAP = 2;
/** How wide a strip of the fire map is, in its pixels. */
const STRIP = 12;

/** The fire of a part of the picture alone: the rest of it shows through. */
interface FireMap {
  canvas: HTMLCanvasElement;
  /** The columns and the rows of the map that have fire in them. */
  columns: number[];
  rows: number[];
}

/** What is made of the picture once, when it has loaded. */
export interface Sprites {
  picture: CanvasImageSource;
  /** The fire of the far hills and the sky, and that of the near ground: the layers they are in move apart. */
  far: FireMap;
  near: FireMap;
  smoke: HTMLCanvasElement[];
}

/** The picture in layers by depth (client/front/layers.ts), each a canvas of the size of the picture. */
export interface Layers {
  sky: CanvasImageSource;
  hills: CanvasImageSource;
  near: CanvasImageSource;
}

const smooth = (from: number, to: number, value: number) => {
  const part = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return part * part * (3 - 2 * part);
};

/** How much a colour of the picture is fire, from 0 to 1: bright, and much more red than blue. */
export function fireness(red: number, green: number, blue: number) {
  return smooth(40, 140, red - blue) * smooth(160, 235, red) * smooth(40, 110, green);
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  return canvas;
}

/** The fire map of the near ground of the picture, or of the rest of it. */
function fireMap(picture: HTMLImageElement, near: boolean): FireMap | null {
  const canvas = canvasOf(PICTURE.width / MAP, PICTURE.height / MAP);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;
  const columns = new Float32Array(Math.ceil(canvas.width / STRIP));
  const rows = new Float32Array(Math.ceil(canvas.height / STRIP));
  for (let index = 0; index < data.length; index += 4) {
    const pixel = index / 4;
    const x = (pixel % canvas.width) * MAP;
    const y = Math.floor(pixel / canvas.width) * MAP;
    // The flashes of the guns are not fire that burns on: they are lit when a tank fires (drawSilence)
    const gun = Math.min(...TANKS.map((tank) => Math.hypot(x - tank.flash.x, y - tank.flash.y) / (tank.size * 1.5)));
    const amount =
      isNear(x, y) === near ? fireness(data[index], data[index + 1], data[index + 2]) * smooth(0.8, 1.1, gun) : 0;
    data[index + 3] = Math.round(amount * 255);
    columns[Math.floor(x / MAP / STRIP)] += amount;
    rows[Math.floor(y / MAP / STRIP)] += amount;
  }
  context.putImageData(image, 0, 0);
  // A strip with next to no fire in it is not drawn
  const lit = (sums: Float32Array) => [...sums.keys()].filter((strip) => sums[strip] > 4);
  return { canvas, columns: lit(columns), rows: lit(rows) };
}

/** Makes of the picture what the effects are drawn with. Null where there is no canvas to draw on. */
export function makeSprites(picture: HTMLImageElement): Sprites | null {
  const far = fireMap(picture, false);
  const near = fireMap(picture, true);
  if (!far || !near) return null;

  const smoke = SMOKE_PIECES.map((piece) => {
    const canvas = canvasOf(piece.width, piece.height);
    const puff = canvas.getContext("2d");
    if (!puff) return canvas;
    puff.drawImage(picture, piece.x, piece.y, piece.width, piece.height, 0, 0, canvas.width, canvas.height);
    // Its edge fades away, so that it has no corners
    puff.globalCompositeOperation = "destination-in";
    puff.translate(canvas.width / 2, canvas.height / 2);
    puff.scale(canvas.width / 2, canvas.height / 2);
    const fade = puff.createRadialGradient(0, 0, 0, 0, 0, 1);
    fade.addColorStop(0.25, "rgba(0, 0, 0, 1)");
    fade.addColorStop(1, "rgba(0, 0, 0, 0)");
    puff.fillStyle = fade;
    puff.fillRect(-1, -1, 2, 2);
    return canvas;
  });

  return { picture, far, near, smoke };
}

/** How a moment of the scene is drawn. */
export interface SceneOptions {
  /** When a nuke was set off by hand, in the time of the scene. */
  nuke?: number;
  /** The layers of the picture, when they move against each other. Without them the picture is drawn whole. */
  layers?: Layers | null;
}

/** What is in sight of the picture, in its pixels. */
interface Sight {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** How bright a fire is at a moment, from 0 to 1: it flickers, and not the same way everywhere. */
function flicker(now: number, where: number) {
  return (
    0.5 +
    0.25 * Math.sin(now * 0.0093 + where) +
    0.15 * Math.sin(now * 0.021 + where * 1.7) +
    0.1 * Math.sin(now * 0.043 - where * 1.3)
  );
}

function glow(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  stops: [number, string][],
  alpha = 1
) {
  if (alpha <= 0.003 || radius <= 0) return;
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  context.globalAlpha = Math.min(1, alpha);
  context.fillStyle = gradient;
  context.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  context.globalAlpha = 1;
}

/** The air over the largest fires: the picture drawn a little aside, in waves that rise. */
function drawShimmer(context: CanvasRenderingContext2D, sprites: Sprites, now: number, sight: Sight) {
  const tile = 20;
  for (const area of SHIMMERS) {
    if (area.x > sight.right || area.x + area.width < sight.left) continue;
    for (let y = 0; y < area.height; y += tile) {
      for (let x = 0; x < area.width; x += tile) {
        // Nothing at the edges of the area, the most in its middle: it has no border
        const reach =
          Math.sin((Math.PI * (x + tile / 2)) / area.width) * Math.sin((Math.PI * (y + tile / 2)) / area.height);
        const left = area.x + x;
        const top = area.y + y;
        const aside = 2.4 * reach * Math.sin(top * 0.09 + now * 0.0055 + Math.sin(left * 0.04 + now * 0.0011) * 2);
        const up = 1.2 * reach * Math.sin(top * 0.07 + now * 0.0043 + left * 0.03);
        context.globalAlpha = Math.min(1, reach * 2.5);
        context.drawImage(sprites.picture, left - aside, top - up, tile, tile, left, top, tile, tile);
      }
    }
  }
  context.globalAlpha = 1;
}

/**
 * Puffs of the smoke of the picture: those that drift slowly to the right across the sky, or those that rise
 * from the largest fire.
 */
function drawSmoke(context: CanvasRenderingContext2D, sprites: Sprites, now: number, risen: boolean) {
  const puffs = 12;
  for (let puff = 0; puff < puffs; puff++) {
    const sprite = sprites.smoke[puff % sprites.smoke.length];
    const rising = puff % 4 === 3;
    if (rising !== risen) continue;
    const lasts = (rising ? 16000 : 38000) + chance(puff * 3.1) * 22000;
    const time = now / lasts + chance(puff * 7.7);
    const round = Math.floor(time);
    const part = time - round;
    const seed = puff * 13.7 + round * 5.3;
    const size = (rising ? 0.7 : 0.9) + chance(seed + 1) * 0.7 + part * 0.35;
    let x: number;
    let y: number;
    if (rising) {
      x = 470 + chance(seed + 2) * 130 - part * 70;
      y = 430 - part * 230;
    } else {
      x = -150 + chance(seed + 2) * (PICTURE.width + 100) + part * (220 + chance(seed + 3) * 200);
      y = 40 + chance(seed + 4) * 300 + Math.sin(part * 5 + puff) * 12;
    }
    const width = sprite.width * size;
    const height = sprite.height * size;
    context.globalAlpha = Math.sin(Math.PI * part) * (rising ? 0.5 : 0.62);
    context.drawImage(sprite, x - width / 2, y - height / 2, width, height);
  }
  context.globalAlpha = 1;
}

/**
 * The fire of the picture, drawn again over itself as light: in columns that rise and fall, and in rows that
 * sway aside, each flickering in its own time. A column only moves up and down and a row only aside, so that
 * no gap or overlap shows between two of them.
 */
function drawFlames(context: CanvasRenderingContext2D, map: FireMap, now: number, sight: Sight) {
  const fire = map.canvas;
  const wide = STRIP * MAP;
  for (const column of map.columns) {
    const x = column * wide;
    if (x > sight.right || x + wide < sight.left) continue;
    const lift = 3 + 3 * Math.sin(x * 0.013 + now * 0.0045) + 1.5 * Math.sin(x * 0.031 - now * 0.0071);
    context.globalAlpha = 0.3 * (0.35 + 0.65 * flicker(now, x * 0.006));
    context.drawImage(fire, column * STRIP, 0, STRIP, fire.height, x, -lift, wide, PICTURE.height);
  }
  for (const row of map.rows) {
    const y = row * wide;
    if (y > sight.bottom || y + wide < sight.top) continue;
    const aside = 2.5 * Math.sin(y * 0.021 - now * 0.0038) + 1.2 * Math.sin(y * 0.05 + now * 0.0063);
    context.globalAlpha = 0.22 * (0.35 + 0.65 * flicker(now * 0.8, 40 + y * 0.008));
    context.drawImage(fire, 0, row * STRIP, fire.width, STRIP, aside, y, PICTURE.width, wide);
  }
  context.globalAlpha = 1;
}

const FIRE_GLOW: [number, string][] = [
  [0, "rgba(255, 150, 50, 0.55)"],
  [0.4, "rgba(255, 96, 24, 0.22)"],
  [1, "rgba(255, 60, 10, 0)"]
];

/**
 * The light of each fire on what is around it, which breathes slowly, and the embers that rise from it: of the
 * fires of the near ground, or of the others.
 */
function drawFires(context: CanvasRenderingContext2D, now: number, sight: Sight, near: boolean) {
  FIRES.forEach((fire, index) => {
    if (isNear(fire.x, fire.y) !== near) return;
    if (fire.x - fire.radius * 2 > sight.right || fire.x + fire.radius * 2 < sight.left) return;
    const breath = 0.5 + 0.5 * Math.sin(now * 0.0017 + index * 2.1) * Math.sin(now * 0.00071 + index);
    glow(
      context,
      fire.x,
      fire.y,
      fire.radius * 1.6,
      FIRE_GLOW,
      fire.strength * (0.12 + 0.3 * breath + 0.1 * flicker(now, index * 3))
    );
  });
  const embers = 90;
  for (let ember = 0; ember < embers; ember++) {
    const fire = FIRES[ember % FIRES.length];
    if (isNear(fire.x, fire.y) !== near) continue;
    const lasts = 2600 + chance(ember * 1.3) * 3200;
    const time = now / lasts + chance(ember * 9.1);
    const round = Math.floor(time);
    const part = time - round;
    const seed = ember * 17.3 + round * 3.9;
    const x =
      fire.x +
      (chance(seed) - 0.5) * fire.radius * 1.6 +
      part * (20 + chance(seed + 1) * 40) +
      Math.sin(part * 7 + ember) * 7;
    if (x < sight.left - 10 || x > sight.right + 10) continue;
    const y = fire.y + (chance(seed + 2) - 0.5) * fire.radius * 0.4 - part * (70 + chance(seed + 3) * 150);
    const size = 1.1 + chance(seed + 4) * 1.6;
    // It glows as it leaves the fire and cools as it rises
    context.globalAlpha = Math.sin(Math.PI * Math.sqrt(part)) * (0.55 + 0.45 * flicker(now * 2, ember));
    context.fillStyle = part < 0.4 ? "#ffd27a" : "#ff8a2a";
    context.fillRect(x - size / 2, y - size / 2, size, size);
  }
  context.globalAlpha = 1;
}

/** The colours of a blast of the game (EXPLOSION_COLORS in client/components/Field.tsx), with an edge that fades. */
const BLAST: [number, string][] = [
  [0, "#fff"],
  [0.35, "#ffe066"],
  [0.75, "rgba(240, 86, 42, 0.85)"],
  [1, "rgba(240, 86, 42, 0)"]
];
const LIGHT: [number, string][] = [
  [0, "rgba(255, 190, 110, 0.6)"],
  [0.35, "rgba(255, 120, 40, 0.22)"],
  [1, "rgba(255, 80, 20, 0)"]
];
const DUST: [number, string][] = [
  [0, "rgba(112, 66, 40, 0.9)"],
  [0.55, "rgba(104, 62, 38, 0.8)"],
  [1, "rgba(96, 58, 36, 0)"]
];

/**
 * The painted flash of a gun is dimmed while the gun is silent, as if it were only smoke that still glows, so
 * that it can flash when the tank fires.
 */
function drawSilence(context: CanvasRenderingContext2D, now: number, shots: Shot[], index: number) {
  const tank = TANKS[index];
  const last = shots.filter((shot) => shot.tank === index).pop();
  const age = last ? now - last.at : Infinity;
  // The flash is whole for a moment after a shot, and dims again in a second
  const dim = Math.min(1, Math.max(0, (age - 150) / 1000));
  glow(context, tank.flash.x, tank.flash.y, tank.size * 1.5, DUST, dim);
}

/** The flash of a gun, the light it throws around it and the smoke it leaves. */
function drawMuzzle(context: CanvasRenderingContext2D, shot: Shot, age: number) {
  const tank = TANKS[shot.tank];
  if (age > 2600) return;
  const flash = age < 50 ? age / 50 : Math.exp(-(age - 50) / 110);
  const light = age < 50 ? age / 50 : Math.exp(-(age - 50) / 320);
  glow(context, tank.flash.x, tank.flash.y, tank.size * 6, LIGHT, 0.9 * light);
  // A tongue of fire along the gun
  context.save();
  context.translate(tank.muzzle.x, tank.muzzle.y);
  context.rotate(tank.angle);
  context.scale(1.9, 0.8);
  glow(context, tank.size * 0.45, 0, tank.size * (0.6 + 0.5 * flash), BLAST, flash);
  context.restore();
  glow(context, tank.flash.x, tank.flash.y, tank.size * (0.5 + 0.5 * flash), BLAST, flash);
}

/** A shell on its way: a bright head and a tail of fire behind it, as the shells of the picture have. */
function drawShell(context: CanvasRenderingContext2D, shot: Shot, part: number) {
  // It flies away from the viewer, and gets smaller
  const size = 1 - 0.5 * part;
  const steps = 14;
  context.lineCap = "round";
  for (let step = 0; step < steps; step++) {
    const from = part - ((step + 1) / steps) * 0.3;
    const to = part - (step / steps) * 0.3;
    if (to <= 0) break;
    const a = shellAt(shot, Math.max(0, from));
    const b = shellAt(shot, to);
    context.globalAlpha = 0.85 * (1 - step / steps) ** 1.6;
    context.strokeStyle = step < 3 ? "#ffd27a" : "#ff7a22";
    context.lineWidth = Math.max(0.8, 3.2 * size * (1 - step / steps));
    context.beginPath();
    context.moveTo(a.x, a.y);
    context.lineTo(b.x, b.y);
    context.stroke();
  }
  context.globalAlpha = 1;
  const head = shellAt(shot, part);
  glow(context, head.x, head.y, 16 * size, LIGHT, 0.9);
  glow(context, head.x, head.y, 5 * size, BLAST, 1);
}

/** An explosion where a shell lands: the ball of the game, with sparks and light, as the ones of the picture have. */
function drawExplosion(context: CanvasRenderingContext2D, shot: Shot, age: number) {
  const part = age / EXPLOSION_TIME;
  if (part >= 1) return;
  const { x, y } = shot.to;
  const radius = shot.size * Math.min(1, part / 0.2) * (1 + 0.25 * part);
  glow(context, x, y, shot.size * 5, LIGHT, 0.9 * (1 - part) ** 2);
  glow(context, x, y - radius * 0.2, radius * 0.8, BLAST, 1 - part * part);
  // Smaller balls around it, so that it is not round
  for (let ball = 0; ball < 5; ball++) {
    const seed = shot.at * 0.01 + ball * 3.3;
    const angle = -Math.PI * chance(seed);
    const away = radius * (0.45 + 0.4 * chance(seed + 1));
    glow(
      context,
      x + Math.cos(angle) * away,
      y + Math.sin(angle) * away * 0.8,
      radius * (0.35 + 0.3 * chance(seed + 2)),
      BLAST,
      0.8 * (1 - part * part)
    );
  }
  // Sparks that fly up and aside
  context.lineCap = "round";
  const sparks = 11;
  for (let spark = 0; spark < sparks; spark++) {
    const seed = shot.at + spark * 7.1;
    const angle = -Math.PI * (0.08 + 0.84 * ((spark + chance(seed)) / sparks));
    const reach = shot.size * (0.6 + 1.7 * chance(seed + 1)) * Math.sqrt(part);
    const tail = reach * (0.55 + 0.3 * part);
    // They fall a little as they fly
    const fall = shot.size * 0.6 * part * part;
    context.globalAlpha = (1 - part) ** 1.5;
    context.strokeStyle = spark % 3 === 0 ? "#fff1b8" : "#ff9a3c";
    context.lineWidth = 1.4;
    context.beginPath();
    context.moveTo(x + Math.cos(angle) * tail, y + Math.sin(angle) * tail + fall);
    context.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach + fall);
    context.stroke();
  }
  context.globalAlpha = 1;
}

/** The flames of the picture that napalm burns with: the row of them in the valley, in the pixels of the picture. */
const NAPALM_FLAMES = { x: 456, y: 400, width: 384, height: 156 };

/**
 * Napalm that burns where its shell landed: the painted flames of the valley, small, on the far hill. They
 * spread from where the shell landed, flicker in columns as the fires of the picture do, and die down.
 */
function drawNapalm(context: CanvasRenderingContext2D, sprites: Sprites, shot: Shot, age: number, now: number) {
  const part = age / NAPALM_TIME;
  if (part >= 1) return;
  const spread = Math.min(1, age / 900);
  const alive = part < 0.6 ? 1 : 1 - (part - 0.6) / 0.4;
  const from = NAPALM_FLAMES;
  const width = shot.size * 4.6;
  const scale = width / from.width;
  const height = from.height * scale;
  glow(context, shot.to.x, shot.to.y - 6, width * 0.9, LIGHT, 0.8 * alive * (0.6 + 0.4 * flicker(now, shot.at)));
  const wide = STRIP * MAP;
  const strips = from.width / wide;
  // Every other fire is the mirror of the painted one
  const mirror = chance(shot.at) < 0.5;
  for (let strip = 0; strip < strips; strip++) {
    const where = (strip + 0.5) / strips - 0.5;
    if (Math.abs(where) * 2 > spread) continue;
    const column = mirror ? strips - 1 - strip : strip;
    const seed = shot.at * 0.001 + strip * 0.4;
    // Lower at the ends of the fire, and as it dies
    const tall = height * 1.5 * (1 - 0.5 * Math.abs(where)) * (0.4 + 0.6 * alive) * (0.85 + 0.3 * flicker(now, seed));
    const x = shot.to.x + where * width;
    const foot = shot.to.y + height * 0.12 + Math.abs(where) * shot.size * 0.5;
    context.globalAlpha = alive * (1 - Math.abs(2 * where) ** 3) * (0.65 + 0.35 * flicker(now * 1.2, seed * 2));
    context.drawImage(
      sprites.far.canvas,
      (from.x + column * wide) / MAP,
      from.y / MAP,
      STRIP,
      from.height / MAP,
      x - (wide * scale) / 2,
      foot - tall,
      wide * scale,
      tall
    );
  }
  context.globalAlpha = 1;
}

/** The dark smoke that an explosion leaves, which rises and thins out. */
function drawAfterSmoke(context: CanvasRenderingContext2D, sprites: Sprites, shot: Shot, age: number) {
  const lasts = shot.napalm ? NAPALM_TIME + 2500 : EXPLOSION_TIME + 2500;
  const part = (age - 250) / lasts;
  if (part <= 0 || part >= 1) return;
  const sprite = sprites.smoke[Math.floor(chance(shot.at) * sprites.smoke.length)];
  const size = (shot.size / 60) * (0.5 + part * 1.1);
  const width = sprite.width * size;
  const height = sprite.height * size;
  context.globalAlpha = 0.6 * Math.sin(Math.PI * Math.sqrt(part));
  context.drawImage(
    sprite,
    shot.to.x - width / 2 + part * 30,
    shot.to.y - height * 0.6 - part * shot.size * 2.4,
    width,
    height
  );
  context.globalAlpha = 1;
}

/**
 * A nuke behind the far hills: a flash that whitens the whole scene and fades, and a ball of fire that glows on
 * for a while. The flash is light added to the picture: under the dark gradient of the page it stays dim enough
 * for the page to be read.
 */
function drawNuke(context: CanvasRenderingContext2D, age: number, sight: Sight) {
  if (age < 0 || age >= NUKE_TIME) return;
  const flash = age < 90 ? age / 90 : Math.exp(-(age - 90) / 750);
  const glowing = Math.min(1, age / 90) * (1 - age / NUKE_TIME) ** 1.5;
  context.globalAlpha = 0.8 * flash;
  context.fillStyle = "#fff6e1";
  context.fillRect(sight.left, sight.top, sight.right - sight.left, sight.bottom - sight.top);
  context.globalAlpha = 1;
  glow(
    context,
    NUKE_PLACE.x,
    NUKE_PLACE.y,
    950,
    [
      [0, "rgba(255, 250, 235, 1)"],
      [0.12, "rgba(255, 225, 150, 0.75)"],
      [0.4, "rgba(255, 130, 50, 0.3)"],
      [1, "rgba(255, 80, 20, 0)"]
    ],
    0.95 * glowing
  );
  // The ball of fire grows and rises a little
  const grown = 1 - Math.exp(-age / 900);
  glow(context, NUKE_PLACE.x, NUKE_PLACE.y - 30 * grown, 40 + 85 * grown, BLAST, glowing);
}

/** How far the layers sway to each side, in pixels of the picture: the far ones more, and the near ground against them. */
const SWAY = { sky: 14, hills: 6, near: -3 };
/** How long a sway from side to side and back takes, in milliseconds. */
const SWAY_TIME = 44000;
/** How much larger the picture is drawn when its layers sway, so that no edge of them comes in sight. */
export const SWAY_ZOOM = 1.03;

/**
 * Draws a moment of the scene on a canvas: the picture, whole or in its layers, and its life. The context is
 * expected to be set so that a unit of it is a pixel of the picture (see `coverOf`); sight is what of the
 * picture is seen. Everything is drawn from the back to the front, so that smoke goes behind a hill.
 */
export function drawScene(
  context: CanvasRenderingContext2D,
  sprites: Sprites,
  now: number,
  sight: Sight,
  options: SceneOptions = {}
) {
  const { layers } = options;
  const shots = shotsAt(now, sight.left, sight.right);
  const swing = layers ? Math.sin((now / SWAY_TIME) * 2 * Math.PI) : 0;
  // What is drawn next is of a layer, and sways with it
  let moved = 0;
  const move = (sway: number) => {
    context.translate(sway * swing - moved, 0);
    moved = sway * swing;
  };
  context.globalCompositeOperation = "source-over";
  context.globalAlpha = 1;
  context.imageSmoothingQuality = "high";

  // The sky, and the smoke that drifts across it
  move(SWAY.sky);
  context.drawImage(layers ? layers.sky : sprites.picture, 0, 0, PICTURE.width, PICTURE.height);
  drawSmoke(context, sprites, now, false);

  // The far hills, with their fires and what lands on them
  move(SWAY.hills);
  if (layers) context.drawImage(layers.hills, 0, 0, PICTURE.width, PICTURE.height);
  drawShimmer(context, sprites, now, sight);
  drawSmoke(context, sprites, now, true);
  drawSilence(context, now, shots, 1);
  for (const shot of shots) drawAfterSmoke(context, sprites, shot, now - shot.at - shot.flight);
  // Light is added to what is drawn already
  context.globalCompositeOperation = "lighter";
  drawFlames(context, sprites.far, now, sight);
  drawFires(context, now, sight, false);
  for (const shot of shots) {
    const age = now - shot.at;
    if (shot.tank === 1) drawMuzzle(context, shot, age);
    if (age < shot.flight) continue;
    if (shot.napalm) {
      drawNapalm(context, sprites, shot, age - shot.flight, now);
      drawExplosion(context, shot, (age - shot.flight) * 1.6);
    } else drawExplosion(context, shot, age - shot.flight);
  }
  context.globalCompositeOperation = "source-over";

  // The near ground and the tank on it
  move(SWAY.near);
  if (layers) context.drawImage(layers.near, 0, 0, PICTURE.width, PICTURE.height);
  drawSilence(context, now, shots, 0);
  context.globalCompositeOperation = "lighter";
  drawFlames(context, sprites.near, now, sight);
  drawFires(context, now, sight, true);
  for (const shot of shots) if (shot.tank === 0) drawMuzzle(context, shot, now - shot.at);

  // What flies is in front of everything, and so is the flash of a nuke
  move(SWAY.hills);
  for (const shot of shots) {
    const age = now - shot.at;
    if (age < shot.flight) drawShell(context, shot, age / shot.flight);
  }
  move(0);
  const nukes = [nukeAt(now), options.nuke ?? null];
  for (const nuke of nukes) if (nuke !== null) drawNuke(context, now - nuke, sight);
  context.globalCompositeOperation = "source-over";
}
