/**
 * Measures what the forms of the land (issue 467, shared/sim/landForms.ts) change in play, with the simulation of
 * the game: over many seeds of each form, how high and steep the land is, where tanks can stand and how often they
 * slip when they move, how far and over what the shots must go, how often the computer players hit with the same
 * skill, and how much dirt falls after a hit; and the same for the game as a whole, each form as often as it comes
 * (FORM_WEIGHTS). Writes client/views/landNumbers.json, which the page #/land shows.
 *
 *   TS_NODE_PROJECT=tsconfig.server.json TS_NODE_TRANSPILE_ONLY=1 node -r ts-node/register tools/terrain/measure.ts [seeds]
 *
 * 500 seeds take about six minutes: the Spoiler tries its shots out with the simulation.
 */
import { writeFileSync } from "fs";
import { join } from "path";

import { chooseAim, ComputerKind, hasLineOfFire } from "../../client/solo/aim";
import { DEFAULT_MAX_WIND, FieldState, LAND_FORMS, LandForm } from "../../shared/protocol";
import { createField, TANK_WIDTH, widthOf } from "../../shared/sim/field";
import { FORM_WEIGHTS, generateLand } from "../../shared/sim/landForms";
import { applyMove, planMove } from "../../shared/sim/move";
import { blastRadius, launch, stepShots } from "../../shared/sim/shots";
import { createRandom } from "../../shared/sim/random";
import { carve, Terrain } from "../../shared/sim/terrain";
import { DEFAULT_WEAPON, findWeapon } from "../../shared/weapons";

const SEEDS = Number(process.argv[2] ?? 300);
/** Four tanks, as a small game. */
const PLAYERS = [0, 1, 2, 3];
/** The computer players measured: one that shoots straight, one that corrects shot by shot, one that does both, and one that tries its shots out.
 * The Poolshark is left out: without walls it aims as the Shooter. */
const KINDS: ComputerKind[] = ["shooter", "tosser", "chooser", "spoiler"];
/** How many shots a Tosser and a Chooser have to get closer. */
const TOSSER_SHOTS = 3;
/** How far a tank is driven each way to see whether it slips, in steps of the original. */
const DRIVE_STEPS = 40;
/** A ground is level enough to stand on without digging much when it varies less than this under a tank, in pixels. */
const LEVEL = 4;
/** The slope is measured over this many pixels, about a third of a tank: column to column it is mostly rounding. */
const SPAN = 8;

const tops = (terrain: Terrain) => terrain.map((column) => column[0]);
const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / Math.max(1, values.length);
const percentile = (values: number[], p: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0;
};
const round = (value: number, digits = 1) => Number(value.toFixed(digits));

/** Fires an aim of a tank on a copy of the field: where the shot ended, and the damage it did to the other tanks. */
function fire(field: FieldState, shooter: number, aim: { angle: number; power: number }) {
  const copy = structuredClone(field);
  const tank = copy.tanks.find(({ id }) => id === shooter)!;
  let shots = [launch({ ...tank, ...aim }, 1)];
  let x = shots[0].x;
  let damage = 0;
  for (let i = 0; i < 1500 && shots.length; i++) {
    const next = stepShots(copy, shots);
    x = next.events.find((event) => event.event === "explode")?.x ?? next.shots[0]?.x ?? x;
    for (const event of next.events) if (event.event === "damage" && event.id !== shooter) damage += event.amount;
    shots = next.shots;
  }
  return { x, damage };
}

/** Whether a computer player of a kind hits another tank with its first shot: a Tosser and a Chooser, which correct shot by shot, with any of their shots. */
function hits(field: FieldState, shooter: number, kind: ComputerKind, seed: number) {
  const request = { field, shooter, kind, seed, weapon: DEFAULT_WEAPON };
  let aim = chooseAim(request);
  if (!aim) return false;
  const shots = kind === "tosser" || kind === "chooser" ? TOSSER_SHOTS : 1;
  for (let shot = 0; shot < shots && aim; shot++) {
    const { x, damage } = fire(field, shooter, aim);
    if (damage > 0) return true;
    aim = chooseAim({ ...request, seed: seed * 100 + shot, attempt: { ...aim, impactX: x } });
  }
  return false;
}

