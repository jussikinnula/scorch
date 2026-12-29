import { afterEach, describe, expect, it, vi } from "vitest";

import { ACCESSORIES } from "../../shared/accessories";
import { ITEMS } from "../../shared/economy";
import { FieldState, MAX_ENERGY, TankState } from "../../shared/protocol";
import { changeTerrain, groundAt } from "../../shared/sim/terrain";
import { WEAPONS } from "../../shared/weapons";
import { playScene, sceneOf } from "./demo";
import { ENTRIES, GROUPS, ORDER, REFERENCE_ITEMS } from "./entries";
import { factsOf, reachOf } from "./facts";

describe("the entries of the reference", () => {
  it("has an entry and a group for every weapon and accessory of the game, and nothing else", () => {
    const ids = ITEMS.map((item) => item.id).sort();
    expect(Object.keys(ENTRIES).sort()).toEqual(ids);
    expect([...ORDER].sort()).toEqual(ids);
    expect(REFERENCE_ITEMS).toHaveLength(ITEMS.length);
  });

  it("puts each item in one group, and the weapons before the accessories", () => {
    expect(new Set(ORDER).size).toBe(ORDER.length);
    const lastWeapon = Math.max(...WEAPONS.map((weapon) => ORDER.indexOf(weapon.id)));
    const firstAccessory = Math.min(...ACCESSORIES.map((accessory) => ORDER.indexOf(accessory.id)));
    expect(lastWeapon).toBeLessThan(firstAccessory);
    for (const group of GROUPS) expect(group.items.length).toBeGreaterThan(0);
  });

  it("writes no number by hand: those come from the data of the game", () => {
    for (const [id, entry] of Object.entries(ENTRIES)) {
      for (const text of [entry.summary, ...entry.use, entry.compare ?? ""]) {
        // The numbers put in from the data are written as words, which a digit here would mean was not done
        expect(text, id).not.toMatch(/\d/);
      }
    }
    for (const group of GROUPS) expect(group.about).not.toMatch(/\d/);
  });
});

describe("the facts of an item", () => {
  it("are read from its data", () => {
    const missile = factsOf(WEAPONS.find((weapon) => weapon.id === "missile")!);
    expect(missile).toContainEqual(expect.objectContaining({ label: "Explosion radius", value: "20" }));
    expect(missile).toContainEqual(expect.objectContaining({ label: "Damage", value: `Up to 75 of ${MAX_ENERGY}` }));
    expect(missile).toContainEqual(expect.objectContaining({ label: "Reload in Live", value: "5 s" }));
    expect(missile).toContainEqual(
      expect.objectContaining({ label: "Price", value: "$1,875 for 5", note: "$375 each" })
    );
    expect(missile).toContainEqual(expect.objectContaining({ label: "Arms level", value: "Every game" }));
  });

  it("tell the cents of what costs less than whole dollars each", () => {
    const price = (id: string) => factsOf(WEAPONS.find((weapon) => weapon.id === id)!).find((f) => f.label === "Price");
    expect(price("tracer")).toEqual({ label: "Price", value: "$10 for 20", note: "$0.50 each" });
    expect(price("smoke-tracer")?.note).toBe("$50 each");
  });

  it("follow the data when it changes", () => {
    const changed = { ...WEAPONS.find((weapon) => weapon.id === "nuke")!, price: 15000, radius: 80, reload: 30 };
    const facts = factsOf(changed);
    expect(facts).toContainEqual(expect.objectContaining({ label: "Price", value: "$15,000 for 1" }));
    expect(facts).toContainEqual(expect.objectContaining({ label: "Explosion radius", value: "80" }));
    expect(facts).toContainEqual(expect.objectContaining({ label: "Reload in Live", value: "30 s" }));
  });

  it("tell what depends on the game instead of one fixed number", () => {
    const autoDefense = factsOf(ACCESSORIES.find((accessory) => accessory.id === "auto-defense")!);
    expect(autoDefense.find((fact) => fact.label === "Price")?.note).toMatch(/rounds left/);
    const plasma = factsOf(WEAPONS.find((weapon) => weapon.id === "plasma-blast")!);
    expect(plasma.find((fact) => fact.label === "Explosion radius")?.value).toBe("10 to 75");
    expect(factsOf(WEAPONS[0]).find((fact) => fact.label === "Price")?.value).toBe("Free");
  });

  it("are there for every item, with its price and arms level", () => {
    for (const item of ITEMS) {
      const labels = factsOf(item).map((fact) => fact.label);
      expect(labels, item.id).toContain("Price");
      expect(labels, item.id).toContain("Arms level");
    }
  });

  it("draw the size of the explosions of the weapons that have one", () => {
    expect(reachOf(WEAPONS.find((weapon) => weapon.id === "leap-frog")!)).toBe(30);
    expect(reachOf(WEAPONS.find((weapon) => weapon.id === "laser")!)).toBeNull();
    expect(reachOf(WEAPONS.find((weapon) => weapon.id === "digger")!)).toBeNull();
  });
});

