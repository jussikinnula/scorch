/**
 * Where the names and the speech bubbles go on a small field (issue 338). The field is scaled to its place on the
 * page, and what is written on it with it: on a phone the letters would be 4 pixels high. So they have a least size
 * on the screen, and as they then take more of the field than there is over each tank, they are moved out of the
 * way of each other, of the tanks and of the wind. Our own: the original has no names and no small screens.
 *
 * All the places here are in pixels of the field.
 */

/** How large the names and the bubbles are, in pixels of the field: what they are on a field that is not small. */
export const TEXT_SIZE = 15;

/** The smallest the names and the bubbles are on the screen, in pixels of the page. */
export const LEAST_TEXT = 10;

/** How large the wind is at the least, in pixels of the page. */
export const LEAST_WIND = 12;

/**
 * How many times larger than usual a text is drawn on the field, so that it is not too small to be read: 1 on a
 * field that is not small, and from there up evenly as the field gets smaller.
 *
 * @param scale How many pixels of the canvas a pixel of the field is.
 * @param ratio How many pixels of the canvas a pixel of the page is.
 */
export function textGrowth(scale: number, ratio: number, size = TEXT_SIZE, least = LEAST_TEXT) {
  return Math.max(1, (least * ratio) / (size * scale));
}

/** A rectangle on the field. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Something to find a place for: how large it is, and the tank it belongs to. */
export interface Wanted {
  id: number;
  width: number;
  height: number;
  /** The tank with what is drawn over it, such as its energy bar. */
  tank: Box;
}

/** Something that is in the way, and how bad it is to cover it. */
export interface Obstacle {
  box: Box;
  weight: number;
}

/** A line from a text to its tank. */
export interface Line {
  from: { x: number; y: number };
  to: { x: number; y: number };
}

const shared = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

const clamp = (value: number, from: number, to: number) => Math.max(from, Math.min(to, value));

/** Whether a line goes through a box. */
export function crosses({ from, to }: Line, box: Box) {
  let start = 0;
  let end = 1;
  for (const [at, way, low, high] of [
    [from.x, to.x - from.x, box.left, box.right],
    [from.y, to.y - from.y, box.top, box.bottom]
  ]) {
    if (way === 0) {
      if (at <= low || at >= high) return false;
      continue;
    }
    const [one, other] = [(low - at) / way, (high - at) / way];
    start = Math.max(start, Math.min(one, other));
    end = Math.min(end, Math.max(one, other));
  }
  return start < end;
}

/** The line from a text to its tank: from the nearest point of the text, as straight down or up as it can be. */
export function lineTo(tank: Box, box: Box, inset = 0): Line {
  const middle = (tank.left + tank.right) / 2;
  const room = Math.min(inset, (box.right - box.left) / 2);
  const x = clamp(middle, box.left + room, box.right - room);
  if (box.bottom <= tank.top) return { from: { x, y: box.bottom }, to: { x: middle, y: tank.top } };
  if (box.top >= tank.bottom) return { from: { x, y: box.top }, to: { x: middle, y: tank.bottom } };
  // Beside the tank
  const high = Math.min(inset, (box.bottom - box.top) / 2);
  const y = clamp((tank.top + tank.bottom) / 2, box.top + high, box.bottom - high);
  const right = box.left >= middle;
  return {
    from: { x: right ? box.left : box.right, y },
    to: { x: right ? tank.right : tank.left, y: clamp(y, tank.top, tank.bottom) }
  };
}

/** How much worse it is to cover a thing than to be far from the tank. */
const COVER = 60;
/** How much worse it is for the line to a tank to go through another text, in heights of the text. */
export const CROSS_LINE = 1.5;
/** The same for the tail of a bubble, which is wider and so covers more of what it goes through. */
export const CROSS_TAIL = 5;
/** How much worse it is to be under the tank than over it, in heights of the text: the names are looked for over it. */
const UNDER = 2;
/** How much worse a place far from the one it had is, in heights of the text, so that it does not jump between two as good. */
const KEPT = 0.4;

/**
 * The best place for one text: as near over its tank as there is room for it. What is considered is the place over the
 * tank, and those right beside, over or under each thing that is in the way. When there is no free place, it goes
 * where it covers the least.
 *
 * @param bounds What it must stay inside.
 * @param cross How bad it is for the line to its tank to go through another text (`CROSS_LINE`, `CROSS_TAIL`).
 * @param kept Where it was in the last frame, from the middle of the bottom of its tank.
 */
