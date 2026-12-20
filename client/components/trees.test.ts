import { beforeEach, describe, expect, it } from "vitest";

import { FieldState, Scenery, TankState } from "../../shared/protocol";
import { noAction } from "./Field";
import {
  FLORA,
  followTrees,
  Grove,
  landOf,
  leanOf,
  plantTrees,
  SHAPES,
  siteTrees,
  Tree,
  treeCasters,
  TREE_FIRE,
  TreeNow
} from "./trees";

const WIDTH = 1280;
const HEIGHT = 720;
const GROUND = 500;

/** A seed whose round, under a sky and on a mountain or not, is of a land and has trees. */
function seedOf(land: string, sky: Scenery["sky"] = "plain", mountain?: Scenery["mountain"]) {
  for (let seed = 1; seed < 5000; seed++) {
    const scenery = { sky, seed, mountain, ground: "earth" as const };
    if (landOf(scenery) === land && plantTrees(scenery, WIDTH).wanted > 0) return seed;
  }
  throw new Error(`no seed for ${land}`);
}

const tankAt = (x: number, y = GROUND, energy = 100): TankState => ({
  id: x,
  x,
  y,
  angle: 90,
  power: 500,
  energy,
  shield: 0,
  shieldMax: 0,
  width: 28
});

function fieldOf(seed: number, options: { tanks?: TankState[]; sky?: Scenery["sky"]; terrain?: number[][] } = {}) {
  return {
    width: WIDTH,
    height: HEIGHT,
    terrain: options.terrain ?? Array.from({ length: WIDTH }, () => [GROUND, HEIGHT]),
    scenery: { sky: options.sky ?? "plain", ground: "earth", seed },
    tanks: options.tanks ?? [],
    wind: 0,
    walls: "none"
  } as FieldState;
}

const treeAt = (x: number, kind: Tree["kind"] = "oak"): Tree => ({
  index: 0,
  x,
  kind,
  size: 1,
  flip: 1,
  seed: 1,
  rank: 0
});

/** A field whose trees are known: those the seed draws, all on flat ground, and the first of them. */
function grown(now = 0) {
  // As another tab: what one test did to the trees is not kept for the next
  sessionStorage.clear();
  const seed = seedOf("grass");
  const field = fieldOf(seed);
  const grove = followTrees(null, field, noAction(), now)!;
  return { field, grove, one: grove.trees[0] };
}

const explosion = (x: number, y: number, radius: number, at: number, weapon = "missile") => ({
  x,
  y,
  radius,
  weapon,
  at
});

beforeEach(() => sessionStorage.clear());

describe("the trees of a round", () => {
  it("come from the seed of the round: the same on every screen, and others in another round", () => {
    const scenery = { sky: "plain" as const, seed: seedOf("grass"), ground: "earth" as const };
    expect(plantTrees(scenery, WIDTH)).toEqual(plantTrees({ ...scenery }, WIDTH));
    expect(plantTrees({ ...scenery, seed: scenery.seed + 1 }, WIDTH)).not.toEqual(plantTrees(scenery, WIDTH));
  });

  it("are none in some rounds and a handful in most, fewer on a smaller field", () => {
    const counts = Array.from({ length: 400 }, (_, seed) => plantTrees({ sky: "plain", seed }, WIDTH).wanted);
    const none = counts.filter((count) => count === 0).length;
    expect(none).toBeGreaterThan(20);
    expect(none).toBeLessThan(160);
    expect(Math.max(...counts)).toBeLessThanOrEqual(10);
    const seed = seedOf("grass");
    expect(plantTrees({ sky: "plain", seed }, WIDTH / 2).wanted).toBeLessThan(
      plantTrees({ sky: "plain", seed }, WIDTH).wanted
    );
  });

  it("suit the land: firs on a mountain, mushrooms in the Cavern, and the kinds of each colour of dirt", () => {
    expect(landOf({ sky: "cavern", seed: 1 })).toBe("cavern");
    expect(landOf({ sky: "plain", seed: 1, mountain: "snow" })).toBe("mountain");
    for (const land of ["grass", "moss", "meadow", "earth", "limestone", "sand"] as const) {
      const seed = seedOf(land);
      const kinds = FLORA[land].kinds.map(([kind]) => kind);
      for (const tree of plantTrees({ sky: "plain", seed }, WIDTH).trees) expect(kinds).toContain(tree.kind);
    }
    expect(
      plantTrees({ sky: "plain", seed: seedOf("mountain", "plain", "rock"), mountain: "rock" }, WIDTH).trees.every(
        (tree) => tree.kind === "fir"
      )
    ).toBe(true);
    expect(
      plantTrees({ sky: "cavern", seed: seedOf("cavern", "cavern") }, WIDTH).trees.every(
        (tree) => tree.kind === "mushroom"
      )
    ).toBe(true);
  });

  it("are not much taller than a tank, so that the tanks stay easy to see", () => {
    for (const shape of Object.values(SHAPES)) expect(shape.high * 1.2).toBeLessThanOrEqual(24);
  });
});