/** How much dirt falls when a hole is made: the dirt of each column above its lowest piece, and how far it falls. */
function fallen(terrain: Terrain, height: number) {
  let dirt = 0;
  let drop = 0;
  for (const column of terrain) {
    if (column.length <= 2) continue;
    let under = height;
    for (let i = column.length - 2; i >= 0; i -= 2) {
      const piece = column[i + 1] - column[i];
      if (i < column.length - 2) {
        dirt += piece;
        drop += piece * (under - column[i + 1]);
      }
      under -= piece;
    }
  }
  return { dirt, drop };
}

interface Tally {
  highest: number[];
  lowest: number[];
  middle: number[];
  slope: number[];
  slope90: number[];
  steep45: number[];
  level: number[];
  notch: number[];
  slips: number;
  blocked: number;
  drives: number;
  hidden: number;
  pairs: number;
  hill: number[];
  climb: number[];
  hit: Record<string, number>;
  shots: number;
  dirt: number[];
  drop: number[];
}

const tally = (): Tally => ({
  highest: [],
  lowest: [],
  middle: [],
  slope: [],
  slope90: [],
  steep45: [],
  level: [],
  notch: [],
  slips: 0,
  blocked: 0,
  drives: 0,
  hidden: 0,
  pairs: 0,
  hill: [],
  climb: [],
  hit: Object.fromEntries(KINDS.map((kind) => [kind, 0])),
  shots: 0,
  dirt: [],
  drop: []
});

const MISSILE = blastRadius(findWeapon("missile") ?? findWeapon(DEFAULT_WEAPON)!);

function measure(form: LandForm, seed: number, into: Tally) {
  // The land before the tanks are put on it: the field of the seed has the same land with the spots of the tanks
  const scenery = { sky: "plain" as const, ground: "earth" as const, seed, form };
  const field = createField(PLAYERS, createRandom(seed), DEFAULT_MAX_WIND, "none", {}, "large", undefined, scenery);
  // The land before the tanks are put on it: the field draws the same land first, and then digs a spot for each
  const bare = generateLand(form, field.width, field.height, createRandom(seed));
  const { width, height } = field;
  const land = tops(bare);

  into.highest.push(Math.min(...land) / height);
  into.lowest.push(Math.max(...land) / height);
  into.middle.push(mean(land) / height);
  const angles = land.slice(SPAN).map((y, x) => (Math.atan(Math.abs(y - land[x]) / SPAN) * 180) / Math.PI);
  into.slope.push(mean(angles));
  into.slope90.push(percentile(angles, 0.9));
  into.steep45.push(angles.filter((a) => a > 45).length / angles.length);
  // Where a tank could stand on the land as it is, without a spot dug for it
  const half = TANK_WIDTH / 2;
  let level = 0;
  for (let x = half; x < width - half; x++) {
    const under = land.slice(x - half, x + half + 1);
    if (Math.max(...under) - Math.min(...under) <= LEVEL) level++;
  }
  into.level.push(level / (width - 2 * half));

  for (const tank of field.tanks) {
    const under = land.slice(Math.round(tank.x - widthOf(tank) / 2 - 2), Math.round(tank.x + widthOf(tank) / 2 + 3));
    into.notch.push(Math.max(...under) - Math.min(...under));
    // Driven each way with fuel: whether it slips somewhere, or is stopped by ground too steep to climb
    for (const direction of [-1, 1] as const) {
      const copy = structuredClone(field);
      const driven = copy.tanks.find(({ id }) => id === tank.id)!;
      into.drives++;
      for (let step = 0; step < DRIVE_STEPS; step++) {
        const move = planMove(copy, driven, direction);
        if (!move) {
          if (driven.x - widthOf(driven) / 2 > 2 && driven.x + widthOf(driven) / 2 < width - 3) into.blocked++;
          break;
        }
        if (move.fall > 0) {
          into.slips++;
          break;
        }
        applyMove(driven, move, 0);
      }
    }
  }

  // The neighbours: how high the land between them rises over the higher of the two, and how far up a shot goes
  const order = [...field.tanks].sort((a, b) => a.x - b.x);
  for (let i = 1; i < order.length; i++) {
    const [a, b] = [order[i - 1], order[i]];
    into.pairs++;
    if (!hasLineOfFire(field, a, b)) into.hidden++;
    const between = land.slice(Math.round(a.x + half), Math.round(b.x - half));
    const crest = between.length ? Math.min(...between) : Math.min(a.y, b.y);
    into.hill.push(Math.max(0, Math.min(a.y, b.y) - crest));
    into.climb.push(Math.abs(a.y - b.y));
  }

  // Each kind of computer player fires from each tank at the tank it chooses
  for (const shooter of field.tanks) {
    into.shots++;
    for (const kind of KINDS) if (hits(field, shooter.id, kind, seed * 7 + shooter.id)) into.hit[kind]++;
  }

  // A Missile hits the ground under each tank: how much dirt is left hanging over the crater, and how far it falls
  for (const tank of field.tanks) {
    const terrain = structuredClone(field.terrain);
    carve(terrain, tank.x, tank.y, MISSILE);
    const { dirt, drop } = fallen(terrain, height);
    into.dirt.push(dirt);
    into.drop.push(dirt > 0 ? drop / dirt : 0);
  }
}

