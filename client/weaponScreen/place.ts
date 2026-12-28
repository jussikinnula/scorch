/** Where the screen beside the list of the weapons is, and which item is level with it, in pixels of the window. */

export interface Placed {
  id: string;
  top: number;
  bottom: number;
}

/** The item that is level with the middle of the screen, or the nearest to it. The first of them wins. */
export function levelWith(items: readonly Placed[], middle: number): string | null {
  let best: string | null = null;
  let least = Infinity;
  for (const { id, top, bottom } of items) {
    const away = Math.max(0, top - middle, middle - bottom);
    if (away < least) [best, least] = [id, away];
  }
  return best;
}

/**
 * How far down from its usual place the screen is, so that the last items are level with it too. In a tall window the
 * page ends before the list has gone up past the screen: there the screen slides down to the end of the list over
 * the last part of the scrolling. Elsewhere it does not move.
 *
 * @param middle Where the middle of the screen is in its usual place.
 * @param end Where its middle is at the end of the list, as the list is now.
 * @param left How much further the page can be scrolled.
 */
export function slideOf(middle: number, end: number, left: number) {
  const short = end - left - middle;
  return short <= 0 ? 0 : Math.round(short * Math.min(1, Math.max(0, 1 - left / short)));
}
