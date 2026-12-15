import { describe, expect, it } from "vitest";

import { TANK_TYPES } from "../shared/protocol";
import { lightTank } from "./tankPaint";
import { lightWreck, shapeWreck, WreckLook } from "./wreckPaint";

const LOOKS: WreckLook[] = ["burnt", "open", "heap"];
const filled = (on: ArrayLike<number>) => Array.from(on).filter(Boolean).length;

describe("the wrecks", () => {
  it.each(TANK_TYPES)("are a shape of their own for the type %s, in all three looks", (type) => {
    const shapes = LOOKS.map((look) => shapeWreck(type, false, 4, look, true));
    for (const shape of shapes) expect(filled(shape.on)).toBeGreaterThan(300);
    expect(filled(shapes[2].on)).toBeLessThan(filled(shapes[0].on));
    // Without its turret there is less of it, and the turret alone is something
    expect(filled(shapeWreck(type, false, 4, "open", false).on)).toBeLessThan(filled(shapes[1].on));
    expect(filled(shapeWreck(type, false, 4, "burnt", true, true).on)).toBeGreaterThan(50);
  });

  it("stand on the ground over most of their width", () => {
    for (const type of TANK_TYPES) {
      const { on, wide, high } = shapeWreck(type, false, 4, "heap", true);
      expect(filled(on.slice((high - 2) * wide, (high - 1) * wide))).toBeGreaterThan(wide * 0.5);
    }
  });

  it("are much darker than the tank was", () => {
    const light = ({ values }: { values: ArrayLike<number> }) => {
      let sum = 0;
      let cover = 0;
      for (let i = 0; i < values.length; i += 4) {
        sum += values[i] * values[i + 3];
        cover += values[i + 3];
      }
      return sum / cover;
    };
    expect(light(lightWreck("tank", false, "burnt", true, false, 3))).toBeLessThan(
      0.6 * light(lightTank("tank", false, 3))
    );
  });
});
