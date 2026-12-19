import { afterEach, describe, expect, it, vi } from "vitest";

import { TANK_TYPES, TankState } from "../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS } from "../shared/sim/field";
import { MIDDLE_BARREL, SIDE_BARRELS, turretTip } from "../shared/sim/shots";
import { PLAYER_COLORS } from "./colors";
import { drawBarrels, drawTankBody, inLoops, lightTank, Lit, litColor } from "./tankPaint";
import { TANK_SHAPES } from "./tanks";

const rgb = (color: string) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
const linear = (color: string) => rgb(color).map((part) => (part / 255) ** 2.2);

/** The hue of a colour in degrees. */
function hue([r, g, b]: number[]) {
  const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
  const spread = most - least;
  const sixth = most === r ? (g - b) / spread : most === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
  return (sixth * 60 + 360) % 360;
}

/** How far a colour is from another in hue, in degrees. */
const hueAway = (one: number[], other: number[]) => Math.abs(((hue(one) - hue(other) + 540) % 360) - 180);

/** What a lit tank has at a pixel: the share of its colour, of grey, the white over it, and its cover. */
const pixel = ({ wide, values }: Lit, x: number, y: number) => values.slice((y * wide + x) * 4, (y * wide + x) * 4 + 4);

describe("the light on the tanks", () => {
  it("is the colour itself when plain, and darker with less of it and lighter with a gleam", () => {
    const blue = linear("#4363d8");
    expect(litColor(blue, 1, 0, 0)).toEqual([0x43, 0x63, 0xd8]);
    const sum = (parts: number[]) => parts.reduce((all, part) => all + part, 0);
    expect(sum(litColor(blue, 0.4, 0, 0))).toBeLessThan(sum(litColor(blue, 1, 0, 0)));
    expect(sum(litColor(blue, 1, 0, 0.3))).toBeGreaterThan(sum(litColor(blue, 1, 0, 0)));
  });

  it("keeps every part of every tank in the hue of its player", () => {
    for (const type of TANK_TYPES) {
      const { values } = lightTank(type, false, 1.5);
      for (const color of PLAYER_COLORS) {
        const [own, base] = [rgb(color), linear(color)];
        for (let at = 0; at < values.length; at += 4) {
          if (values[at + 3] === 0) continue;
          const seen = litColor(base, values[at], values[at + 1], values[at + 2]);
          // In what is nearly black or grey a hue is only the rounding of its parts
          if (Math.max(...seen) - Math.min(...seen) < 24) continue;
          expect(hueAway(seen, own), `${type} in ${color}: ${seen}`).toBeLessThan(15);
        }
      }
    }
  });

  it("falls from above: the top of a hull is lighter than what is under it, and from the left whichever way it faces", () => {
    // The long side of the Heavy tank: its deck, and the tracks at the ground
    const row = (lit: Lit, y: number) => {
      let sum = 0;
      for (let x = 10; x < lit.wide - 10; x++) sum += pixel(lit, x, y)[0];
      return sum;
    };
    for (const flipped of [false, true]) {
      const lit = lightTank("heavy", flipped, 3);
      expect(row(lit, 16)).toBeGreaterThan(row(lit, 33) * 2);
    }
    // The light comes a little from the left whichever way a tank faces, so a tank facing left is more than mirrored
    const [right, left] = [lightTank("bunker", false, 3), lightTank("bunker", true, 3)];
    const edge = (lit: Lit, x: number) => [27, 29, 31].reduce((sum, y) => sum + pixel(lit, x, y)[0], 0);
    expect(edge(right, 1)).toBeGreaterThan(edge(right, right.wide - 2));
    expect(edge(left, 1)).toBeGreaterThan(edge(left, left.wide - 2));
  });
});