describe("where a tree may stand", () => {
  it("not on or right beside a tank", () => {
    const field = fieldOf(1, { tanks: [tankAt(300)] });
    expect(siteTrees([treeAt(300)], field)).toEqual([]);
    expect(siteTrees([treeAt(320)], field)).toEqual([]);
    expect(siteTrees([treeAt(360)], field).map(({ base }) => base)).toEqual([GROUND]);
  });

  it("not on a steep slope", () => {
    // A slope of two pixels down for each across, and then flat
    const terrain = Array.from({ length: WIDTH }, (_, x) => [GROUND - 400 + 2 * Math.min(x, 300), HEIGHT]);
    const field = fieldOf(1, { terrain });
    expect(siteTrees([treeAt(200)], field)).toEqual([]);
    expect(siteTrees([treeAt(800)], field)).toHaveLength(1);
  });

  it("on a mountain only low down", () => {
    // The peak in the middle, the foot at the sides
    const terrain = Array.from({ length: WIDTH }, (_, x) => [200 + Math.round(Math.abs(x - 640) * 0.5), HEIGHT]);
    const field = {
      ...fieldOf(1, { terrain }),
      scenery: { sky: "plain", ground: "earth", seed: 1, mountain: "rock" }
    } as FieldState;
    // Ground this gentle is a slope the trees may stand on; only how high it is decides
    expect(siteTrees([treeAt(640, "fir")], field)).toEqual([]);
    expect(siteTrees([treeAt(100, "fir")], field)).toHaveLength(1);
  });
});

describe("how many trees stand", () => {
  it("as many as the round wants, where the first places the seed gives are taken by tanks, and no more", () => {
    const seed = seedOf("grass");
    const { wanted, trees } = plantTrees({ sky: "plain", seed }, WIDTH);
    const open = followTrees(null, fieldOf(seed), noAction(), 0)!;
    expect(open.trees.length).toBeLessThanOrEqual(wanted);
    sessionStorage.clear();
    const crowded = followTrees(
      null,
      fieldOf(seed, { tanks: [tankAt(trees[0].x), tankAt(trees[1].x)] }),
      noAction(),
      0
    )!;
    expect(crowded.trees.length).toBe(open.trees.length);
    expect(crowded.trees.map((one) => one.tree.x)).not.toContain(trees[0].x);
  });
});

