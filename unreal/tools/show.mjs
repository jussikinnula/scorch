/**
 * Writes a recording that shows all the shields, the weapons in flight and the beams, so that they can be looked at in a
 * minute: a made-up field with messages of the protocol, played as any recording is (godot/record.mjs).
 *
 *   node unreal/tools/show.mjs show.jsonl
 *   node godot/record.mjs play show.jsonl 4298
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

const read = (name) => readFileSync(join(import.meta.dirname, "../../godot", name), "utf8");
const lines = read("example.jsonl")
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line));
const [, room] = lines.find(([, { type }]) => type === "room");
const [, first] = lines.find(([, { type }]) => type === "field");

/** One tank for each shield: what a server tells of it (shared/accessories.ts). */
const SHIELDS = [
  ["Shield", { shield: 100, shieldMax: 100 }],
  ["Weak", { shield: 18, shieldMax: 100 }],
  ["Force Shield", { shield: 150, shieldMax: 150, deflects: true }],
  ["Heavy Shield", { shield: 200, shieldMax: 200 }],
  ["Mag Deflector", { shield: 50, shieldMax: 50, repels: 1.6 }],
  ["Super Mag", { shield: 200, shieldMax: 200, repels: 2.6, laserproof: true }]
];
const ground = Array.from({ length: 1280 }, (_, x) => Math.round(560 + 40 * Math.sin(x / 170) + 12 * Math.sin(x / 47)));
const tanks = SHIELDS.map(([, shield], id) => {
  const x = 130 + id * 204;
  const y = ground[x];
  ground.fill(y, x - 17, x + 18);
  return { id, x, y, angle: id % 2 ? 120 : 60, power: 500, energy: 100 - id * 12, width: 28, ...shield };
});
const without = tanks.map(({ id, x, y, angle, power, energy, width }) => ({
  id,
  x,
  y,
  angle,
  power,
  energy,
  width,
  shield: 0,
  shieldMax: 0
}));
const shapes = Object.keys(JSON.parse(read("shapes.json"))).filter((name) => !/^(scale|height|case)$|\|/.test(name));

const told = [];
const tell = (seconds, message) => told.push([Math.round(seconds * 1000), message]);
room.state.players = SHIELDS.map(([name], id) => ({ ...room.state.players[0], id, name }));
tell(0, room);
tell(0, { ...first, field: { ...first.field, terrain: ground.map((y) => [y, 720]), tanks: without } });
tell(0.5, { type: "terrain", changes: [], tanks });

/** All the weapons in rows, from 1 to 4 seconds, and a MIRV that splits. */
const flying = (seconds) => {
  const t = seconds - 1;
  const shots = shapes.map((weapon, i) => ({
    id: 100 + i,
    owner: 0,
    weapon,
    x: 60 + (i % 8) * 140 + t * 60,
    y: 130 + Math.floor(i / 8) * 85 - 46 * Math.sin(0.5 + t)
  }));
  for (let part = 0; part < 4; part++)
    shots.push({
      id: 200 + part,
      owner: 1,
      weapon: "funky-bomb",
      part,
      x: 760 + part * 70 + t * 60,
      y: 390 - 30 * Math.sin(t + part)
    });
  if (t < 1.5) shots.push({ id: 300, owner: 2, weapon: "mirv", x: 1040 + t * 60, y: 420 - t * 20 });
  else
    for (let i = 0; i < 5; i++)
      shots.push({
        id: 300 + i,
        owner: 2,
        weapon: "mirv",
        x: 1130 + (t - 1.5) * (20 + 22 * i),
        y: 390 + 60 * (t - 1.5) ** 2
      });
  return shots.map((shot) => ({ ...shot, x: Math.round(shot.x * 10) / 10, y: Math.round(shot.y * 10) / 10 }));
};
for (let i = 0; i <= 60; i++) tell(1 + i / 20, { type: "shots", shots: flying(1 + i / 20) });
tell(4.05, { type: "shots", shots: [] });

// A shot that a Force Shield throws back, and one into the plain, the thick and the Super Mag shield
const [plain, , force, heavy, , superMag] = tanks;
for (let i = 0; i <= 20; i++) {
  const t = i / 20;
  const [x, y] =
    t < 0.5
      ? [force.x - 26 - (0.5 - t) * 380, force.y - 22 - (0.5 - t) * 300]
      : [force.x - 26 - (t - 0.5) * 300, force.y - 22 - (t - 0.5) * 340];
  tell(4.5 + t, { type: "shots", shots: [{ id: 400, owner: 0, weapon: "missile", x, y }] });
}
tell(5.55, { type: "shots", shots: [] });
for (const { x, y } of [plain, heavy, superMag])
  tell(5.0, { type: "explode", x: x - 34, y: y - 34, radius: 20, weapon: "missile" });

tell(6.5, { type: "beam", x1: plain.x + 10, y1: plain.y - 26, x2: 520, y2: 60, weapon: "laser" });
tell(7.5, { type: "beam", x1: 700, y1: 0, x2: 700, y2: ground[700], weapon: "lightning" });
tell(8.5, { type: "beam", x1: 1000, y1: 0, x2: 1000, y2: 720, weapon: "death-beam" });
// The kinds of explosions, and burning Napalm
const kinds = [
  ["missile", {}],
  ["plasma-blast", {}],
  ["funky-bomb", { part: 0 }],
  ["funky-bomb", { part: 1 }],
  ["funky-bomb", { part: 3 }],
  ["dirt-ball", {}],
  ["baby-nuke", {}]
];
kinds.forEach(([weapon, more], i) =>
  tell(12, { type: "explode", x: 110 + i * 178, y: 300, radius: 75, weapon, ...more })
);
for (let i = 0; i <= 40; i++) {
  const depths = Array.from({ length: 60 + i * 3 }, (_, at) => (at < 6 ? at : 8));
  tell(15 + i / 20, { type: "burn", id: 500, x: 840 - i, depths, weapon: "napalm" });
}
tell(11, { type: "terrain", changes: [], tanks: without });
tell(20, { type: "terrain", changes: [], tanks: without });

writeFileSync(
  process.argv[2],
  `${told
    .sort(([a], [b]) => a - b)
    .map((line) => JSON.stringify(line))
    .join("\n")}\n`
);
