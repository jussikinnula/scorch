import { describe, expect, it } from "vitest";

import { LAND_FORMS, SKIES } from "../../shared/protocol";
import { generateFormedCavern, generateLand } from "../../shared/sim/landForms";
import { createRandom } from "../../shared/sim/random";
import type { Terrain } from "../../shared/sim/terrain";
import { QUALITIES } from "../quality";
import { CELL, GlowLight, glowBox, glowLights, glowShown, shadeGlow } from "./landGlow";
import type { Dead } from "./wrecks";

const HEIGHT = 200;
const look = { strength: 1, reach: 1, depth: 20 };
/** A field of columns whose surface is at a height given by a function of the column, resting on its bottom. */
const land = (width: number, top: (x: number) => number): Terrain =>
  Array.from({ length: width }, (_, x) => [top(x), HEIGHT]);
const point = (x: number, y: number, reach = 60): GlowLight => ({
  x,
  y,
  wide: 0,
  ys: null,
  reach,
  level: 1,
  color: [255, 140, 60]
});

/** The light of a light on a field, and a way to read it at a pixel of the field. */
function shaded(terrain: Terrain, light: GlowLight) {
  const box = glowBox(light, look, terrain.length, HEIGHT)!;
  const out = shadeGlow(terrain, HEIGHT, light, look, box, new Float32Array(box.columns * box.rows));
  return (x: number, y: number) => {
    const [c, r] = [Math.floor(x / CELL) - box.left, Math.floor(y / CELL) - box.top];
    return c < 0 || r < 0 || c >= box.columns || r >= box.rows ? 0 : out[r * box.columns + c];
  };
}

