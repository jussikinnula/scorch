/**
 * The picture of the front page (client/assets/front.jpg) as a scene: where its tanks, fires and hills are, in
 * the pixels of the picture, and what happens in it when it is alive (issue 219). Everything here is a function
 * of the time alone, with no state: the same moment always looks the same, so that a stretch of it can be
 * recorded frame by frame (tools/record-front-loop.mjs).
 */

export interface Point {
  x: number;
  y: number;
}

/** The size of the picture, in pixels. Every place below is in these. */
export const PICTURE = { width: 1672, height: 941 };

/** How the picture lies in a window: how many pixels of the window a pixel of it is, and where its corner is. */
export interface Cover {
  scale: number;
  left: number;
  top: number;
}

/**
 * The place of the picture in a box, as `background: center / cover` and `object-fit: cover` put it. With a
 * zoom the picture is that much larger, about its middle: its edges are then out of sight, and it can move.
 */
export function coverOf(width: number, height: number, zoom = 1): Cover {
  const scale = Math.max(width / PICTURE.width, height / PICTURE.height) * zoom;
  return { scale, left: (width - PICTURE.width * scale) / 2, top: (height - PICTURE.height * scale) / 2 };
}

/** What of the picture is in sight in a box: the rest is cut off by the crop. */
export function visibleOf(width: number, height: number, zoom = 1) {
  const cover = coverOf(width, height, zoom);
  return {
    left: (0 - cover.left) / cover.scale,
    top: (0 - cover.top) / cover.scale,
    right: (width - cover.left) / cover.scale,
    bottom: (height - cover.top) / cover.scale
  };
}

/** A number from 0 to 1 that looks random and is always the same for the same seed. */
export function chance(seed: number) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

/**
 * The two tanks: where the end of the gun is, where the middle of the painted flash is, which way the gun
 * points (in radians, 0 to the right, negative upwards) and how large the flash is.
 */
export const TANKS = [
  // The one at the front left
  { muzzle: { x: 820, y: 641 }, flash: { x: 849, y: 624 }, angle: -0.36, size: 58 },
  // The one on the hill at the right, which fires to the left
  { muzzle: { x: 984, y: 451 }, flash: { x: 946, y: 437 }, angle: Math.PI + 0.36, size: 40 }
];

/** Where a shell can land: on the far hills. The tank that fires there, and the radius of the explosion. */
export const LANDINGS = [
  { x: 1463, y: 409, tank: 0, size: 34 },
  { x: 1300, y: 468, tank: 0, size: 28 },
  { x: 1575, y: 420, tank: 0, size: 30 },
  { x: 1010, y: 389, tank: 0, size: 22 },
  { x: 753, y: 357, tank: 1, size: 30 },
  { x: 610, y: 360, tank: 1, size: 26 },
  { x: 255, y: 376, tank: 1, size: 26 },
  { x: 150, y: 398, tank: 1, size: 24 }
];

/** Where the picture burns: the middle of each fire, how far it reaches and how strong it is. */
export const FIRES = [
  { x: 560, y: 500, radius: 150, strength: 1 },
  { x: 760, y: 520, radius: 120, strength: 1 },
  { x: 665, y: 575, radius: 90, strength: 0.8 },
  { x: 100, y: 515, radius: 80, strength: 0.6 },
  { x: 110, y: 640, radius: 110, strength: 0.6 },
  { x: 215, y: 355, radius: 100, strength: 0.6 },
  { x: 753, y: 357, radius: 60, strength: 0.7 },
  { x: 1463, y: 409, radius: 80, strength: 0.9 },
  { x: 1270, y: 470, radius: 80, strength: 0.6 },
  { x: 1585, y: 512, radius: 100, strength: 0.6 },
  { x: 1500, y: 690, radius: 140, strength: 0.7 },
  { x: 980, y: 695, radius: 90, strength: 0.6 },
  { x: 1280, y: 852, radius: 130, strength: 0.5 }
];

/** The air over the largest fires, which shimmers with their heat. */
export const SHIMMERS = [
  { x: 440, y: 290, width: 440, height: 200 },
  { x: 1370, y: 290, width: 200, height: 130 }
];

/** Pieces of the smoke of the picture, which drift over it as puffs. */
export const SMOKE_PIECES = [
  { x: 1310, y: 25, width: 290, height: 195 },
  { x: 215, y: 140, width: 190, height: 140 },
  { x: 425, y: 280, width: 145, height: 125 },
  { x: 300, y: 0, width: 200, height: 90 }
];

/** The line where the far hills meet the sky, from the left edge to the right one. */
export const HORIZON: Point[] = [
  { x: 0, y: 403 },
  { x: 200, y: 373 },
  { x: 300, y: 381 },
  { x: 440, y: 372 },
  { x: 567, y: 353 },
  { x: 700, y: 373 },
  { x: 836, y: 400 },
  { x: 1003, y: 387 },
  { x: 1103, y: 393 },
  { x: 1230, y: 480 },
  { x: 1350, y: 440 },
  { x: 1469, y: 415 },
  { x: 1600, y: 420 },
  { x: 1672, y: 427 }
];

