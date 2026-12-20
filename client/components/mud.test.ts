import { describe, expect, it } from "vitest";

import type { FieldState, ShotState } from "../../shared/protocol";
import { applyTerrainOp, Terrain } from "../../shared/sim/terrain";
import { smoothedTop } from "./Field";
import {
  drawMud,
  dryingTime,
  followMud,
  MUD_CALM_DRYING,
  MUD_FLOWING,
  MUD_GRACE,
  MUD_LOOK,
  pourOf,
  streamColumns,
  wetness
} from "./mud";

const HEIGHT = 200;
/** A valley: the ground goes down from both sides to the middle of the field. */
const valley = (): Terrain => Array.from({ length: 100 }, (_, x) => [100 + 50 - Math.abs(x - 50), HEIGHT]);
const fieldOf = (terrain: Terrain): Pick<FieldState, "terrain" | "height" | "scenery"> => ({
  terrain,
  height: HEIGHT,
  scenery: { sky: "plain", ground: "earth", seed: 1 }
});
/** The terrain after Liquid Dirt is poured on it at a column, as the screen is told it: the changed columns are new. */
const poured = (terrain: Terrain, x: number, amount: number) => {
  const after = [...terrain];
  applyTerrainOp(after, { op: "pour", x, amount }, HEIGHT);
  return after;
};
const DRY = dryingTime(MUD_LOOK, false);