describe("the scenes of the items", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Plays the scene of an item to its end, at most a minute of its time, and tells what was used in it. */
  async function play(id: string) {
    vi.useFakeTimers();
    let done = false;
    const demo = playScene(sceneOf(id)!, () => (done = true));
    demo.start();
    for (let time = 0; time < 60000 && !done; time += 100) await vi.advanceTimersByTimeAsync(100);
    const used = new Set(demo.used());
    const rolled = [...demo.rolled()];
    demo.close();
    return { done, used, rolled };
  }

  /** Plays the scene of an item to its end, and tells how much dirt was dug away in it and in how many columns it fell. */
  async function playDirt(id: string) {
    vi.useFakeTimers();
    let done = false;
    let field: FieldState | null = null;
    let dug = 0;
    const fell = new Set<number>();
    const demo = playScene(sceneOf(id)!, () => (done = true));
    demo.api.subscribe((message) => {
      if (message.type === "field") field = message.field;
      if (message.type !== "terrain" || !field) return;
      for (const change of message.changes) {
        // The land is written down only when it falls: a sandhog digs thousands of times, and that would be slow
        const before = change.op === "settle" ? field.terrain.map(String) : [];
        const had = change.op === "carve" ? dirtIn(field.terrain) : 0;
        changeTerrain(field, change);
        if (change.op === "carve") dug += had - dirtIn(field.terrain);
        before.forEach((column, x) => {
          if (column !== String(field!.terrain[x])) fell.add(x);
        });
      }
    });
    demo.start();
    for (let time = 0; time < 60000 && !done; time += 100) await vi.advanceTimersByTimeAsync(100);
    demo.close();
    return { dug, fell: fell.size };
  }

  /** Plays the scene of an item to its end, and tells how far its tank drove and how much energy the Target lost. */
  async function playTanks(id: string) {
    vi.useFakeTimers();
    let done = false;
    let first: TankState[] = [];
    let last: TankState[] = [];
    const demo = playScene(sceneOf(id)!, () => (done = true));
    demo.api.subscribe((message) => {
      if (message.type === "field") first = last = message.field.tanks;
      if (message.type === "terrain") last = message.tanks;
    });
    demo.start();
    for (let time = 0; time < 60000 && !done; time += 100) await vi.advanceTimersByTimeAsync(100);
    demo.close();
    // The tanks are in the order they joined: the one that shows the item, and the Target
    const change = (index: number, of: (tank: TankState) => number) => {
      const [before, after] = [first, last].map((tanks) => tanks[index]);
      return of(after) - of(before);
    };
    return { drove: Math.abs(change(0, (tank) => tank.x)), lost: -change(1, (tank) => tank.energy) };
  }

  /** How many pixels of dirt there are in a land: each column has the top and the bottom of each piece of its dirt. */
  const dirtIn = (terrain: FieldState["terrain"]) =>
    terrain.reduce((sum, column) => column.reduce((all, y, index) => all + (index % 2 === 0 ? -y : y), sum), 0);

  const shown = ITEMS.filter((item) => sceneOf(item.id) !== null).map((item) => item.id);

  it("has a scene for every item but Auto Defense, whose turn is at the start of a round", () => {
    expect(ITEMS.map((item) => item.id).filter((id) => !shown.includes(id))).toEqual(["auto-defense"]);
  });

  it.each(shown)("uses %s in its scene, played by the rules of the game, and ends", async (id) => {
    const { done, used } = await play(id);
    expect(done).toBe(true);
    expect([...used]).toContain(id);
  });

  const rollers = WEAPONS.filter((weapon) => weapon.kind === "roller").map((weapon) => weapon.id);

  it.each(rollers)("lands %s on the slope above the target, and it rolls down a good way", async (id) => {
    const { rolled } = await play(id);
    // In pixels of the field: as far as a few tanks are wide
    expect(Math.max(0, ...rolled)).toBeGreaterThan(60);
  });

  const diggers = WEAPONS.filter(({ kind }) => kind === "digger" || kind === "sandhog").map((weapon) => weapon.id);

  it.each(diggers)("digs tunnels with %s, and the dirt over them falls", async (id) => {
    const { dug, fell } = await playDirt(id);
    // In pixels of the field. On the tank a digger does nothing, and a sandhog only blows a small hole
    expect(dug).toBeGreaterThan(4000);
    expect(fell).toBeGreaterThan(100);
  });

  /** Plays the scene of an item to its end, and tells how much higher the ground is after it at each place, and the tanks. */
  async function playGround(id: string) {
    vi.useFakeTimers();
    let done = false;
    let field: FieldState | null = null;
    let before: number[] = [];
    const ground = ({ terrain, height }: FieldState) => terrain.map((_, x) => groundAt(terrain, x, height));
    const demo = playScene(sceneOf(id)!, () => (done = true));
    demo.api.subscribe((message) => {
      if (message.type === "field") {
        field = message.field;
        before = ground(field);
      }
      if (message.type === "terrain") for (const change of message.changes) changeTerrain(field!, change);
    });
    demo.start();
    for (let time = 0; time < 60000 && !done; time += 100) await vi.advanceTimersByTimeAsync(100);
    demo.close();
    const after = ground(field!);
    // The tanks are in the order they joined: the one that shows the item, and the Target. Higher is a smaller y
    return { risen: before.map((y, x) => y - after[x]), after, tanks: field!.tanks as TankState[] };
  }

  it("fills the hollow that the target is in with Liquid Dirt, which lies nearly level", async () => {
    const { risen, after, tanks } = await playGround("liquid-dirt");
    const filled = risen.flatMap((rise, x) => (rise > 0 ? [x] : []));
    expect(risen[tanks[1].x]).toBeGreaterThan(5);
    // In pixels of the field: it has run out wide, not stayed where it landed, and its surface is even
    expect(filled.length).toBeGreaterThan(100);
    const surface = filled.map((x) => after[x]);
    expect(Math.max(...surface) - Math.min(...surface)).toBeLessThan(30);
  });

  it.each(["riot-charge", "riot-blast"])("clears the dirt between the tanks with %s", async (id) => {
    const { risen, tanks } = await playGround(id);
    expect(risen[Math.round((tanks[0].x + tanks[1].x) / 2)]).toBeLessThan(-15);
  });

  it("hits the target with the beam of the Laser", async () => {
    const { lost } = await playTanks("laser");
    expect(lost).toBeGreaterThan(0);
  });

  it("drives a good way with Fuel Tanks", async () => {
    const { drove } = await playTanks("fuel");
    // In pixels of the field: a slope that is too steep stops the tank after a couple of them
    expect(drove).toBeGreaterThan(60);
  });

  it("brings down hanging dirt with the Earth Disrupter", async () => {
    // Dirt hangs in this scene until the Disrupter goes off, so all that falls is its doing
    const { fell } = await playDirt("earth-disrupter");
    expect(fell).toBeGreaterThan(100);
  });
});
