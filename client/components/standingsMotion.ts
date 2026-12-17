import { ROUND_PAUSE } from "../../shared/protocol";
import { formatMoney } from "../money";

/** How long after the end of a round the plate with its result appears, in milliseconds. */
export const RESULT_APPEARS = 800;
/**
 * How long the plate waits at the most for an explosion that is still seen (useResultPlate), in milliseconds from the
 * end of the round. Enough for the largest at the usual Scale; a nuke at a larger Scale is seen for longer than there is.
 */
export const RESULT_LATEST = 2000;
/** How long the new standings stand still at the least before the next round, in milliseconds, however late the plate came. */
export const RESULT_READ = 2000;

/**
 * When each part of the change starts and how long it is, in milliseconds from when the plate begins to appear: the
 * old standings are read, the sums count up, the rows go to their places, and the light comes to the one who leads.
 * All of it is over in a little more than two seconds, and sooner when the plate came late (paceOf).
 */
const TIMES = { read: 550, count: 800, move: 1200, moving: 750, light: 350 };
const ARRIVED = TIMES.move + TIMES.moving;
/** How long all of the change is at the usual pace. */
export const CHANGE_TIME = ARRIVED - 150 + TIMES.light;

/**
 * How many times its usual pace the change is played at, when the plate came so long after the end of the round: what a
 * late plate takes is taken from the change, and not from the time there is to read the new standings.
 */
export const paceOf = (waited: number) => Math.max(1, CHANGE_TIME / Math.max(1, ROUND_PAUSE - waited - RESULT_READ));

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** Where the numbers are on their way at a moment from when the plate begins to appear, from 0 to 1. */
export function shareAt(time: number) {
  const counted = clamp((time - TIMES.read) / TIMES.count);
  const moved = clamp((time - TIMES.move) / TIMES.moving);
  return { counted: 1 - Math.pow(1 - counted, 3), moved: moved * moved * (3 - 2 * moved) };
}

/** A number on its way. The sums run in tens, as the points do, and a round won is added in the middle of the count. */
export function countAt(kind: string | undefined, from: number, to: number, counted: number) {
  if (counted === 1) return to;
  if (kind === "wins") return counted > 0.8 ? to : from;
  return Math.round((from + (to - from) * counted) / 10) * 10;
}

interface Change {
  /** The ids of the players in the order before the round, and in that of now. */
  earlier: number[];
  ids: number[];
  /** Who led before the round, and who leads now. */
  led: ReadonlySet<number>;
  leads: ReadonlySet<number>;
  /** When the change starts (performance.now()): what should have been done by now is done at once. */
  since: number;
  /** How many times its usual pace it is played at (paceOf). */
  pace?: number;
}

/**
 * Plays what a round changed in a list that has the new standings in it already: each row starts from its old place
 * and each number from its old value. Only what the browser moves without laying out the page again is animated.
 * Nothing is played for those who ask for less motion.
 *
 * @returns Stops it, and leaves the list as it is now.
 */
export function playChange(list: HTMLElement, { earlier, ids, led, leads, since, pace = 1 }: Change) {
  if (typeof list.animate !== "function") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;

  const rows = new Map(
    [...list.children].map((row) => [Number((row as HTMLElement).dataset.player), row as HTMLElement])
  );
  const running: Animation[] = [];
  const gone = performance.now() - since;
  const play = (of: Element | null, frames: Keyframe[], at: number, duration: number, easing = "ease-out") => {
    if (of)
      running.push(
        of.animate(frames, { delay: at / pace - gone, duration: duration / pace, easing, fill: "backwards" })
      );
  };

  // Where a row was, from where it is: the rows are not all as high, as a long name takes two lines
  const first = rows.get(ids[0]);
  const second = rows.get(ids[1]);
  const gap = first && second ? second.offsetTop - first.offsetTop - first.offsetHeight : 0;
  let top = first?.offsetTop ?? 0;
  for (const id of earlier) {
    const row = rows.get(id);
    if (!row) continue;
    const way = top - row.offsetTop;
    top += row.offsetHeight + gap;
    if (way === 0) continue;
    // The one that rises goes over the others
    if (way > 0) row.style.zIndex = "2";
    const glide = "cubic-bezier(0.6, 0, 0.2, 1)";
    play(row, [{ transform: `translateY(${way}px)` }, { transform: "none" }], TIMES.move, TIMES.moving, glide);
    const lifted = [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }];
    play(row.querySelector(".standings__lift"), lifted, TIMES.move - 80, TIMES.moving + 160);
  }

  const appears = [{ opacity: 0 }, { opacity: 1 }];
  for (const [id, row] of rows) {
    const halo = row.querySelector(".standings__halo");
    const gilt = row.querySelector(".standings__gilt");
    if (led.has(id) && !leads.has(id)) {
      for (const light of [halo, gilt]) play(light, [{ opacity: 1 }, { opacity: 0 }], TIMES.move - 150, 300);
    } else if (!led.has(id) && leads.has(id)) {
      const grows = [
        { opacity: 0, transform: "scale(0.4)" },
        { opacity: 1, transform: "none" }
      ];
      play(halo, grows, ARRIVED - 150, TIMES.light);
      play(gilt, appears, ARRIVED - 150, TIMES.light);
    }
    play(row.querySelector(".standings__gain"), appears, TIMES.read - 150, 200);
    play(row.querySelector(".standings__move"), appears, ARRIVED - 100, 250);
  }

  const counts = [...list.querySelectorAll<HTMLElement>("[data-count]")];
  const places = [...list.querySelectorAll<HTMLElement>("[data-place]")].map((number) => ({
    number,
    from: earlier.indexOf(Number(number.closest<HTMLElement>("[data-player]")?.dataset.player)) + 1,
    to: Number(number.dataset.place)
  }));
  // A text that is the same is not written: each write makes the browser lay out the row again
  const put = (number: HTMLElement, text: string) => {
    if (number.textContent !== text) number.textContent = text;
  };
  const write = ({ counted, moved }: ReturnType<typeof shareAt>) => {
    for (const number of counts) {
      const { count, from, to } = number.dataset;
      const value = countAt(count, Number(from), Number(to), counted);
      put(number, count === "money" ? formatMoney(value) : String(value));
    }
    // The place is that of where the row is: it changes as the row passes the others
    for (const { number, from, to } of places) {
      put(number, String(from > 0 ? Math.round(from + (to - from) * moved) : to));
    }
  };
  let frame = 0;
  const step = () => {
    const share = shareAt((performance.now() - since) * pace);
    write(share);
    if (share.counted < 1 || share.moved < 1) frame = requestAnimationFrame(step);
  };
  step();

  return () => {
    cancelAnimationFrame(frame);
    running.forEach((animation) => animation.cancel());
    rows.forEach((row) => (row.style.zIndex = ""));
    write({ counted: 1, moved: 1 });
  };
}
