/**
 * The dirt as the graphics chip reads it: a column of the field is a column of a small picture, and each of its pairs of
 * y a pixel in it, from the top down. A change of the dirt so sends a few kilobytes and not a picture of the field, and
 * the edges are sharp at every size of the screen. After the last pair of a column there are zeros.
 */
export interface Runs {
  width: number;
  /** How many pairs the column with the most of them has, at least one. */
  rows: number;
  pairs: Uint16Array;
}

export function packRuns(columns: readonly (readonly number[])[]): Runs {
  const width = columns.length;
  const rows = columns.reduce((most, column) => Math.max(most, column.length >> 1), 1);
  const pairs = new Uint16Array(width * rows * 2);
  columns.forEach((column, x) => {
    for (let i = 0; i + 1 < column.length; i += 2) {
      const at = (i / 2) * width * 2 + x * 2;
      pairs[at] = column[i];
      pairs[at + 1] = column[i + 1];
    }
  });
  return { width, rows, pairs };
}
