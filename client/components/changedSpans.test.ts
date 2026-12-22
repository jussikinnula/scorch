import { describe, expect, it } from "vitest";

import { changedSpans } from "./changedSpans";

describe("the columns of the background that are drawn anew", () => {
  const of = (width: number, columns: number[], beside: number) =>
    changedSpans(width, (x) => columns.includes(x), beside);

  it("are none when no column changed", () => {
    expect(of(100, [], 2)).toEqual([]);
  });

  it("are the changed columns and those beside them, within the field", () => {
    expect(of(100, [40, 41, 42], 2)).toEqual([[38, 45]]);
    expect(of(100, [0], 2)).toEqual([[0, 3]]);
    expect(of(100, [99], 2)).toEqual([[97, 100]]);
  });

  it("are a span for each of two holes far apart, and not the land between them (#505)", () => {
    expect(of(1000, [100, 101, 900], 2)).toEqual([
      [98, 104],
      [898, 903]
    ]);
  });

  it("are one span where the columns beside two changes touch or overlap", () => {
    expect(of(100, [10, 14], 2)).toEqual([[8, 17]]);
    expect(of(100, [10, 15], 2)).toEqual([[8, 18]]);
    expect(of(100, [10, 16], 2)).toEqual([
      [8, 13],
      [14, 19]
    ]);
    // Dirt that falls in every other column is one span
    expect(of(100, [20, 22, 24, 26, 28], 2)).toEqual([[18, 31]]);
  });
});
