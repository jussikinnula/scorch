import { describe, expect, it } from "vitest";

import { keptOf } from "./kept";

describe("what is kept of the pictures that were made", () => {
  it("does not grow beyond its number over a long game", () => {
    const kept = keptOf<string, number>(10);
    for (let round = 0; round < 30; round++) for (let i = 0; i < 7; i++) kept.set(`${round}|${i}`, i);
    expect(kept.size).toBe(10);
    // The last that were made are there, and those of the rounds before are let go
    expect(kept.get("29|0")).toBe(0);
    expect(kept.get("28|4")).toBe(4);
    expect(kept.has("28|3")).toBe(false);
  });

  it("lets go the one used the longest ago, not the one in use", () => {
    const kept = keptOf<string, string>(3);
    kept.set("flying", "a");
    for (let i = 0; i < 20; i++) {
      kept.set(`other ${i}`, "b");
      expect(kept.get("flying")).toBe("a");
    }
    expect(kept.size).toBe(3);
    expect(kept.has("other 19")).toBe(true);
    expect(kept.has("other 17")).toBe(false);
  });

  it("keeps one that is put in again under its key once", () => {
    const kept = keptOf<string, number>(2);
    kept.set("a", 1);
    kept.set("b", 2);
    kept.set("a", 3);
    expect(kept.size).toBe(2);
    kept.set("c", 4);
    expect(kept.has("b")).toBe(false);
    expect(kept.get("a")).toBe(3);
  });
});