const results: Record<string, Record<string, unknown>> = {};
for (const form of LAND_FORMS) {
  const started = Date.now();
  const t = tally();
  for (let seed = 1; seed <= SEEDS; seed++) measure(form, seed, t);
  results[form] = {
    highest: round(mean(t.highest) * 100),
    lowest: round(mean(t.lowest) * 100),
    middle: round(mean(t.middle) * 100),
    slope: round(mean(t.slope)),
    slope90: round(mean(t.slope90)),
    steep45: round(mean(t.steep45) * 100),
    level: round(mean(t.level) * 100),
    notch: round(mean(t.notch)),
    notch90: round(percentile(t.notch, 0.9)),
    slips: round((t.slips / t.drives) * 100),
    blocked: round((t.blocked / t.drives) * 100),
    hidden: round((t.hidden / t.pairs) * 100),
    hill: round(mean(t.hill)),
    hill90: round(percentile(t.hill, 0.9)),
    climb: round(mean(t.climb)),
    hit: Object.fromEntries(KINDS.map((kind) => [kind, round((t.hit[kind] / t.shots) * 100)])),
    dirt: round(mean(t.dirt), 0),
    drop: round(mean(t.drop))
  };
  console.log(form, `${((Date.now() - started) / 1000).toFixed(0)} s`, JSON.stringify(results[form]));
}

/** The game as a whole: each number of each form as often as the form comes. */
const total = LAND_FORMS.reduce((sum, form) => sum + FORM_WEIGHTS[form], 0);
const mix = (value: (numbers: Record<string, unknown>) => number) =>
  round(LAND_FORMS.reduce((sum, form) => sum + value(results[form]) * FORM_WEIGHTS[form], 0) / total);
const game: Record<string, unknown> = {};
for (const key of Object.keys(results.classic)) {
  game[key] =
    key === "hit"
      ? Object.fromEntries(KINDS.map((kind) => [kind, mix((n) => (n.hit as Record<string, number>)[kind])]))
      : mix((n) => n[key] as number);
}
console.log("game", JSON.stringify(game));

const out = join(__dirname, "../../client/views/landNumbers.json");
const weights = Object.fromEntries(LAND_FORMS.map((form) => [form, FORM_WEIGHTS[form]]));
writeFileSync(
  out,
  JSON.stringify(
    { seeds: SEEDS, tanks: PLAYERS.length, span: SPAN, kinds: KINDS, weights, forms: { ...results, game } },
    null,
    2
  ) + "\n"
);
console.log("wrote", out);
