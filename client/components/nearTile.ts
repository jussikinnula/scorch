/**
 * What is drawn of the background of a close-up (issues 379 and 380). Its background is a tile larger than its canvas,
 * which moves under it as the close-up follows a finger or a shot. Drawing the whole tile each time the close-up left
 * it cost a phone held upright most of its frames whenever something happened: a close-up that follows a shot, or
 * glides back to the tank, leaves its tile many times a second, and the tile has three times the pixels of the canvas
 * (issue 504). So only the part of the tile that the canvas shows is drawn, when it is first shown, and what was
 * drawn is kept: when the tile moves, it takes what was drawn on it along.
 */

/** A part of a tile, in its pixels: from `left` and `top` up to, and not with, `right` and `bottom`. */
export interface TilePart {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const isEmpty = (part: TilePart) => part.right <= part.left || part.bottom <= part.top;

const covers = (outer: TilePart, inner: TilePart) =>
  inner.left >= outer.left && inner.top >= outer.top && inner.right <= outer.right && inner.bottom <= outer.bottom;

/** What two parts of a tile share, or null when they share nothing. */
export function sharedPart(one: TilePart | null, other: TilePart | null): TilePart | null {
  if (!one || !other) return null;
  const shared = {
    left: Math.max(one.left, other.left),
    top: Math.max(one.top, other.top),
    right: Math.min(one.right, other.right),
    bottom: Math.min(one.bottom, other.bottom)
  };
  return isEmpty(shared) ? null : shared;
}

/**
 * What to draw of a tile so that `need` is drawn on it, when `drawn` already is: the parts to draw, and what is drawn
 * after that. What is drawn stays one rectangle. While it holds what is needed, nothing changes. When it does not, it
 * grows to hold it, and where it grows, it grows `ahead` pixels further, as far as the tile reaches, so that a
 * close-up that moves on the same way does not draw a sliver in every frame. Before it grows, what is drawn more
 * than `beside` pixels from what is needed is let go: a strip beside it is then as long as what is needed, and not as
 * long as all that was ever drawn. A part that does not touch what is drawn takes its place: what lies between the
 * two is not drawn for it.
 *
 * @param drawn The part of the tile that is drawn, or null when nothing is.
 * @param size The size of the tile.
 */
export function partsToDraw(
  drawn: TilePart | null,
  need: TilePart,
  size: { width: number; height: number },
  ahead: number,
  beside = Infinity
): { drawn: TilePart; parts: TilePart[] } {
  const wanted = {
    left: Math.max(0, need.left),
    top: Math.max(0, need.top),
    right: Math.min(size.width, need.right),
    bottom: Math.min(size.height, need.bottom)
  };
  if (drawn && (isEmpty(wanted) || covers(drawn, wanted))) return { drawn, parts: [] };
  const kept = sharedPart(drawn, {
    left: wanted.left - beside,
    top: wanted.top - beside,
    right: wanted.right + beside,
    bottom: wanted.bottom + beside
  });
  const apart =
    !kept ||
    wanted.left > kept.right ||
    wanted.right < kept.left ||
    wanted.top > kept.bottom ||
    wanted.bottom < kept.top;
  if (apart || isEmpty(wanted)) return { drawn: wanted, parts: isEmpty(wanted) ? [] : [wanted] };
  const grown = {
    left: wanted.left < kept.left ? Math.max(0, wanted.left - ahead) : kept.left,
    top: wanted.top < kept.top ? Math.max(0, wanted.top - ahead) : kept.top,
    right: wanted.right > kept.right ? Math.min(size.width, wanted.right + ahead) : kept.right,
    bottom: wanted.bottom > kept.bottom ? Math.min(size.height, wanted.bottom + ahead) : kept.bottom
  };
  // The strips beside what is kept, as high as all of it will be, and those above and below it, as wide as it was
  const parts = [
    { left: grown.left, top: grown.top, right: kept.left, bottom: grown.bottom },
    { left: kept.right, top: grown.top, right: grown.right, bottom: grown.bottom },
    { left: kept.left, top: grown.top, right: kept.right, bottom: kept.top },
    { left: kept.left, top: kept.bottom, right: kept.right, bottom: grown.bottom }
  ];
  return { drawn: grown, parts: parts.filter((part) => !isEmpty(part)) };
}

/**
 * What is still drawn of a tile after it has moved `across` and `down` pixels with what was drawn on it, or null when
 * nothing of that is on the tile any more.
 */
export function movedPart(
  drawn: TilePart | null,
  across: number,
  down: number,
  size: { width: number; height: number }
): TilePart | null {
  if (!drawn) return null;
  const moved = {
    left: Math.max(0, drawn.left + across),
    top: Math.max(0, drawn.top + down),
    right: Math.min(size.width, drawn.right + across),
    bottom: Math.min(size.height, drawn.bottom + down)
  };
  return isEmpty(moved) ? null : moved;
}