describe("the light of fires on the land at night (issue 466)", () => {
  it("is drawn only at night, and only at the qualities that light the land by its shape", () => {
    expect(SKIES.filter((sky) => glowShown(sky, QUALITIES.ultra))).toEqual(["stars", "cavern", "black"]);
    expect(glowShown("stars", QUALITIES.balanced)).toBe(true);
    expect(SKIES.some((sky) => glowShown(sky, QUALITIES.performance))).toBe(false);
    expect(glowShown(undefined, QUALITIES.ultra)).toBe(false);
  });

  it("lights the dirt near the light and never the sky over it", () => {
    const at = shaded(
      land(200, () => 120),
      point(100, 110)
    );
    for (let y = 0; y < 120; y++) expect(at(100, y)).toBe(0);
    expect(at(100, 121)).toBeGreaterThan(0.5);
    // Fading into the dirt, and gone at the depth it reaches
    expect(at(100, 135)).toBeLessThan(at(100, 121));
    expect(at(100, 121 + look.depth + CELL)).toBe(0);
  });

  it("fades with the distance, to nothing at its reach", () => {
    const at = shaded(
      land(240, () => 120),
      point(120, 110)
    );
    expect(at(150, 121)).toBeLessThan(at(122, 121));
    expect(at(150, 121)).toBeGreaterThan(0);
    expect(at(185, 121)).toBe(0);
  });

  it("is stronger on a slope that faces it than on one that turns from it", () => {
    // A hill whose top is at 160: its left side faces a light on the left, its right side turns from it
    const at = shaded(
      land(200, (x) => 100 + Math.abs(x - 160)),
      point(120, 100, 120)
    );
    const [facing, away] = [at(150, 111), at(170, 111)];
    expect(facing).toBeGreaterThan(away * 2);
    expect(away).toBeGreaterThan(0);
  });

  it("lights the underside of a roof from under it, as in the Cavern", () => {
    const cave: Terrain = Array.from({ length: 200 }, () => [0, 60, 150, HEIGHT]);
    const at = shaded(cave, point(100, 80));
    expect(at(100, 59)).toBeGreaterThan(0.3);
    // Nothing in the air between the roof and the ground
    for (let y = 61; y < 150; y++) expect(at(100, y)).toBe(0);
  });

  it("comes from the balls of fire, burning Napalm and burning wrecks, and not from what does not burn", () => {
    const terrain = land(400, () => 300);
    const ball = (weapon: string, radius = 40) => ({ x: 100, y: 300, radius, weapon, at: 1000 });
    const lights = (explosions: ReturnType<typeof ball>[], now = 1100) =>
      glowLights({ explosions, burns: [] }, [], terrain, now, "normal", null, true);
    expect(lights([ball("missile")])).toHaveLength(1);
    expect(lights([ball("riot-bomb")])).toHaveLength(0);
    // Not before it goes off, nor after its ball is gone
    expect(lights([ball("missile")], 900)).toHaveLength(0);
    expect(lights([ball("missile")], 60_000)).toHaveLength(0);
    const burn = { id: 1, x: 50, depths: [4, 6, 8, 6, 4], weapon: "napalm", at: 1000 };
    const burning = glowLights({ explosions: [], burns: [burn] }, [], terrain, 1400, "normal", null, true);
    expect(burning).toHaveLength(1);
    // The light stands in the flames, over the dirt where the Napalm lies
    expect(burning[0].y).toBeLessThan(300);
    const dead = (blew: number | null, cold = false) =>
      ({ end: {}, died: 0, blew, cold, ball: false, bits: [], buried: false }) as unknown as Dead;
    const tank = { x: 200, y: 300 };
    const wreck = (one: Dead) =>
      glowLights({ explosions: [], burns: [] }, [{ tank, one }], terrain, 3000, "normal", null, true);
    expect(wreck(dead(1000))).toHaveLength(1);
    // A wreck that has burnt out, or was one when the field was opened, gives none
    expect(wreck(dead(1000, true))).toHaveLength(0);
    expect(
      glowLights({ explosions: [], burns: [] }, [{ tank, one: dead(0) }], terrain, 60_000, "normal", null, true)
    ).toHaveLength(0);
  });

  it("comes from a nuke as its flash fades, so that the two do not light the ground twice", () => {
    const terrain = land(400, () => 300);
    const nuke = { x: 200, y: 300, radius: 150, weapon: "nuke", at: 1000 };
    const level = (now: number, flash: boolean) =>
      glowLights(
        { explosions: [nuke], burns: [] },
        [],
        terrain,
        now,
        "normal",
        flash ? { at: 1000, x: 200, y: 300, radius: 150, strength: 1 } : null,
        true
      )[0]?.level ?? 0;
    // At the brightest of the flash, hardly any
    expect(level(1045, true)).toBeLessThan(0.05);
    expect(level(1045, false)).toBeGreaterThan(0.5);
    // When the flash is over, as without it
    expect(level(1800, true)).toBeCloseTo(level(1800, false));
  });

  it("lights every form of the land and its Cavern only on the dirt, near the light", () => {
    const [width, height] = [640, 360];
    for (const form of LAND_FORMS)
      for (const terrain of [
        generateLand(form, width, height, createRandom(466)),
        generateFormedCavern(form, width, height, createRandom(466))
      ]) {
        const x = width / 2;
        const ground = terrain[x].find((top, i) => i % 2 === 0 && top > 0)!;
        const light = point(x, ground - 10, 80);
        const box = glowBox(light, look, width, height)!;
        const out = shadeGlow(terrain, height, light, look, box, new Float32Array(box.columns * box.rows));
        let lit = 0;
        for (let r = 0; r < box.rows; r++)
          for (let c = 0; c < box.columns; c++) {
            if (out[r * box.columns + c] <= 0) continue;
            lit++;
            const [cx, cy] = [(box.left + c + 0.5) * CELL, (box.top + r + 0.5) * CELL];
            const column = terrain[Math.floor(cx)];
            const inDirt = column.some((_, i) => i % 2 === 0 && column[i] <= cy && cy < column[i + 1]);
            expect(inDirt, `${form} at ${cx},${cy}`).toBe(true);
          }
        expect(lit, form).toBeGreaterThan(20);
      }
  });
});
