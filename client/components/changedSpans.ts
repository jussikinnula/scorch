/**
 * The columns of a field that are to be drawn anew, as spans from a first column to the one after the last: each run
 * of columns that changed, with as many columns beside it as what is drawn of a column looks at, and the spans that
 * then touch joined into one.
 *
 * One span from the first changed column to the last drew all of the land between two holes that are dug far apart
 * at the same time, in each frame in which they grew: three diggers and four more shots at once cost a phone most of
 * its frames (issue 505).
 *
 * @param changed Whether a column changed.
 * @param beside How many columns on each side of a changed one are drawn with it.
 */
export function changedSpans(width: number, changed: (x: number) => boolean, beside: number) {
  const spans: [number, number][] = [];
  for (let x = 0; x < width; x++) {
    if (!changed(x)) continue;
    const last = spans[spans.length - 1];
    const [first, end] = [Math.max(0, x - beside), Math.min(width, x + 1 + beside)];
    if (last && first <= last[1]) last[1] = end;
    else spans.push([first, end]);
  }
  return spans;
}
