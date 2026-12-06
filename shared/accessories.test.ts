// @vitest-environment node
import { describe, expect, it } from "vitest";

import { ACCESSORIES, findAccessory, GUIDANCE, isTargeted } from "./accessories";
import { findItem, isForSale, ITEMS } from "./economy";
import { WEAPONS } from "./weapons";

describe("the accessories", () => {
  it("have ids of their own, also among the weapons", () => {
    expect(new Set(ITEMS.map((item) => item.id)).size).toBe(WEAPONS.length + ACCESSORIES.length);
  });

  it("are found by their ids, as items of the shop too", () => {
    expect(findAccessory("heavy-shield")?.name).toBe("Heavy Shield");
    expect(findAccessory("missile")).toBeUndefined();
    expect(findItem("parachute")?.price).toBe(10000);
    expect(findItem("missile")?.price).toBe(1875);
    expect(findItem("no-such")).toBeUndefined();
  });

  it("are sold by the arms level of the room, as the weapons are", () => {
    const sold = (armsLevel: number) => ACCESSORIES.filter((item) => isForSale(item, armsLevel)).map((item) => item.id);
    const guidance = ["heat-guidance", "ballistic-guidance", "horz-guidance", "vert-guidance"];
    expect(sold(1)).toEqual(["horz-guidance", "vert-guidance"]);
    expect(sold(2)).toEqual([...guidance, "parachute", "battery", "mag-deflector"]);
    expect(sold(3)).toEqual([
      ...guidance,
      "lazy-boy",
      "parachute",
      "battery",
      "fuel",
      "mag-deflector",
      "shield",
      "force-shield",
      "auto-defense",
      "contact-trigger"
    ]);
    expect(sold(4)).toEqual([
      ...guidance,
      "lazy-boy",
      "parachute",
      "battery",
      "fuel",
      "mag-deflector",
      "shield",
      "force-shield",
      "heavy-shield",
      "super-mag",
      "auto-defense",
      "contact-trigger"
    ]);
  });

  it("have one shield that deflects, which lasts longer than a plain one", () => {
    expect(ACCESSORIES.filter((item) => item.deflects).map((item) => item.id)).toEqual(["force-shield"]);
    expect(findAccessory("force-shield")!.strength).toBeGreaterThan(findAccessory("shield")!.strength);
  });

  it("have two shields that repel: a weak one, and one as strong as a heavy shield that a laser does not get through", () => {
    const [weak, strong] = ACCESSORIES.filter((item) => item.repels);
    expect([weak.id, strong.id]).toEqual(["mag-deflector", "super-mag"]);
    expect(weak.strength).toBeLessThan(findAccessory("shield")!.strength);
    expect(weak.repels).toBeLessThan(strong.repels!);
    expect(strong.strength).toBe(findAccessory("heavy-shield")!.strength);
    expect(strong.laserproof).toBe(true);
    expect(weak.laserproof).toBeUndefined();
  });

  it("have the five guidance systems of the original, at its prices, and all but Heat Guidance have a target", () => {
    const guidance = GUIDANCE.map((item) => [
      item.name,
      item.price,
      item.bundle,
      item.armsLevel,
      item.guidance,
      isTargeted(item)
    ]);
    expect(guidance).toEqual([
      ["Heat Guidance", 10000, 6, 2, "heat", false],
      ["Ballistic Guidance", 10000, 2, 2, "ballistic", true],
      ["Horz Guidance", 15000, 5, 1, "horizontal", true],
      ["Vert Guidance", 20000, 5, 1, "vertical", true],
      ["Lazy Boy", 20000, 2, 3, "lazy", true]
    ]);
  });

  it("have fuel, sold by the unit as ten Fuel Tanks of ten units for $10,000, up to 99 Fuel Tanks", () => {
    const fuel = findAccessory("fuel")!;
    expect([fuel.name, fuel.price, fuel.bundle, fuel.armsLevel, fuel.most]).toEqual(["Fuel Tank", 10000, 100, 3, 990]);
  });

  it("have a heavy shield that takes more than a shield", () => {
    expect(findAccessory("heavy-shield")!.strength).toBeGreaterThan(findAccessory("shield")!.strength);
  });
});
