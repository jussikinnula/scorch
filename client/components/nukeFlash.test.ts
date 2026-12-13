import { describe, expect, it } from "vitest";

import { Flash, FLASH_REST, FLASH_TIME, flashLevel, followFlash } from "./nukeFlash";

const boom = (weapon: string, at: number, x = 300, radius = 150) => ({ x, y: 200, radius, weapon, at });

/** The flashes that begin while the explosions go off, followed frame by frame as a field draws them. */
function flashesOver(explosions: ReturnType<typeof boom>[], until: number) {
  let flash: Flash | null = null;
  const begun: Flash[] = [];
  for (let now = 0; now <= until; now += 1000 / 60) {
    const next: Flash | null = followFlash(flash, explosions, now);
    if (next && next.at !== flash?.at) begun.push(next);
    flash = next;
  }
  return begun;
}

describe("the flash of a nuke", () => {
  it("is one short pulse: up at once, then down to nothing, never up again", () => {
    expect(flashLevel(-1)).toBe(0);
    expect(flashLevel(0)).toBe(0);
    const levels = Array.from({ length: Math.ceil(FLASH_TIME / 5) + 2 }, (_, i) => flashLevel(i * 5));
    const top = levels.indexOf(Math.max(...levels));
    expect(levels[top]).toBeCloseTo(1, 1);
    expect(top * 5).toBeLessThanOrEqual(50);
    // Rises to the top and only falls after it
    for (let i = 1; i < levels.length; i++) {
      if (i <= top) expect(levels[i]).toBeGreaterThanOrEqual(levels[i - 1]);
      else expect(levels[i]).toBeLessThanOrEqual(levels[i - 1]);
    }
    expect(flashLevel(FLASH_TIME)).toBe(0);
    // Mostly gone in a third of a second
    expect(flashLevel(350)).toBeLessThan(0.2);
  });

  it("comes for the nuclear weapons only, and a Nuke flashes brighter than a Baby Nuke", () => {
    expect(flashesOver([boom("missile", 100)], 1000)).toEqual([]);
    expect(flashesOver([boom("napalm", 100)], 1000)).toEqual([]);
    const [baby] = flashesOver([boom("baby-nuke", 100)], 1000);
    const [nuke] = flashesOver([boom("nuke", 100)], 1000);
    expect(baby.at).toBe(100);
    expect(nuke.strength).toBe(1);
    expect(baby.strength).toBeLessThan(nuke.strength);
  });

  it("is one for the nine warheads of a Death's Head, at their middle and as wide as all of them", () => {
    const warheads = Array.from({ length: 9 }, (_, i) =>
      boom("deaths-head", 100 + Math.abs(i - 4) * 40, 140 + i * 40, 70)
    );
    const begun = flashesOver(warheads, 2000);
    expect(begun).toHaveLength(1);
    expect(begun[0].at).toBe(100);
    let flash: Flash | null = null;
    for (let now = 0; now <= 400; now += 16) flash = followFlash(flash, warheads, now);
    expect(flash!.x).toBeCloseTo(300);
    expect(flash!.radius).toBeCloseTo(160 + 70);
  });

  it("is one for a chain: the tanks a nuke destroys blow up as nukes after it, and do not flash again", () => {
    const chain = [boom("nuke", 100), boom("baby-nuke", 1350, 200), boom("nuke", 1650, 420)];
    expect(flashesOver(chain, 4000)).toHaveLength(1);
  });

  it("comes again for a nuke after the rest, at most a flash in three seconds", () => {
    const begun = flashesOver([boom("nuke", 100), boom("nuke", 100 + FLASH_REST + 500)], 8000);
    expect(begun.map((flash) => flash.at)).toEqual([100, 100 + FLASH_REST + 500]);
  });

  it("does not come late, for a nuke that went off before the field began to draw", () => {
    expect(followFlash(null, [boom("nuke", 0)], FLASH_TIME + 100)).toBeNull();
  });
});