export function placeText(
  wanted: Wanted,
  obstacles: readonly Obstacle[],
  lines: readonly Line[],
  bounds: Box,
  gap: number,
  cross: number,
  kept?: { x: number; y: number }
): Box {
  const { width, height, tank } = wanted;
  const middle = (tank.left + tank.right) / 2;
  const x = (left: number) => clamp(left, bounds.left, Math.max(bounds.left, bounds.right - width));
  const y = (top: number) => clamp(top, bounds.top, Math.max(bounds.top, bounds.bottom - height));
  const natural = { left: x(middle - width / 2), top: y(tank.top - gap - height) };
  // With the tank at either end of the text, as a flag on its pole, the lines of the others pass beside it
  const edge = height / 2;
  const lefts = new Set([natural.left, x(middle - edge), x(middle + edge - width)]);
  const tops = new Set([natural.top, y(tank.bottom + gap)]);
  for (const { box } of obstacles) {
    lefts.add(x(box.right + gap)).add(x(box.left - gap - width));
    tops.add(y(box.top - gap - height)).add(y(box.bottom + gap));
  }
  let best: Box = { ...natural, right: natural.left + width, bottom: natural.top + height };
  let least = Infinity;
  /** How far over or under the tank a place is, which is the least it costs. */
  const far = (top: number) =>
    Math.max(0, tank.top - gap - top - height, top - gap - tank.bottom) + (top >= tank.bottom ? UNDER * height : 0);
  const had = kept && { left: x(middle + kept.x), top: y(tank.bottom + kept.y) };
  const look = (left: number, top: number) => {
    const right = left + width;
    // How far it is from the tank, and from where it would be straight over it
    const aside = Math.max(0, left - middle, middle - right);
    let cost = far(top) + 2 * aside + 0.15 * Math.abs(left - natural.left);
    if (had) cost += KEPT * Math.min(height, Math.abs(left - had.left) + Math.abs(top - had.top));
    if (cost >= least) return;
    const box = { left, top, right, bottom: top + height };
    for (const { box: other, weight } of obstacles) {
      const covered = shared(box, other);
      if (covered > 0) cost += weight * height * (4 + (COVER * covered) / (width * height));
      if (cost >= least) return;
    }
    const own = shared(box, tank);
    if (own > 0) cost += height * (4 + (COVER * own) / (width * height));
    const line = lineTo(tank, box, edge);
    if (aside > 0 || Math.abs(line.to.y - line.from.y) > 2 * gap) {
      for (const { box: other } of obstacles) if (crosses(line, other)) cost += cross * height;
    }
    for (const other of lines) if (crosses(other, box)) cost += cross * height;
    if (cost < least) [best, least] = [box, cost];
  };
  look(natural.left, natural.top);
  if (had) look(had.left, had.top);
  // The nearest rows first, so that the rest need no look when there is a place in them
  for (const { top, cost } of [...tops].map((top) => ({ top, cost: far(top) })).sort((a, b) => a.cost - b.cost)) {
    if (cost >= least) break;
    for (const left of lefts) look(left, top);
  }
  return best;
}

/** Where the texts were in the last frame, from the middle of the bottom of their tanks, by the id of the player. */
export type Kept = Map<number, { x: number; y: number }>;

/**
 * Finds a place for each of some texts, so that they cover neither each other nor what is in the way. Those that are
 * first find theirs first, and then each is moved once more, now that the places of all the others are known.
 */
export function placeTexts(
  wanted: readonly Wanted[],
  obstacles: readonly Obstacle[],
  bounds: Box,
  gap: number,
  cross = CROSS_LINE,
  kept: Kept = new Map()
): Map<number, Box> {
  const places = new Map<number, Box>();
  for (const pass of [0, 1]) {
    for (const one of wanted) {
      const others = [...places].filter(([id]) => id !== one.id);
      const texts = others.map(([, box]) => ({ box, weight: 1 }));
      const lines = others.map(([id, box]) => lineTo(wanted.find((other) => other.id === id)!.tank, box));
      const was = pass === 0 ? kept.get(one.id) : undefined;
      const stay = pass === 1 ? places.get(one.id)! : undefined;
      const middle = (one.tank.left + one.tank.right) / 2;
      const at = stay ? { x: stay.left - middle, y: stay.top - one.tank.bottom } : was;
      places.set(one.id, placeText(one, [...obstacles, ...texts], lines, bounds, gap, cross, at));
    }
  }
  kept.clear();
  for (const { id, tank } of wanted) {
    const box = places.get(id)!;
    kept.set(id, { x: box.left - (tank.left + tank.right) / 2, y: box.top - tank.bottom });
  }
  return places;
}

/** The places some texts have, and what they were placed by. */
export interface Placed {
  key: string;
  kept: Kept;
  places: Map<number, Box>;
}

export const nothingPlaced = (): Placed => ({ key: "", kept: new Map(), places: new Map() });

/**
 * The places of some texts in this frame: looked for again only when something they are placed by has moved by half a
 * pixel of the field, as most of the time nothing has.
 *
 * @param growth How many times larger than usual the texts are.
 * @param gap How far from each other and from the tanks they are.
 */
export function followTexts(
  placed: Placed,
  wanted: readonly Wanted[],
  obstacles: readonly Obstacle[],
  field: { width: number; height: number },
  growth: number,
  gap = growth,
  cross = CROSS_LINE
) {
  const told = (...sizes: number[]) => sizes.map((size) => Math.round(size * 2)).join();
  const of = ({ left, top, right, bottom }: Box) => told(left, top, right, bottom);
  const key = [
    `${growth} ${field.width} ${field.height}`,
    ...wanted.map((one) => `${one.id} ${told(one.width, one.height)} ${of(one.tank)}`),
    ...obstacles.map((one) => of(one.box))
  ].join("|");
  if (key !== placed.key) {
    const margin = 3 * growth;
    const bounds = { left: margin, top: margin, right: field.width - margin, bottom: field.height - margin };
    placed.places = placeTexts(wanted, obstacles, bounds, gap, cross, placed.kept);
    placed.key = key;
  }
  return placed.places;
}