describe("what happens to the trees", () => {
  it("an explosion right at one blows it away, one a little further off snaps it, and one further off shakes it", () => {
    const { field, grove, one } = grown();
    const { x } = one.tree;
    followTrees(grove, field, { ...noAction(), explosions: [explosion(x + 25, GROUND - 5, 20, 10)] }, 20);
    expect(one.state).toBe(SHAPES[one.tree.kind].snaps ? "snapped" : "gone");
    expect(one.flying).not.toBeNull();

    const other = grown();
    followTrees(other.grove, other.field, { ...noAction(), explosions: [explosion(x + 2, GROUND - 3, 20, 10)] }, 20);
    expect(other.one.state).toBe("gone");

    const far = grown();
    followTrees(far.grove, far.field, { ...noAction(), explosions: [explosion(x + 60, GROUND - 5, 20, 10)] }, 20);
    expect(far.one.state).toBe("standing");
    expect(far.one.shookAt).toBe(20);
  });

  it("only from its moment, and not one from before the screen came, nor what only makes dirt", () => {
    const { field, grove, one } = grown(1000);
    const { x } = one.tree;
    const coming = explosion(x, GROUND - 5, 20, 2000);
    followTrees(grove, field, { ...noAction(), explosions: [coming] }, 1500);
    expect(one.state).toBe("standing");
    const before = grown(10_000);
    followTrees(
      before.grove,
      before.field,
      { ...noAction(), explosions: [explosion(x, GROUND - 5, 20, 5000)] },
      10_010
    );
    expect(before.one.state).toBe("standing");
    const dirt = grown();
    followTrees(
      dirt.grove,
      dirt.field,
      { ...noAction(), explosions: [explosion(x, GROUND - 5, 20, 10, "dirt-ball")] },
      20
    );
    expect(dirt.one.state).toBe("standing");
  });

  it("Napalm under it sets it alight, and it burns down to a black trunk", () => {
    const { field, grove, one } = grown();
    const burn = { id: 1, x: one.tree.x - 3, depths: [2, 3, 4, 3, 2, 1, 1], weapon: "napalm", at: 100 };
    followTrees(grove, field, { ...noAction(), burns: [burn] }, 200);
    expect(one.fireAt).toBe(200);
    expect(one.charred).toBe(false);
    followTrees(grove, field, noAction(), 200 + TREE_FIRE.out * 1000 + 1);
    expect(one.charred).toBe(true);
    expect(one.state).toBe("standing");
  });

  it("a nuke and lightning set it alight too", () => {
    const nuked = grown();
    const { x } = nuked.one.tree;
    followTrees(
      nuked.grove,
      nuked.field,
      { ...noAction(), explosions: [explosion(x + 70, GROUND - 5, 50, 10, "nuke")] },
      20
    );
    expect(nuked.one.fireAt).toBe(20);
    const struck = grown();
    const bolt = { x1: x, y1: 0, x2: x + 3, y2: GROUND, at: 10, lightning: true };
    followTrees(struck.grove, struck.field, { ...noAction(), beams: [bolt] }, 20);
    expect(struck.one.fireAt).toBe(20);
  });

  it("falls with the dirt when the ground under it goes, and is buried by dirt that lands on it", () => {
    const { field, grove, one } = grown();
    const { x } = one.tree;
    for (let column = x - 10; column <= x + 10; column++) field.terrain[column] = [GROUND + 30, HEIGHT];
    followTrees(grove, field, noAction(), 10);
    expect(one.base).toBe(GROUND + 30);
    expect(one.state).toBe("standing");
    for (let column = x - 10; column <= x + 10; column++) field.terrain[column] = [GROUND + 28, HEIGHT];
    followTrees(grove, field, noAction(), 20);
    expect(one.buried).toBe(2);
    expect(one.state).toBe("standing");
    for (let column = x - 10; column <= x + 10; column++) field.terrain[column] = [GROUND - 10, HEIGHT];
    followTrees(grove, field, noAction(), 30);
    expect(one.state).toBe("gone");
  });

  it("is run over by a tank that drives into it", () => {
    const { field, grove, one } = grown();
    field.tanks = [tankAt(one.tree.x + 3)];
    followTrees(grove, field, noAction(), 10);
    expect(one.state).toBe("gone");
  });

  it("is a new grove in a new round", () => {
    const { field, grove } = grown();
    const next = fieldOf(field.scenery!.seed + 1);
    expect(followTrees(grove, next, noAction(), 10)).not.toBe(grove);
    expect(followTrees(grove, field, noAction(), 10)).toBe(grove);
  });
});

