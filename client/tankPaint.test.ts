import { describe, expect, it } from "vitest";

import { PLAYER_COLORS } from "./colors";
import { litColor } from "./tankPaint";

/** The hue of a colour in degrees. */
function hue([r, g, b]: number[]) {
  const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
  const spread = most - least;
  const sixth = most === r ? (g - b) / spread : most === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
  return (sixth * 60 + 360) % 360;
}

describe("the light on the tanks on trial (issue 303)", () => {
  it("keeps every part in the hue of the player, from deep shadow to a gleam", () => {
    for (const color of PLAYER_COLORS) {
      const parts = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
      const linear = parts.map((part) => (part / 255) ** 2.2);
      for (const [share, grey, white] of [
        [1, 0, 0],
        [0.3, 0.09, 0],
        [0.6, 0.2, 0.1],
        [1.3, 0, 0.2]
      ]) {
        const away = Math.abs(((hue(litColor(linear, share, grey, white)) - hue(parts) + 540) % 360) - 180);
        expect(away, `${color} at ${share}, ${grey}, ${white}`).toBeLessThan(15);
      }
    }
  });

  it("is the colour itself in plain light, and darker with less of it", () => {
    const linear = [0x43, 0x63, 0xd8].map((part) => (part / 255) ** 2.2);
    expect(litColor(linear, 1, 0, 0)).toEqual([0x43, 0x63, 0xd8]);
    const sum = (parts: number[]) => parts.reduce((all, part) => all + part, 0);
    expect(sum(litColor(linear, 0.4, 0, 0))).toBeLessThan(sum(litColor(linear, 1, 0, 0)));
    expect(sum(litColor(linear, 1, 0, 0.3))).toBeGreaterThan(sum(litColor(linear, 1, 0, 0)));
  });
});