describe("the shape of a painted tank", () => {
  const SCALE = 3;

  it("fills the box where it is hit and no more, with the outline of its shape", () => {
    for (const type of TANK_TYPES) {
      const lit = lightTank(type, false, SCALE);
      expect([lit.wide, lit.high]).toEqual([TANK_WIDTHS[type] * SCALE, TANK_HEIGHT * SCALE]);
      const { body, gear } = TANK_SHAPES[type];
      const loops = [...body, ...gear];
      for (let y = 0; y < lit.high; y++)
        for (let x = 0; x < lit.wide; x++) {
          const depth = Math.max(...loops.map((loop) => inLoops((x + 0.5) / SCALE, (y + 0.5) / SCALE, [loop])));
          const cover = pixel(lit, x, y)[3];
          // Inside the outline it is whole, outside of it there is nothing, and only its edge is smooth
          if (depth > 0.3) expect(cover, `${type} at ${x}, ${y}`).toBeCloseTo(1);
          if (depth < -0.3) expect(cover, `${type} at ${x}, ${y}`).toBe(0);
        }
      // It reaches every side of the box
      const most = (cells: number[]) => Math.max(...cells.map((cell) => lit.values[cell * 4 + 3]));
      const column = (x: number) => Array.from({ length: lit.high }, (_, y) => y * lit.wide + x);
      const line = (y: number) => Array.from({ length: lit.wide }, (_, x) => y * lit.wide + x);
      for (const cells of [column(0), column(lit.wide - 1), line(0), line(lit.high - 1)])
        expect(most(cells), type).toBeGreaterThan(0.5);
    }
  });

  it("is mirrored when the tank faces left", () => {
    for (const type of TANK_TYPES) {
      const [right, left] = [lightTank(type, false, SCALE), lightTank(type, true, SCALE)];
      for (let y = 0; y < right.high; y++)
        for (let x = 0; x < right.wide; x++)
          expect(Math.abs(pixel(right, x, y)[3] - pixel(left, right.wide - 1 - x, y)[3])).toBeLessThan(0.35);
    }
  });
});

/** A canvas that remembers the pictures put on it and the lines stroked on it, at a size of its own. */
function recorder(scale: number) {
  const images: { wide: number; high: number; at: number[] }[] = [];
  const lines: { width: number; from: number[]; to: number[]; tones: string[] }[] = [];
  let [from, to]: number[][] = [[], []];
  const context = {
    lineWidth: 1,
    strokeStyle: { tones: [] as string[] },
    getTransform: () => ({ a: scale, b: 0, c: 0, d: scale, e: 0, f: 0 }),
    setTransform() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    clip() {},
    beginPath() {},
    closePath() {},
    moveTo: (x: number, y: number) => void (from = [x, y]),
    lineTo: (x: number, y: number) => void (to = [x, y]),
    stroke() {
      lines.push({ width: this.lineWidth, from, to, tones: this.strokeStyle.tones });
    },
    createLinearGradient() {
      const tones: string[] = [];
      return { tones, addColorStop: (_: number, tone: string) => void tones.push(tone) };
    },
    createImageData: (wide: number, high: number) => ({ data: new Uint8ClampedArray(wide * high * 4) }),
    putImageData() {},
    drawImage: (image: HTMLCanvasElement, ...at: number[]) =>
      void images.push({ wide: image.width, high: image.height, at })
  };
  return { context: context as unknown as CanvasRenderingContext2D, images, lines };
}

/** Lets the canvases the pictures are painted on be recorders too, as the tests have no canvas to draw on. */
function withCanvases() {
  vi.stubGlobal("document", {
    createElement: () => ({ width: 0, height: 0, getContext: () => recorder(1).context })
  });
}

afterEach(() => void vi.unstubAllGlobals());

