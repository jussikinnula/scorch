// @vitest-environment node
import { describe, expect, it } from "vitest";

import { findItem, ITEMS } from "../../shared/economy";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_WEAPON, findWeapon } from "../../shared/weapons";
import { chooseShopping, chooseWeapon } from "./shop";

describe("the shopping of a computer player", () => {
  const price = (ids: string[]) => ids.reduce((sum, id) => sum + (findItem(id)?.price ?? Infinity), 0);

  it("buys what it can afford and can use, and no more than its level lets it", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const easy = chooseShopping("moron", 50000, 4, {}, createRandom(seed));
      expect(easy.length).toBeLessThanOrEqual(1);
      expect(price(easy)).toBeLessThanOrEqual(20000);
      const hard = chooseShopping("spoiler", 50000, 4, {}, createRandom(seed));
      expect(hard.length).toBeGreaterThan(0);
      expect(hard.length).toBeLessThanOrEqual(5);
      expect(price(hard)).toBeLessThanOrEqual(50000);
      for (const id of hard) {
        if (id === "parachute") continue;
        expect(["blast", "mirv", "leapfrog", "funky", "roller", "napalm", "sandhog"]).toContain(findWeapon(id)?.kind);
        expect(id).not.toBe(DEFAULT_WEAPON);
      }
    }
  });

  it("does not always buy the same thing", () => {
    const bought = new Set<string>();
    for (let seed = 1; seed <= 50; seed++) {
      for (const id of chooseShopping("tosser", 50000, 4, {}, createRandom(seed))) bought.add(id);
    }
    expect(bought.size).toBeGreaterThan(6);
  });

  it("pays the prices of the day with Free Market: what it cannot afford at them it does not buy", () => {
    const twice = Object.fromEntries(ITEMS.map((item) => [item.id, item.price * 2]));
    const half = Object.fromEntries(ITEMS.map((item) => [item.id, item.price / 2]));
    for (let seed = 1; seed <= 30; seed++) {
      const dear = chooseShopping("spoiler", 20000, 4, {}, createRandom(seed), twice);
      expect(price(dear) * 2).toBeLessThanOrEqual(20000);
      const cheap = chooseShopping("spoiler", 20000, 4, {}, createRandom(seed), half);
      expect(price(cheap) / 2).toBeLessThanOrEqual(20000);
    }
    // A Missile at $1,875 is within $2,000, but not at twice that
    const only = { missile: 5 };
    const counts = Object.fromEntries(ITEMS.filter((item) => item.id !== "missile").map((item) => [item.id, 99]));
    expect(chooseShopping("spoiler", 2000, 4, { ...counts, ...only }, createRandom(1))).toContain("missile");
    expect(chooseShopping("spoiler", 2000, 4, { ...counts, ...only }, createRandom(1), twice)).toEqual([]);
    // And what is cheap enough on the day is bought though its list price is too much
    expect(chooseShopping("spoiler", 1000, 4, { ...counts, ...only }, createRandom(1))).toEqual([]);
    expect(chooseShopping("spoiler", 1000, 4, { ...counts, ...only }, createRandom(1), half)).toContain("missile");
  });

  it("buys nothing without money, and only what the arms level of the game allows", () => {
    expect(chooseShopping("spoiler", 0, 4, {}, createRandom(1))).toEqual([]);
    for (let seed = 1; seed <= 30; seed++) {
      for (const id of chooseShopping("spoiler", 100000, 0, {}, createRandom(seed))) {
        expect(findItem(id)?.armsLevel).toBe(0);
      }
    }
  });

  it("fires what it has, and now and then the free weapon to save the rest", () => {
    const random = createRandom(7);
    const fired = new Set<string>();
    for (let shot = 0; shot < 200; shot++)
      fired.add(chooseWeapon("tosser", { nuke: 1, mirv: 3, tracer: 5, shield: 2 }, random));
    expect([...fired].sort()).toEqual([DEFAULT_WEAPON, "mirv", "nuke"].sort());
    expect(chooseWeapon("spoiler", {}, random)).toBe(DEFAULT_WEAPON);
    expect(chooseWeapon("spoiler", { nuke: 0 }, random)).toBe(DEFAULT_WEAPON);
  });
});