/**
 * The line where the near ground begins: the slope at the left, the tank at the front, and the ground in front of
 * the hill of the other tank. That hill is one slope from its top to the front, so the line crosses it where
 * the dust of the gun hides it.
 */
export const NEAR: Point[] = [
  { x: 0, y: 520 },
  { x: 200, y: 547 },
  { x: 333, y: 580 },
  { x: 460, y: 615 },
  { x: 500, y: 640 },
  { x: 740, y: 640 },
  { x: 800, y: 658 },
  { x: 900, y: 705 },
  { x: 1050, y: 745 },
  { x: 1300, y: 765 },
  { x: 1672, y: 745 }
];

/** How high a line of the picture is at a place from left to right. */
export function lineAt(line: Point[], x: number) {
  const after = line.findIndex((point) => point.x >= x);
  if (after <= 0) return line[after === 0 ? 0 : line.length - 1].y;
  const from = line[after - 1];
  const to = line[after];
  return from.y + ((to.y - from.y) * (x - from.x)) / (to.x - from.x);
}

/** Whether a place of the picture is of the near ground, and not of the far hills or the sky. */
export function isNear(x: number, y: number) {
  return y > lineAt(NEAR, x);
}

/** How often a tank may fire, in milliseconds: one shot in each such stretch at the most. */
export const SLOT = 5200;
/** How long the explosion of a shell is seen, and how long napalm burns after it, in milliseconds. */
export const EXPLOSION_TIME = 1200;
export const NAPALM_TIME = 7500;

/** A shot of a tank: when it is fired, from where and to where its shell flies, and for how long. */
export interface Shot {
  at: number;
  tank: number;
  from: Point;
  to: Point;
  flight: number;
  /** How high above the straight line the shell is at the middle of its way. */
  arc: number;
  /** The radius of its explosion. */
  size: number;
  /** Whether it is napalm, which burns where it lands. */
  napalm: boolean;
}

/**
 * The shot of a stretch of time, if there is one. The tanks take turns. A shell lands in what is in sight of
 * the picture (from left to right) when there is such a place, so that the action stays in a narrow window too.
 */
export function shotOf(slot: number, left = 0, right = PICTURE.width): Shot | null {
  if (chance(slot * 1.7 + 0.3) < 0.12) return null;
  const tank = ((slot % 2) + 2) % 2;
  const all = LANDINGS.filter((landing) => landing.tank === tank);
  const seen = all.filter((landing) => landing.x > left + 20 && landing.x < right - 20);
  const landings = seen.length > 0 ? seen : all;
  const to = landings[Math.floor(chance(slot * 2.9 + 1.1) * landings.length)];
  const from = TANKS[tank].muzzle;
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  return {
    at: slot * SLOT + 500 + chance(slot * 4.3 + 2.2) * 1800,
    tank,
    from,
    to: { x: to.x, y: to.y },
    flight: 800 + distance * 1.3,
    arc: 20 + distance * 0.09,
    size: to.size,
    napalm: chance(slot * 3.7 + 5.5) < 0.3
  };
}

/** The shots of which something is seen at a moment: flying, exploding or burning. */
export function shotsAt(now: number, left = 0, right = PICTURE.width): Shot[] {
  const slot = Math.floor(now / SLOT);
  const shots: Shot[] = [];
  for (let past = 3; past >= 0; past--) {
    const shot = shotOf(slot - past, left, right);
    if (!shot || now < shot.at) continue;
    if (now - shot.at < shot.flight + (shot.napalm ? NAPALM_TIME : EXPLOSION_TIME) + 2500) shots.push(shot);
  }
  return shots;
}

/** Where a shell is when a part of its flight (0 to 1) is behind it: an arc from the gun to where it lands. */
export function shellAt(shot: Pick<Shot, "from" | "to" | "arc">, part: number): Point {
  return {
    x: shot.from.x + (shot.to.x - shot.from.x) * part,
    y: shot.from.y + (shot.to.y - shot.from.y) * part - shot.arc * 4 * part * (1 - part)
  };
}

/** Over what time a nuke comes once, in milliseconds, and how long its flash and glow are seen. */
export const NUKE_EVERY = 70000;
export const NUKE_TIME = 6000;
/** Where the nuke goes off: behind the far hills in the middle, which is in sight in a narrow window too. */
export const NUKE_PLACE: Point = { x: 905, y: 392 };

/** When the nuke of a stretch of time goes off: rarely, and not at the same moment of each stretch. */
export function nukeOf(stretch: number) {
  return stretch * NUKE_EVERY + 25000 + chance(stretch * 6.1 + 0.9) * 30000;
}

/** When the nuke that is seen at a moment went off, or null when there is none. */
export function nukeAt(now: number): number | null {
  const at = nukeOf(Math.floor(now / NUKE_EVERY));
  return now >= at && now - at < NUKE_TIME ? at : null;
}