describe("drawTankBody", () => {
  it("puts the tank in the box where it is hit, on whole pixels of the canvas", () => {
    withCanvases();
    const canvas = recorder(2);
    drawTankBody(canvas.context, "heavy", 100.3, 100.1, "#e6194b");
    expect(canvas.images).toEqual([{ wide: 68, high: 24, at: [167, 176, 68, 24] }]);
  });

  it("draws the marks on the body last", () => {
    withCanvases();
    const canvas = recorder(2);
    const marks = vi.fn(() => expect(canvas.images).toHaveLength(1));
    drawTankBody(canvas.context, "tank", 100, 100, "#e6194b", 90, marks);
    expect(marks).toHaveBeenCalledOnce();
  });

  it("paints no more new tanks in a frame than allowed: the others are rough until a later frame, in the same place", () => {
    withCanvases();
    // A size of its own, so that no other test has painted these
    const frame = () => {
      const canvas = recorder(2.25);
      const allowance = { left: 1 };
      for (const type of ["tank", "car", "hover"] as const)
        drawTankBody(canvas.context, type, 100, 100, "#3cb44b", 60, undefined, allowance);
      return canvas.images;
    };
    const fine = [63, Math.ceil(34 * 2.25), 63];
    const rough = [28, 34, 28];
    const first = frame();
    expect(first.map(({ wide }) => wide)).toEqual([fine[0], rough[1], rough[2]]);
    expect(first.map(({ at }) => at[2])).toEqual(fine);
    expect(frame().map(({ wide }) => wide)).toEqual([fine[0], fine[1], rough[2]]);
    expect(frame().map(({ wide }) => wide)).toEqual(fine);
  });
});

describe("drawBarrels", () => {
  it("draws a barrel as one tube from the top of the turret to where the shot leaves, in the hue of the tank", () => {
    withCanvases();
    const canvas = recorder(2);
    const tank: TankState = { id: 0, x: 100, y: 100, angle: 70, power: 500, energy: 100, shield: 0, shieldMax: 0 };
    drawBarrels(canvas.context, "tank", tank.x, tank.y, tank.angle, "#4363d8");
    expect(canvas.lines).toHaveLength(1);
    const [tube] = canvas.lines;
    const tip = turretTip(tank, MIDDLE_BARREL);
    expect(tube.width).toBe(3.6);
    expect(tube.from).toEqual([100, 100 - TANK_HEIGHT]);
    expect(tube.to[0]).toBeCloseTo(tip.x);
    expect(tube.to[1]).toBeCloseTo(tip.y);
    const tones = tube.tones.map((tone) => tone.match(/\d+/g)!.map(Number));
    for (const tone of tones) expect(hueAway(tone, rgb("#4363d8")), `${tone}`).toBeLessThan(15);
    // Dark along both edges, and lightest between them
    const light = tones.map((tone) => tone.reduce((sum, part) => sum + part, 0));
    const most = Math.max(...light);
    expect(light[0]).toBeLessThan(most / 1.5);
    expect(light[light.length - 1]).toBeLessThan(most / 1.5);
  });

  it("gives a triple turret three barrels side by side, each ending where its missile leaves", () => {
    withCanvases();
    const canvas = recorder(2);
    const tank: TankState = { id: 0, x: 100, y: 100, angle: 70, power: 500, energy: 100, shield: 0, shieldMax: 0 };
    drawBarrels(canvas.context, "triple", tank.x, tank.y, tank.angle, "#4363d8");
    expect(canvas.lines).toHaveLength(3);
    // The two at the sides first, then the middle one over them
    const barrels = [...SIDE_BARRELS, MIDDLE_BARREL];
    canvas.lines.forEach((tube, at) => {
      expect(tube.from[0]).toBeCloseTo(100 + barrels[at].dx);
      expect(tube.from[1]).toBeCloseTo(100 - TANK_HEIGHT);
      const tip = turretTip(tank, barrels[at]);
      expect(tube.to[0]).toBeCloseTo(tip.x);
      expect(tube.to[1]).toBeCloseTo(tip.y);
    });
    expect(canvas.lines[0].from[0]).toBeLessThan(100);
    expect(canvas.lines[1].from[0]).toBeGreaterThan(100);
  });
});