describe("the wet mud of Liquid Dirt (issue 459)", () => {
  it("is where Liquid Dirt pours out: a shot of it that has landed", () => {
    const shot = (weapon: string, landed?: true): ShotState => ({
      id: 1,
      owner: 0,
      weapon,
      x: 40.4,
      y: 120,
      ...(landed ? { landed } : {})
    });
    expect(pourOf([shot("liquid-dirt", true)])).toBe(40);
    expect(pourOf([shot("liquid-dirt")])).toBeNull();
    expect(pourOf([shot("napalm", true), shot("missile")])).toBeNull();
  });

  it("is only the new dirt, from the ground before it down", () => {
    const before = valley();
    let mud = followMud(null, fieldOf(before), 30, 0, DRY);
    const after = poured(before, 30, 300);
    mud = followMud(mud, fieldOf(after), 30, 16, DRY);
    const risen = after.map((column, x) => x).filter((x) => after[x][0] < before[x][0]);
    expect(risen.length).toBeGreaterThan(0);
    expect([...mud.columns.keys()].sort((a, b) => a - b)).toEqual(risen);
    for (const x of risen) expect(mud.columns.get(x)!.base).toBe(before[x][0]);
    // A column that keeps filling keeps the ground it had before the first of it
    const more = poured(after, 30, 300);
    mud = followMud(mud, fieldOf(more), 30, 32, DRY);
    expect(mud.columns.get(50)!.base).toBe(before[50][0]);
  });

  it("is not dirt that rises when nothing pours, nor dirt that was there", () => {
    const before = valley();
    let mud = followMud(null, fieldOf(before), null, 0, DRY);
    const filled = [...before];
    applyTerrainOp(filled, { op: "fill", x: 50, y: 150, r: 10 }, HEIGHT);
    mud = followMud(mud, fieldOf(filled), null, 16, DRY);
    expect(mud.columns.size).toBe(0);
    // Once it pours, a crater blown in the mud takes it with the dirt, and new dirt over it is not mud
    mud = followMud(mud, fieldOf(filled), 50, 32, DRY);
    const muddy = poured(filled, 50, 400);
    mud = followMud(mud, fieldOf(muddy), 50, 48, DRY);
    expect(mud.columns.has(50)).toBe(true);
    const blown = [...muddy];
    applyTerrainOp(blown, { op: "carve", x: 50, y: muddy[50][0], r: 30 }, HEIGHT);
    mud = followMud(mud, fieldOf(blown), null, 48 + MUD_GRACE + 1, DRY);
    expect(mud.columns.has(50)).toBe(false);
  });

  it("is none in a new round, whose land is not the dirt of a pour", () => {
    const before = valley();
    let mud = followMud(null, fieldOf(before), 30, 0, DRY);
    // Higher land everywhere, told while it still pours: the field of another round
    const next = before.map(([top]) => [top - 40, HEIGHT]);
    mud = followMud(mud, { ...fieldOf(next), scenery: { sky: "plain", ground: "earth", seed: 2 } }, 30, 16, DRY);
    expect(mud.columns.size).toBe(0);
  });

  it("takes in the last of the pour, told a moment after the shot is gone", () => {
    const before = valley();
    let mud = followMud(null, fieldOf(before), 30, 0, DRY);
    mud = followMud(mud, fieldOf(poured(before, 30, 300)), null, MUD_GRACE - 1, DRY);
    expect(mud.columns.size).toBeGreaterThan(0);
  });

  it("is wet while it flows, and dries into the dirt when it has stopped", () => {
    const column = { base: 150, wetAt: 1000 };
    expect(wetness(column, 1000 + MUD_FLOWING, DRY)).toBe(1);
    const half = wetness(column, 1000 + MUD_FLOWING + (DRY * 1000) / 2, DRY);
    expect(half).toBeGreaterThan(0.2);
    expect(half).toBeLessThan(0.8);
    expect(wetness(column, 1000 + MUD_FLOWING + DRY * 1000, DRY)).toBe(0);
    // Dry, it is dirt like any other, and no longer followed
    const before = valley();
    let mud = followMud(null, fieldOf(before), 30, 0, DRY);
    mud = followMud(mud, fieldOf(poured(before, 30, 300)), 30, 1, DRY);
    mud = followMud(mud, fieldOf(mud.of), null, 2 + MUD_FLOWING + DRY * 1000, DRY);
    expect(mud.columns.size).toBe(0);
  });

  it("dries slowly when less motion is asked for", () => {
    expect(dryingTime(MUD_LOOK, true)).toBe(MUD_LOOK.dry * MUD_CALM_DRYING);
    expect(MUD_CALM_DRYING).toBeGreaterThan(1);
  });

  it("runs as a film from where it pours down to where it gathers", () => {
    const before = valley();
    let mud = followMud(null, fieldOf(before), 30, 0, DRY);
    const after = poured(before, 30, 300);
    mud = followMud(mud, fieldOf(after), 30, 16, DRY);
    const film = streamColumns(mud, after, HEIGHT, false);
    const first = Math.min(...mud.columns.keys());
    // From the column it pours at to the edge of the mud, downhill only
    expect(film).toContain(30);
    expect(film.every((x) => x >= 30 && x < first)).toBe(true);
    expect(film).toHaveLength(first - 30);
    mud = followMud(mud, fieldOf(after), null, 32, DRY);
    expect(streamColumns(mud, after, HEIGHT, false)).toEqual([]);
  });

  it("changes nothing of the terrain: it is only drawn", () => {
    const before = valley();
    const after = poured(before, 30, 300);
    const told = JSON.stringify(after);
    Object.freeze(before);
    Object.freeze(after);
    after.forEach((column) => Object.freeze(column));
    let mud = followMud(null, fieldOf(before), 30, 0, DRY);
    mud = followMud(mud, fieldOf(after), 30, 16, DRY);
    const calls: string[] = [];
    const context = new Proxy(
      {},
      {
        get: (_, name) =>
          name === "fill" || name === "save" || name === "restore" ? () => calls.push(String(name)) : () => {},
        set: () => true
      }
    ) as unknown as CanvasRenderingContext2D;
    const path = globalThis.Path2D;
    globalThis.Path2D = class {
      moveTo() {}
      lineTo() {}
      closePath() {}
    } as unknown as typeof Path2D;
    try {
      drawMud(context, mud, fieldOf(after), MUD_LOOK, 100, false, smoothedTop);
    } finally {
      globalThis.Path2D = path;
    }
    expect(calls).toContain("fill");
    expect(JSON.stringify(after)).toBe(told);
    // Nothing is drawn without a look
    calls.length = 0;
    drawMud(context, mud, fieldOf(after), null, 100, false, smoothedTop);
    expect(calls).toEqual([]);
  });
});
