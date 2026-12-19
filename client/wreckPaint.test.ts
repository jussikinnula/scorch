import { describe, expect, it } from "vitest";

import { TANK_TYPES } from "../shared/protocol";
import { DEEP, lightTank, MATERIALS } from "./tankPaint";
import { lightWreck, shapeWreck, WRECK_LOOKS, WreckLook } from "./wreckPaint";

const wreck = (look: WreckLook, turret = true, plates = 0) => ({ look, turret, plates });
const filled = (on: ArrayLike<number>) => Array.from(on).filter(Boolean).length;

describe("the wrecks", () => {
  it.each(TANK_TYPES)("are a shape of their own for the type %s, in all three looks", (type) => {
    const shapes = WRECK_LOOKS.map((look) => shapeWreck(type, false, 4, wreck(look)));
    for (const shape of shapes) expect(filled(shape.on)).toBeGreaterThan(300);
    expect(filled(shapes[2].on)).toBeLessThan(filled(shapes[0].on));
    // Without its turret there is less of it, and the turret alone is something
    expect(filled(shapeWreck(type, false, 4, wreck("open", false)).on)).toBeLessThan(filled(shapes[1].on));
    expect(filled(shapeWreck(type, false, 4, wreck("burnt"), true).on)).toBeGreaterThan(50);
  });

  it.each(TANK_TYPES)("show the dark inside where the plates of the type %s were, the more the more flew", (type) => {
    for (const look of WRECK_LOOKS) {
      const dark = [0, 2, 6].map((plates) => {
        const { of } = shapeWreck(type, false, 4, wreck(look, true, plates));
        return Array.from(of).filter((material) => material === MATERIALS.indexOf(DEEP)).length;
      });
      expect(dark[1]).toBeGreaterThan(dark[0]);
      expect(dark[2]).toBeGreaterThan(dark[1]);
    }
  });

  it("stand on the ground at the back and at the front, where their tracks, wheels or walls stood", () => {
    for (const type of TANK_TYPES) {
      const { on, wide, high } = shapeWreck(type, false, 4, wreck("heap"));
      const ground = on.slice((high - 2) * wide, (high - 1) * wide);
      const third = Math.floor(wide / 3);
      expect(filled(ground.slice(0, third)), type).toBeGreaterThan(third * 0.15);
      expect(filled(ground.slice(wide - third)), type).toBeGreaterThan(third * 0.15);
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
    expect(light(lightWreck("tank", false, wreck("burnt"), false, 3))).toBeLessThan(
      0.6 * light(lightTank("tank", false, 3))
    );
  });
});