describe("a screen that comes to a round later", () => {
  it("reads from the dirt that Napalm blackened that a tree there has burnt", () => {
    const seed = seedOf("grass");
    const field = fieldOf(seed);
    const first = followTrees(null, field, noAction(), 0)!.trees[0];
    const { x } = first.tree;
    field.burnt = Array.from({ length: WIDTH }, (_, column) => (Math.abs(column - x) < 5 ? [GROUND, GROUND + 3] : []));
    sessionStorage.clear();
    const late = followTrees(null, field, noAction(), 0)!;
    expect(late.trees.find((one) => one.tree.index === first.tree.index)?.charred).toBe(true);
    expect(late.trees.filter((one) => one.charred)).toHaveLength(1);
  });

  it("shows them after a reload of the page as this tab saw them", () => {
    const { field, grove, one } = grown();
    followTrees(grove, field, { ...noAction(), explosions: [explosion(one.tree.x, GROUND - 5, 20, 10)] }, 20);
    expect(one.state).toBe("gone");
    const again: Grove = followTrees(null, field, noAction(), 5000)!;
    expect(again.trees.find((other) => other.tree.index === one.tree.index)?.state).toBe("gone");
    expect(again.trees.filter((other) => other.state === "gone")).toHaveLength(1);
    // Kept only for the round it was of
    const next = followTrees(null, fieldOf(field.scenery!.seed + 1), noAction(), 0)!;
    expect(next.trees.every((other) => other.state === "standing")).toBe(true);
  });
});

describe("how a tree moves", () => {
  it("leans with the wind and sways, but with less motion asked for only leans, and a burnt one is stiffer", () => {
    const { one } = grown();
    one.tree.kind = "birch";
    expect(leanOf(one, 100, 1234, true)).toBeGreaterThan(0);
    expect(leanOf(one, -100, 1234, true)).toBeLessThan(0);
    expect(leanOf(one, 100, 1234, true)).toBe(leanOf(one, 100, 9876, true));
    expect(leanOf(one, 100, 1234, false)).not.toBe(leanOf(one, 100, 1734, false));
    const green = leanOf(one, 100, 0, true);
    one.charred = true;
    expect(leanOf(one, 100, 0, true)).toBeLessThan(green);
  });
});

describe("the soft shadows of the trees (issue 465)", () => {
  const tree: Tree = { index: 0, x: 300, kind: "oak", size: 1, flip: 1, seed: 1, rank: 0.1 };
  const now = (state: TreeNow["state"], more: Partial<TreeNow> = {}): TreeNow => ({
    tree,
    base: GROUND,
    state,
    charred: false,
    fireAt: null,
    shookAt: null,
    shake: 0,
    flying: null,
    buried: 0,
    ...more
  });
  const grove = (...trees: TreeNow[]): Grove => ({ seed: 1, since: 0, trees, seen: new WeakSet() });

  it("are cast by the trees that stand, and lower by a stump, at their foot", () => {
    const [standing, stump] = treeCasters(grove(now("standing"), now("snapped")), 1);
    expect(standing).toMatchObject({ x: 300, y: GROUND, high: SHAPES.oak.high });
    expect(standing.half).toBeLessThan(SHAPES.oak.half);
    expect(stump.high).toBeLessThan(standing.high);
  });

  it("are not cast by a tree that is gone, buried, flying or not drawn at a lower quality", () => {
    expect(treeCasters(grove(now("gone"), now("standing", { buried: 3 })), 1)).toEqual([]);
    expect(treeCasters(grove(now("standing", { flying: { at: 0, whole: true, vx: 0, vy: 0, spin: 0 } })), 1)).toEqual(
      []
    );
    expect(treeCasters(grove(now("standing", { tree: { ...tree, rank: 0.9 } })), 0)).toEqual([]);
    expect(treeCasters(null, 1)).toEqual([]);
  });
});
