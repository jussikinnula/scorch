import { expect, it } from "vitest";
import {
  airKeeps,
  funkyAside,
  funkyUp,
  gravityOf,
  STEPS_PER_SECOND,
  FUNKY_PACE,
  TUNNEL_DEPTH
} from "../../shared/sim/shots";
import { SHOTS_INTERVAL } from "../../shared/protocol";
import { funkyArc } from "./Field";

/**
 * Arcs of the bombs of a Funky Bomb as examples in a file, for the experimental screen in Godot, which works them out
 * itself (issue 529): godot/funky_test.gd compares them. When how they fly changes, the file is written again with
 * `npx vitest --run client/components/funkyArcFixtures.test.ts -u`.
 */
it("works out the arcs that the screen in Godot is tested with", async () => {
  type Place = [number, number];
  const level = { height: 720, gravity: 0.2, viscosity: 0 };
  // The places of games, from Field.test.ts: dug in, hit on the way up, strong gravity, dug out, thick air, not an arc
  const cases: { field: typeof level; told: Place[] }[] = [
    { field: level, told: [[640, 620], [591, 390], [515, 377], [461, 620]] }, // prettier-ignore
    { field: level, told: [[744, 593], [754, 534]] }, // prettier-ignore
    { field: level, told: [[690, 307], [657, 232], [639, 208]] }, // prettier-ignore
    { field: { ...level, gravity: 1 }, told: [[1139, 453], [943, 447]] }, // prettier-ignore
    { field: level, told: [[447, 569], [344, 332], [236, 486], [212, 578]] }, // prettier-ignore
    { field: { ...level, viscosity: 15 }, told: [[702, 720], [699, 710], [699, 720]] }, // prettier-ignore
    { field: level, told: [[100, 400], [120, 100], [140, 400]] }, // prettier-ignore
    { field: level, told: [[100, 400], [140, -2000]] } // prettier-ignore
  ];
  // And bombs that fly freely, told at every telling until they are back at about the height they were thrown from
  const telling = ((STEPS_PER_SECOND * SHOTS_INTERVAL) / 1000) * FUNKY_PACE;
  const dt = 1 / STEPS_PER_SECOND;
  for (const [gravity, viscosity] of [
    [0.2, 0],
    [0.5, 0],
    [0.1, 4]
  ])
    // prettier-ignore
    for (const from of [200, 450, 700])
      for (const [aside, late] of [[-0.9, 9], [0.1, 40], [0.6, 71]]) { // prettier-ignore
        const field = { height: 720, gravity, viscosity };
        const keeps = airKeeps(viscosity, dt);
        let [x, y, vx, vy] = [640, from, aside * funkyAside(field), -funkyUp(field, from)];
        const told: Place[] = [[x, y]];
        for (let step = 1; vy < 0 || y < from + TUNNEL_DEPTH / 4; step++) {
          [vx, vy] = [vx * keeps, vy * keeps + gravityOf(field) * dt];
          [x, y] = [x + vx * dt, y + vy * dt];
          if (step % telling === late % telling) told.push([Math.round(x), Math.round(y)]);
        }
        cases.push({ field, told: [...told, [Math.round(x), Math.round(y)]] });
      }
  const lines = cases.map(({ field, told }) => {
    const arc = funkyArc(
      told.map(([x, y]) => ({ x, y })),
      field
    );
    // The first and the last point, and some between them
    const some = arc?.map(({ x, y }) => [Number(x.toFixed(2)), Number(y.toFixed(2))]);
    return JSON.stringify({ field, told, length: arc?.length ?? 0, some: some?.filter((_, i) => i % 7 === 0) ?? [] });
  });
  expect(lines.filter((line) => line.includes('"length":0'))).toHaveLength(2);
  await expect(`[\n${lines.join(",\n")}\n]\n`).toMatchFileSnapshot("fixtures/funky-arcs.json");
});
