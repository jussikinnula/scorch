/**
 * The pictures that are drawn once on a canvas of their own and kept are in the memory of the graphics chip. When the
 * browser loses that memory (the driver is updated or starts again, for example), every one of them is empty from then
 * on: the land and the sky of a round were gone, and only what is drawn anew in each frame was left. The browser tells
 * of it on each canvas, and clears it for use again: then all that is kept is let go, and is made anew when it is next
 * asked for.
 *
 * What keeps a picture past the frame it is drawn in tells here how to let it go (lostPictures.test.ts looks after
 * that), or looks at `picturesLost`.
 */
const forgets: (() => void)[] = [];
const listeners = new Set<() => void>();
let lost = 0;

/** Tells how to let go what a module keeps, for as long as the page is open. */
export function onPicturesLost(forget: () => void) {
  forgets.push(forget);
}

/** How many times the pictures were lost: what was drawn when it was less is empty. */
export const picturesLost = () => lost;

/** Calls the listener after each time that the pictures were lost, until the returned function is called. */
export function followPicturesLost(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

// These events do not bubble, but the window hears them on their way to any canvas of the page. The modules of the
// pictures are in the workers too, which have no page
if (typeof window !== "undefined")
  window.addEventListener(
    "contextrestored",
    () => {
      lost++;
      forgets.forEach((forget) => forget());
      listeners.forEach((listener) => listener());
    },
    true
  );
