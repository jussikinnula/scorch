import { describe, expect, it } from "vitest";

import { DEFAULT_KINDS } from "./match";
import { defaultSoloSetup, restoreSoloSetup } from "./setup";

describe("what single player adds to a setup, as it is restored (#412)", () => {
  it("is the default for what is not an object", () => {
    for (const stored of [undefined, null, "x", 4]) expect(restoreSoloSetup(stored)).toEqual(defaultSoloSetup());
  });

  it("takes each valid part, and the default for the others", () => {
    const kinds = [...DEFAULT_KINDS];
    kinds[0] = "cyborg";
    kinds[1] = "dragon" as never;
    const restored = restoreSoloSetup({
      kinds,
      computers: { computersBuy: false, fastComputers: "yes", unknown: true },
      teams: [1, 1, 2, -1, 0.5]
    });
    expect(restored.kinds).toEqual(["cyborg", DEFAULT_KINDS[1], ...DEFAULT_KINDS.slice(2)]);
    expect(restored.computers).toEqual({ computersBuy: false, fastComputers: false });
    expect(restored.teams).toEqual([1, 1, ...defaultSoloSetup().teams.slice(2)]);
  });

  it("keeps the length of the lists of this version, whatever was stored", () => {
    const restored = restoreSoloSetup({ kinds: ["moron"], teams: Array(20).fill(1) });
    expect(restored.kinds).toHaveLength(DEFAULT_KINDS.length);
    expect(restored.teams).toHaveLength(DEFAULT_KINDS.length + 1);
  });
});
