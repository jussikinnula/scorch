import { describe, expect, it } from "vitest";

import {
  coverOf,
  isNear,
  LANDINGS,
  lineAt,
  NUKE_EVERY,
  NUKE_PLACE,
  NUKE_TIME,
  nukeAt,
  nukeOf,
  PICTURE,
  shellAt,
  shotOf,
  shotsAt,
  SLOT,
  TANKS,
  visibleOf
} from "./scene";

describe("the place of the picture in a window", () => {
  it("is that of `center / cover`: the picture fills the window and is cropped from its middle", () => {
    expect(coverOf(PICTURE.width, PICTURE.height)).toEqual({ scale: 1, left: 0, top: 0 });
    // A window that is wider than the picture: the top and the bottom are cut off
    const wide = coverOf(3344, 941);
    expect(wide.scale).toBe(2);
    expect(wide.left).toBe(0);
    expect(wide.top).toBe(-941 / 2);
    // A phone held upright: the sides are cut off, and the middle of the picture is in the middle of the window
    const phone = coverOf(390, 844);
    expect(phone.scale).toBeCloseTo(844 / 941);
    expect(phone.top).toBeCloseTo(0);
    expect(phone.left + (PICTURE.width / 2) * phone.scale).toBeCloseTo(195);
  });

  it("is larger with a zoom, about the middle", () => {
    const cover = coverOf(PICTURE.width, PICTURE.height, 1.1);
    expect(cover.scale).toBeCloseTo(1.1);
    expect(cover.left + (PICTURE.width / 2) * cover.scale).toBeCloseTo(PICTURE.width / 2);
    expect(cover.top + (PICTURE.height / 2) * cover.scale).toBeCloseTo(PICTURE.height / 2);
  });

  it("tells what of the picture is in sight", () => {
    expect(visibleOf(PICTURE.width, PICTURE.height)).toEqual({ left: 0, top: 0, right: 1672, bottom: 941 });
    const phone = visibleOf(390, 844);
    expect(phone.right - phone.left).toBeCloseTo((390 * 941) / 844);
    expect((phone.left + phone.right) / 2).toBeCloseTo(PICTURE.width / 2);
  });

  it("keeps the guns of both tanks and the nuke in sight on a phone held upright, from 320 px", () => {
    for (const [width, height] of [
      [320, 568],
      [390, 844]
    ]) {
      const sight = visibleOf(width, height);
      for (const place of [...TANKS.map((tank) => tank.muzzle), NUKE_PLACE]) {
        expect(place.x).toBeGreaterThan(sight.left);
        expect(place.x).toBeLessThan(sight.right);
      }
    }
  });
});

describe("the lines of the picture", () => {
  it("are as high between two of their points as a straight line is", () => {
    const line = [
      { x: 0, y: 100 },
      { x: 100, y: 200 },
      { x: 200, y: 200 }
    ];
    expect(lineAt(line, 50)).toBe(150);
    expect(lineAt(line, 150)).toBe(200);
    expect(lineAt(line, -10)).toBe(100);
    expect(lineAt(line, 500)).toBe(200);
  });

  it("put the tank at the front on the near ground, and the sky and the far hills behind it", () => {
    expect(isNear(600, 800)).toBe(true);
    expect(isNear(600, 300)).toBe(false);
    for (const landing of LANDINGS) expect(isNear(landing.x, landing.y)).toBe(false);
  });
});

describe("the shots of the tanks", () => {
  it("are the same every time for the same moment", () => {
    for (let slot = 0; slot < 50; slot++) expect(shotOf(slot)).toEqual(shotOf(slot));
  });

  it("are fired by the tanks in turns, within their own stretch of time, to a place of that tank", () => {
    let shots = 0;
    for (let slot = 0; slot < 200; slot++) {
      const shot = shotOf(slot);
      if (!shot) continue;
      shots++;
      expect(shot.tank).toBe(slot % 2);
      expect(shot.at).toBeGreaterThanOrEqual(slot * SLOT);
      expect(shot.at).toBeLessThan((slot + 1) * SLOT);
      expect(shot.from).toEqual(TANKS[shot.tank].muzzle);
      expect(LANDINGS.some((landing) => landing.tank === shot.tank && landing.x === shot.to.x)).toBe(true);
    }
    // Now and then a tank does not fire, but mostly it does
    expect(shots).toBeGreaterThan(150);
    expect(shots).toBeLessThan(200);
  });

  it("land in what is in sight, where a tank has such a place", () => {
    const sight = visibleOf(390, 844);
    for (let slot = 0; slot < 100; slot++) {
      const shot = shotOf(slot, sight.left, sight.right);
      if (!shot) continue;
      expect(shot.to.x).toBeGreaterThan(sight.left);
      expect(shot.to.x).toBeLessThan(sight.right);
    }
  });

  it("fly an arc from the gun to where they land", () => {
    const shot = shotOf(0)!;
    expect(shellAt(shot, 0)).toEqual(shot.from);
    expect(shellAt(shot, 1)).toEqual(shot.to);
    const middle = shellAt(shot, 0.5);
    expect(middle.y).toBeCloseTo((shot.from.y + shot.to.y) / 2 - shot.arc);
  });

  it("are seen from when they are fired until their fire and smoke are gone", () => {
    const shot = shotOf(0)!;
    expect(shotsAt(shot.at - 1)).not.toContainEqual(shot);
    expect(shotsAt(shot.at + 1)).toContainEqual(shot);
    expect(shotsAt(shot.at + shot.flight + 1000)).toContainEqual(shot);
    expect(shotsAt(shot.at + 4 * SLOT)).not.toContainEqual(shot);
  });
});

describe("the nuke", () => {
  it("comes once in each long stretch of time, and is seen only for a few seconds", () => {
    for (let stretch = 0; stretch < 20; stretch++) {
      const at = nukeOf(stretch);
      expect(at).toBeGreaterThanOrEqual(stretch * NUKE_EVERY);
      expect(at + NUKE_TIME).toBeLessThan((stretch + 1) * NUKE_EVERY);
      expect(nukeAt(at - 1)).toBeNull();
      expect(nukeAt(at + 1)).toBe(at);
      expect(nukeAt(at + NUKE_TIME + 1)).toBeNull();
    }
    // Nothing whitens the page in its first seconds
    expect(nukeOf(0)).toBeGreaterThan(20000);
  });
});
