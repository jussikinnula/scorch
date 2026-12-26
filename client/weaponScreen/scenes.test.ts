import { afterEach, describe, expect, it, vi } from "vitest";

import { ACCESSORIES } from "../../shared/accessories";
import { ITEMS } from "../../shared/economy";
import { FieldState, RoomState, TankState } from "../../shared/protocol";
import { ORIGINAL_SCALE } from "../../shared/sim/shots";
import { changeTerrain, groundAt } from "../../shared/sim/terrain";
import { playScene } from "../arsenal/demo";
import { ORDER } from "../arsenal/entries";
import { screenSceneOf } from "./scenes";

const LEFT = 0;
const RIGHT = 1;

afterEach(() => {
  vi.useRealTimers();
});

/** Plays the scene of an item to its end, at most a minute of its time, and tells what was seen in it. */
async function play(id: string) {
  vi.useFakeTimers();
  let done = false;
  let start: TankState[] = [];
  let field: FieldState | null = null;
  let defended: number[] = [];
  /** Every state of the tanks, one after another. */
  const states: TankState[][] = [];
  const fired: { weapon: string; owner: number }[] = [];
  const seen = new Set<number>();
  const demo = playScene(screenSceneOf(id)!, () => (done = true));
  demo.api.subscribe((message) => {
    if (message.type === "room") defended = (message.state as RoomState).defense?.owners ?? defended;
    if (message.type === "field") {
      field ??= message.field;
      start = field.tanks;
    }
    if (message.type === "terrain") {
      states.push(message.tanks);
      for (const change of message.changes) changeTerrain(field!, change);
    }
    if (message.type === "shots")
      for (const shot of message.shots) {
        if (seen.has(shot.id)) continue;
        seen.add(shot.id);
        fired.push({ weapon: shot.weapon, owner: shot.owner });
      }
  });
  demo.start();
  const before = structuredClone(field!) as FieldState;
  for (let time = 0; time < 60000 && !done; time += 100) await vi.advanceTimersByTimeAsync(100);
  const used = new Set(demo.used());
  demo.close();
  const of = (id: number, tanks = states.at(-1) ?? start) => tanks.find((tank) => tank.id === id)!;
  return { done, start, before, after: field! as FieldState, states, fired, used, defended, of };
}

describe("the scenes of the screen on the site", () => {
  it("are there for every item of the page, each with what is told of it", () => {
    for (const id of ORDER) expect(screenSceneOf(id)?.tells, id).toMatch(/^[A-Z].*\.$/);
    expect(screenSceneOf("no-such")).toBeNull();
  });

  it.each(ITEMS.map((item) => item.id))("shows %s with two tanks, and only the left one fires", async (id) => {
    const { done, start, fired, used, defended } = await play(id);
    expect(done).toBe(true);
    expect(start).toHaveLength(2);
    expect(start.find((tank) => tank.id === LEFT)!.x).toBeLessThan(start.find((tank) => tank.id === RIGHT)!.x);
    expect(fired.filter((shot) => shot.owner !== LEFT)).toEqual([]);
    // Auto Defense is not used up: it gives its owner a turn
    if (id === "auto-defense") expect(defended).toEqual([RIGHT]);
    else expect([...used]).toContain(id);
  });

  const shields = ACCESSORIES.filter(({ kind }) => kind === "shield" || kind === "auto").map((item) => item.id);

  it.each(shields)("protects the right tank with %s from Baby Missiles", async (id) => {
    const { fired, states, of } = await play(id);
    expect(new Set(fired.map((shot) => shot.weapon))).toEqual(new Set(["baby-missile"]));
    const most = Math.max(...states.map((tanks) => of(RIGHT, tanks).shield));
    expect(most).toBeGreaterThan(0);
    // It was hit or pushed, and the tank behind it was not hurt
    expect(of(RIGHT).shield).toBeLessThan(most);
    expect(of(RIGHT).energy).toBe(100);
  });

  /** What does not hurt the tank it is fired at, or is not fired at one. */
  const harmless = [...shields, "parachute", "riot-charge", "riot-blast", "dirt-charge"];
  const dirt = ["dirt-clod", "dirt-ball", "ton-of-dirt", "liquid-dirt"];

  it.each(ORDER.filter((id) => !harmless.includes(id) && !dirt.includes(id)))(
    "reaches the right tank in the scene of %s",
    async (id) => {
      const { states, of } = await play(id);
      expect(Math.min(...states.map((tanks) => of(RIGHT, tanks).energy))).toBeLessThan(100);
    }
  );

  it.each([...dirt, "dirt-charge"])("puts dirt on the right tank with %s", async (id) => {
    const { before, after, of } = await play(id);
    const at = of(RIGHT).x;
    expect(groundAt(after.terrain, at, after.height)).toBeLessThan(groundAt(before.terrain, at, before.height) - 5);
  });

  it.each(["riot-charge", "riot-blast"])("clears the dirt between the tanks with %s", async (id) => {
    const { before, after, of } = await play(id);
    const middle = Math.round((of(LEFT).x + of(RIGHT).x) / 2);
    expect(groundAt(after.terrain, middle, after.height)).toBeGreaterThan(
      groundAt(before.terrain, middle, before.height) + 15
    );
    expect(of(RIGHT).energy).toBe(100);
  });

  it("brings down the dirt that hangs over tunnels with an Earth Disrupter", async () => {
    const { before, after, of } = await play("earth-disrupter");
    const at = of(RIGHT).x;
    // No column has a hole in it any more, and the ground at the right tank is lower
    expect(after.terrain.every((column) => column.length <= 2)).toBe(true);
    expect(groundAt(after.terrain, at, after.height)).toBeGreaterThan(groundAt(before.terrain, at, before.height) + 10);
  });

  it("lets the right tank down with a parachute, unhurt", async () => {
    const { start, of } = await play("parachute");
    expect(of(RIGHT).y - of(RIGHT, start).y).toBeGreaterThan(20 * ORIGINAL_SCALE);
    expect(of(RIGHT).energy).toBe(100);
  });

  it("drives the left tank a good way nearer with fuel", async () => {
    const { start, of } = await play("fuel");
    expect(of(LEFT).x - of(LEFT, start).x).toBeGreaterThan(60);
  });

  it("gives energy back with the batteries", async () => {
    const { states, of } = await play("battery");
    expect(of(RIGHT).energy).toBeGreaterThan(Math.min(...states.map((tanks) => of(RIGHT, tanks).energy)));
  });
});
