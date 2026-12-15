/** What is drawn by chance in the sounds, so that they are not the same every time. */

/** A factor of 1, more or less by at most a share, by chance: so that a sound is not the same every time. */
export function jitter(share: number, random: () => number = Math.random) {
  return 1 + (random() * 2 - 1) * share;
}

/**
 * Draws one of a number of steps in order, by chance, but none nearer than this to the one drawn before: so that two
 * in a row are never alike.
 *
 * @param before The step that was drawn before, or null when none was.
 */
export function drawApart(count: number, before: number | null, apart = 1, random: () => number = Math.random) {
  const left = Array.from({ length: count }, (_, step) => step).filter(
    (step) => before === null || Math.abs(step - before) >= apart
  );
  return left[Math.min(left.length - 1, Math.floor(random() * left.length))];
}
