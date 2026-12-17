import { describe, expect, it } from "vitest";

import { DEATH_BEAM, DEATH_BEAM_TIME } from "../../shared/sim/shots";
import { beamAt, strandAt } from "./plasmaBeam";

describe("the blue beam (issue 376)", () => {
  it("comes from the top down, burns and thins before it is out, for as long as the rules say", () => {
    expect(beamAt(30).down).toBeLessThan(0.3);
    expect(beamAt(200).down).toBe(1);
    expect(beamAt(1000)).toMatchObject({ down: 1, level: 1 });
    expect(beamAt(DEATH_BEAM_TIME - 60).wide).toBeLessThan(0.3);
    expect(beamAt(DEATH_BEAM_TIME - 1).level).toBeGreaterThan(0);
    expect(beamAt(DEATH_BEAM_TIME).level).toBe(0);
  });

  it("only fades in and out when less motion is asked for", () => {
    expect(beamAt(30, true)).toMatchObject({ down: 1, wide: 1 });
    expect(beamAt(30, true).level).toBeLessThan(0.1);
    expect(beamAt(1000, true)).toMatchObject({ down: 1, wide: 1, level: 1 });
  });

  it("has strands that wind clear of the tube in the air, and are held in the shaft in the dirt", () => {
    const widest = (held: number) =>
      [0, 1].map((index) =>
        Math.max(...Array.from({ length: 400 }, (_, y) => Math.abs(strandAt(index, y, 0.5, 7, () => held).x)))
      );
    for (const far of widest(1)) expect(far).toBeGreaterThan(DEATH_BEAM + 3);
    for (const far of widest(0.6)) expect(far).toBeLessThan(DEATH_BEAM + 2);
    // The one is on the other side of the tube from the other, and spins
    expect(strandAt(0, 100, 0.5, 7, () => 1)).not.toEqual(strandAt(0, 100, 0.6, 7, () => 1));
  });
});
