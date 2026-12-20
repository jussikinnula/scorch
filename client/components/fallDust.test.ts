import { describe, expect, it } from "vitest";

import type { FieldState } from "../../shared/protocol";
import { settleDirt } from "../sound/events";
import { dustPuffs, flyingDirt } from "./dirtSpray";
import { dirtOfWeapon, followHoles } from "./dirtWeapons";
import { FALL_LOOK, FALL_MOST, fallsDust, Landing, landingDust } from "./fallDust";

/** A field 1280 wide and 880 high (440 rows of two units) with flat ground from y 600 down. */
function makeField(): Pick<FieldState, "terrain" | "height" | "scenery"> {
  const terrain = Array.from({ length: 1280 }, () => [600, 880]);
  return { terrain, height: 880, scenery: { sky: "plain", ground: "earth", seed: 3, form: "classic" } };
}
const at = 1000;
/** Columns from x on, each with so much dirt fallen so far. */
const fallen = (from: number, count: number, amount = 20, drop = 40): Landing[] =>
  Array.from({ length: count }, (_, i) => ({ x: from + i, amount, drop }));

describe("the dust where falling dirt lands (issue 455)", () => {
  it("tells how much fell in each column and how far, from the terrain that is told", () => {
    const height = 100;
    const ground = () => Array.from({ length: 4 }, () => [60, 100]);
    const cave = ground();
    const landings: Landing[] = [];
    settleDirt(cave, [{ op: "carve", x: 1, y: 80, r: 1 }, { op: "settle" }], height, undefined, false, [], landings);
    // The column of the middle had 19 rows of dirt over a hole of 3: they fell 3
    expect(landings).toEqual([
      { x: 0, amount: 20, drop: 1 },
      { x: 1, amount: 19, drop: 3 },
      { x: 2, amount: 20, drop: 1 }
    ]);
  });

  it("raises a few puffs along a stretch where dirt landed, from the top of the ground after it, the same each time", () => {
    const field = makeField();
    const dust = landingDust(fallen(400, 60), field, at);
    expect(dust.length).toBeGreaterThanOrEqual(1);
    expect(dust.length).toBeLessThanOrEqual(FALL_LOOK.most);
    for (const { spray, start } of dust) {
      expect(spray.x).toBeGreaterThanOrEqual(400);
      expect(spray.x).toBeLessThan(460);
      expect(spray.y).toBe(600);
      expect(start).toBeGreaterThanOrEqual(at);
      expect(start).toBeLessThanOrEqual(at + 100);
    }
    // With a few crumbs that bounce off the top, thrown up from the ground
    const crumbs = flyingDirt(dust[0].spray, 0.15, 2, () => false, new Map());
    expect(crumbs.length).toBeGreaterThan(0);
    for (const crumb of crumbs) expect(crumb.y).toBeLessThan(600);
    // The same on every screen
    expect(landingDust(fallen(400, 60), field, at)).toEqual(dust);
  });

  it("makes larger puffs where more fell, and none for a trickle", () => {
    const field = makeField();
    const [small] = landingDust(fallen(400, 20, 8), field, at);
    const [large] = landingDust(fallen(400, 20, 60), field, at);
    expect(large.spray.size).toBeGreaterThan(small.spray.size);
    expect(landingDust(fallen(400, 3, 2), field, at)).toEqual([]);
  });

  it("keeps the puffs of a wide fall few, and fewer at a lower quality", () => {
    const field = makeField();
    // A nuke's worth: many stretches all along the field
    const wide = Array.from({ length: 30 }, (_, i) => fallen(i * 40, 30, 30)).flat();
    const full = landingDust(wide, field, at);
    expect(full.length).toBe(FALL_MOST);
    const less = landingDust(wide, field, at, { particles: 0.5 });
    expect(less.length).toBe(FALL_MOST / 2);
  });

  it("with less motion asked for, is a fainter haze that neither bursts out nor rises", () => {
    const field = makeField();
    const [moving] = landingDust(fallen(400, 40), field, at);
    const [still] = landingDust(fallen(400, 40), field, at, { soft: true });
    expect(still.spray.dust!).toBeLessThan(moving.spray.dust!);
    // Where each puff is does not change as time goes on, nor do they reach above the ground by more than a puff
    const early = dustPuffs(still.spray, 0.5, 0, 2, true);
    const late = dustPuffs(still.spray, 1.5, 0, 2, true);
    expect(late.map(({ x, y }) => [x, y])).toEqual(early.slice(0, late.length).map(({ x, y }) => [x, y]));
    for (const puff of early) expect(Math.abs(puff.y - still.spray.y)).toBeLessThan(still.spray.size);
  });

  it("does not raise it twice where the dirt over the tunnels of a digger fell: those raise their own", () => {
    const field = makeField();
    const hole = dirtOfWeapon({ x: 400, y: 600, radius: 4, weapon: "digger", at }).hole!;
    const landings = [...fallen(380, 40), ...fallen(1000, 40)];
    const fall = { at: at + 300, columns: landings.map(({ x }) => x), landings };
    const { sources, rest } = followHoles([hole], [fall], field);
    expect(sources.length).toBeGreaterThan(0);
    expect(rest).toHaveLength(1);
    expect(rest[0].columns.every((x) => x >= 1000)).toBe(true);
    expect(rest[0].landings!.every(({ x }) => x >= 1000)).toBe(true);
  });

  it("adds none to the dust of an Earth Disrupter, which its pulse raises all along the ground", () => {
    const field = makeField();
    const landings = fallen(400, 60);
    const fall = { at, columns: landings.map(({ x }) => x), landings };
    expect(fallsDust([fall], field)).toEqual(landingDust(landings, field, at));
    expect(fallsDust([fall], field, { pulsing: true })).toEqual([]);
    // From the ground after the fall, when the field that is drawn does not have it yet
    const after = field.terrain.map((column) => [...column]);
    after[430] = [590, 880];
    after[429] = after[431] = [590, 880];
    const told = fallsDust([{ ...fall, terrain: after }], field);
    expect(told.some(({ spray }) => spray.y === 590)).toBe(true);
  });
});
