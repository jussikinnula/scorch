/**
 * A destroyed tank that goes up in sparks (issue 461): orange-white sparks fly out from the tank along the rays of
 * holes that the simulation burns into the dirt (`case "sparks"` in `deathBlast`, shared/sim/shots.ts), with short
 * glowing tails, and fall at the end of their ray; the edges of the holes glow where a spark went through and cool;
 * and a short, soft pop of light is seen at the tank. The original shows "a burst of orange sparks that fly up and to
 * the sides and burn rays of holes into the dirt" (docs/ORIGINAL.md, "Death explosions"); how it draws them was not
 * measured, and the look here is our own.
 *
 * The screens are not told the angles of the rays: they are read from the holes in the changes of the terrain that come
 * right after the explosion (raysFrom), so every screen draws the same, with nothing new in the protocol. The holes of
 * the rays are smaller than anything else that is carved together with such an explosion: a real Riot Blast carves
 * circles of its starting radius and more, so it is never taken for sparks. Only the look: nothing in the simulation
 * changes, and no turn waits for the sparks.
 */
import { SPARK_HOLE, SPARK_REACH, SPARK_STEP } from "../../shared/sim/shots";
import { isDirt, Terrain, TerrainOp } from "../../shared/sim/terrain";
import { hash } from "./blasts";

/** The weapon whose explosion a death in sparks is told as, and the radius it is told with: a small Riot Blast. */
const SPARKS_WEAPON = "riot-blast";

/** A ray of sparks: which way it goes from the tank, in radians (0 to the right, PI/2 straight up), and how far. */
export interface SparkRay {
  angle: number;
  /** How far the sparks fly along it, in pixels of the field: to the far edge of its last hole. */
  reach: number;
  /** The holes it burnt, and how far along the ray each is. */
  holes: { x: number; y: number; r: number; distance: number }[];
}

/** A tank going up in sparks, on the clock of performance.now(). */
export interface SparkBurst {
  x: number;
  y: number;
  at: number;
  rays: SparkRay[];
}

/**
 * The rays of sparks of an explosion, read from the changes of the terrain told after it: the holes of SPARK_HOLE in
 * reach of it, one after another, a new ray where they start near the tank again. None when the explosion is not
 * that of a tank going up in sparks.
 */
export function raysFrom(explosion: { x: number; y: number; weapon: string }, changes: readonly TerrainOp[]) {
  if (explosion.weapon !== SPARKS_WEAPON) return [];
  const rays: SparkRay[] = [];
  let last = Infinity;
  for (const change of changes) {
    if (change.op !== "carve" || change.r !== SPARK_HOLE) continue;
    const distance = Math.hypot(change.x - explosion.x, change.y - explosion.y);
    if (distance > SPARK_REACH + SPARK_STEP) continue;
    // The holes of a ray come from the tank outwards: one that is nearer than the one before begins the next ray
    if (distance < last - SPARK_STEP / 2 || rays.length === 0) rays.push({ angle: 0, reach: 0, holes: [] });
    rays[rays.length - 1].holes.push({ x: change.x, y: change.y, r: change.r, distance });
    last = distance;
  }
  for (const ray of rays) {
    const end = ray.holes[ray.holes.length - 1];
    ray.angle = Math.atan2(explosion.y - end.y, end.x - explosion.x);
    ray.reach = end.distance + SPARK_HOLE;
  }
  return rays;
}

/** How the sparks look: one of the looks tried on the trial page, and the one of the game. */
export interface SparkLook {
  /** How many sparks fly along each ray. */
  perRay: number;
  /** How long the first spark takes to the end of its ray, in seconds, and how much later each next one starts. */
  travel: number;
  stagger: number;
  /** How long its tail is, in seconds of its flight, and how thick the spark is, in pixels of the field. */
  tail: number;
  width: number;
  /** How long a spark falls, fading, after the end of its ray, in seconds. */
  fall: number;
  /** How long the edge of a hole glows after a spark went through, in seconds. */
  rim: number;
  /** How bright the pop of light at the tank is at its brightest, from 0 to 1, and how far it reaches, in pixels. */
  pop: number;
  popSize: number;
  /** The colours: the head of a spark, its tail, and the edge of a hole as it cools: hot, warm and nearly cold. */
  head: string;
  tailColor: [number, number, number];
  cooling: [[number, number, number], [number, number, number], [number, number, number]];
}

const ORANGE: SparkLook["cooling"] = [
  [255, 236, 170],
  [255, 128, 32],
  [120, 24, 8]
];

/** The looks tried on the trial page; the one of the game is SPARK_LOOK. */
export const SPARK_LOOKS: { name: string; look: SparkLook | null }[] = [
  { name: "0 · Now", look: null },
  {
    name: "1 · Streaks",
    look: {
      perRay: 1,
      travel: 0.28,
      stagger: 0,
      tail: 0.09,
      width: 1.7,
      fall: 0.45,
      rim: 1,
      pop: 0.55,
      popSize: 22,
      head: "#fff6d8",
      tailColor: [255, 150, 40],
      cooling: ORANGE
    }
  },
  {
    name: "2 · Shower",
    look: {
      perRay: 3,
      travel: 0.32,
      stagger: 0.06,
      tail: 0.05,
      width: 1.2,
      fall: 0.6,
      rim: 1,
      pop: 0.5,
      popSize: 20,
      head: "#fff2c4",
      tailColor: [255, 140, 36],
      cooling: ORANGE
    }
  },
  {
    name: "3 · Smouldering",
    look: {
      perRay: 2,
      travel: 0.42,
      stagger: 0.1,
      tail: 0.06,
      width: 1.3,
      fall: 0.35,
      rim: 1.9,
      pop: 0.42,
      popSize: 18,
      head: "#ffe0a0",
      tailColor: [255, 110, 24],
      cooling: [
        [255, 220, 140],
        [240, 90, 20],
        [100, 16, 6]
      ]
    }
  }
];

/** The look of the game, chosen on the trial page. */
export const SPARK_LOOK = SPARK_LOOKS[2].look as SparkLook;

/** How much slower the sparks fly, and how much softer the pop is, for those who ask for less motion. */
const CALM = 2;
const CALM_POP = 0.3;
/** How fast a spark falls at the end of its ray, in pixels of the field a second each second, and how it slows across. */
const GRAVITY = 520;
const DRAG = 0.55;
/** The pop of light: how long it takes to its brightest, how fast it fades, and when it is gone, in seconds. */
const POP_RISE = 0.05;
const POP_FADE = 0.11;
const POP_TIME = 0.45;
/** How long the edge of a hole takes to light up after a spark has gone through, in seconds. */
const RIM_RISE = 0.05;
/** At how many points round its edge each hole is looked at for dirt. */
const RIM_POINTS = 12;
/** In how many steps an edge cools, and a spark fades, as they are drawn. */
const RIM_STEPS = 16;
const LEVEL_STEPS = 8;

/** How far along its ray a spark is, from 0 to 1, by how far through its flight it is: fast out, a little slower at the end. */
const along = (u: number) => u * (1.4 - 0.4 * u);
/** When, as a part of its flight, a spark is a part of the way along its ray: the opposite of along. */
const whenAlong = (part: number) => (1.4 - Math.sqrt(1.96 - 1.6 * Math.min(1, part))) / 0.8;
/** How fast a spark still flies at the end of its ray, as a part of its mean speed. */
const END_SPEED = 0.6;

/** How long a burst is seen, in seconds: until its last spark has fallen and the edges of its holes have cooled. */
export function burstTime(look: SparkLook, soft = false) {
  const travel = look.travel * (soft ? CALM : 1);
  return Math.max(
    POP_TIME,
    (look.perRay - 1) * look.stagger + travel * 1.2 + Math.max(look.fall, look.rim * (soft ? CALM : 1))
  );
}

/** The bursts that are still seen. */
export const followSparks = (bursts: SparkBurst[], look: SparkLook, now: number, soft = false) =>
  bursts.filter((burst) => now - burst.at < burstTime(look, soft) * 1000);

/** How long a spark takes to the end of its ray, in seconds: a little longer along a longer ray, and each a little apart. */
const travelOf = (ray: Pick<SparkRay, "angle" | "reach">, index: number, look: SparkLook, soft: boolean) =>
  look.travel * (soft ? CALM : 1) * (0.85 + 0.3 * hash(ray.angle, index, 1)) * (0.6 + (0.4 * ray.reach) / SPARK_REACH);

/**
 * Where a spark is a time after the burst, in seconds, or none if it has not left or has gone out: its place, its
 * place a tail earlier, and how bright it still is.
 */
export function sparkAt(
  burst: Pick<SparkBurst, "x" | "y">,
  ray: Pick<SparkRay, "angle" | "reach">,
  index: number,
  time: number,
  look: SparkLook,
  soft = false
): { x: number; y: number; tx: number; ty: number; level: number } | null {
  const travel = travelOf(ray, index, look, soft);
  const start = index * look.stagger * (0.7 + 0.6 * hash(ray.angle, index, 2));
  const place = (t: number) => {
    const cos = Math.cos(ray.angle);
    const sin = Math.sin(ray.angle);
    if (t <= travel) {
      const d = ray.reach * along(Math.max(0, t) / travel);
      return { x: burst.x + cos * d, y: burst.y - sin * d };
    }
    // Past the end of its ray it flies on, slowing, and falls
    const after = t - travel;
    const speed = (END_SPEED * ray.reach) / travel;
    const flown = speed * (1 - Math.exp(-after / DRAG)) * DRAG;
    return {
      x: burst.x + cos * (ray.reach + flown),
      y: burst.y - sin * (ray.reach + flown) + 0.5 * GRAVITY * after * after
    };
  };
  const t = time - start;
  if (t < 0) return null;
  // Calm, a spark goes out at the end of its ray instead of falling
  const fall = soft ? 0.12 : look.fall;
  if (t > travel + fall) return null;
  const level = t <= travel ? 1 : 1 - (t - travel) / fall;
  const head = place(t);
  const tail = place(Math.max(0, t - (soft ? 0 : look.tail)));
  return { x: head.x, y: head.y, tx: tail.x, ty: tail.y, level };
}

/** When the first spark of a ray goes through a hole, in seconds after the burst. */
function passes(ray: SparkRay, distance: number, look: SparkLook, soft: boolean) {
  return whenAlong(distance / ray.reach) * travelOf(ray, 0, look, soft);
}

/** The colour of an edge that cools, from hot (0) to cold (1). */
function cooled(look: SparkLook, part: number) {
  const [hot, warm, cold] = look.cooling;
  const [a, b, u] = part < 0.35 ? [hot, warm, part / 0.35] : [warm, cold, (part - 0.35) / 0.65];
  return a.map((value, i) => Math.round(value + (b[i] - value) * u));
}

/**
 * Draws the bursts of sparks: the edges of the holes that glow, the pop of light, and the sparks over them. pixel is a
 * pixel of the screen in pixels of the field, soft whether less motion is asked for, and particles how much of what
 * is only decoration is drawn (the quality): fewer sparks along each ray at the least.
 */
export function drawSparks(
  context: CanvasRenderingContext2D,
  bursts: readonly SparkBurst[],
  terrain: Terrain,
  now: number,
  look: SparkLook,
  pixel = 1,
  soft = false,
  particles = 1
) {
  if (bursts.length === 0) return;
  context.save();
  context.lineCap = "round";
  // What is drawn alike is gathered and drawn at once: an edge by how far it has cooled, a spark by how bright it still
  // is, in a few steps each. One stroke for each hole and each part of each spark cost a slowed phone its frames
  const edges = new Map<number, Path2D>();
  const sparks = new Map<string, { level: number; lead: boolean; parts: Path2D[]; heads: Path2D }>();
  const rim = look.rim * (soft ? CALM : 1);
  const perRay = Math.max(1, Math.round((soft ? 1 : look.perRay) * particles));
  for (const burst of bursts) {
    const time = (now - burst.at) / 1000;
    if (time < 0) continue;
    // The edges of the holes, where they are in dirt, glow from when the first spark went through
    for (const ray of burst.rays) {
      for (const hole of ray.holes) {
        const age = time - passes(ray, hole.distance, look, soft);
        if (age < 0 || age > rim) continue;
        const step = Math.min(RIM_STEPS - 1, Math.floor((age / rim) * RIM_STEPS));
        // Rising, it is the first step, hottest and faintest
        const key = age < RIM_RISE ? -1 : step;
        let path = edges.get(key);
        if (!path) edges.set(key, (path = new Path2D()));
        const edge = hole.r + 0.6;
        const half = Math.PI / RIM_POINTS;
        for (let i = 0; i < RIM_POINTS; i++) {
          const a = (i / RIM_POINTS) * 2 * Math.PI;
          if (!isDirt(terrain, hole.x + Math.cos(a) * (edge + 0.8), hole.y + Math.sin(a) * (edge + 0.8))) continue;
          path.moveTo(hole.x + Math.cos(a - half) * edge, hole.y + Math.sin(a - half) * edge);
          path.arc(hole.x, hole.y, edge, a - half, a + half);
        }
      }
    }
    // The pop of light at the tank: one soft pulse, never a strong flash
    if (time < POP_TIME) {
      const rise = Math.min(1, time / POP_RISE);
      const fading = time < POP_RISE ? 1 : Math.exp(-(time - POP_RISE) / POP_FADE);
      const end = Math.exp(-(POP_TIME - POP_RISE) / POP_FADE);
      const level = look.pop * (soft ? CALM_POP : 1) * rise * Math.max(0, (fading - end) / (1 - end));
      if (level > 0.005) {
        const light = context.createRadialGradient(burst.x, burst.y, 0, burst.x, burst.y, look.popSize);
        light.addColorStop(0, `rgba(255, 244, 214, ${level.toFixed(3)})`);
        light.addColorStop(0.35, `rgba(255, 170, 70, ${(level * 0.55).toFixed(3)})`);
        light.addColorStop(1, "rgba(255, 120, 30, 0)");
        context.fillStyle = light;
        context.beginPath();
        context.arc(burst.x, burst.y, look.popSize, 0, 2 * Math.PI);
        context.fill();
      }
    }
    // The sparks: a tail in three parts, faint at the back, rather than a gradient made for every spark in every
    // frame, and a bright head
    for (const ray of burst.rays) {
      for (let index = 0; index < perRay; index++) {
        const spark = sparkAt(burst, ray, index, time, look, soft);
        if (!spark) continue;
        const level = Math.ceil(spark.level * LEVEL_STEPS) / LEVEL_STEPS;
        const lead = index === 0;
        const key = `${level} ${lead}`;
        let group = sparks.get(key);
        if (!group) {
          group = { level, lead, parts: [new Path2D(), new Path2D(), new Path2D()], heads: new Path2D() };
          sparks.set(key, group);
        }
        const width = Math.max(pixel, look.width * (lead ? 1 : 0.8));
        if (spark.tx !== spark.x || spark.ty !== spark.y) {
          for (let part = 0; part < 3; part++) {
            const [from, to] = [part / 3, (part + 1) / 3];
            group.parts[part].moveTo(spark.tx + (spark.x - spark.tx) * from, spark.ty + (spark.y - spark.ty) * from);
            group.parts[part].lineTo(spark.tx + (spark.x - spark.tx) * to, spark.ty + (spark.y - spark.ty) * to);
          }
        }
        group.heads.moveTo(spark.x + width * 0.75, spark.y);
        group.heads.arc(spark.x, spark.y, width * 0.75, 0, 2 * Math.PI);
      }
    }
  }
  context.lineWidth = Math.max(pixel, 1.8);
  for (const [key, path] of edges) {
    const part = key < 0 ? 0 : (key + 0.5) / RIM_STEPS;
    const level = (key < 0 ? 0.5 : 1) * (1 - part) * (1 - part);
    const [r, g, b] = cooled(look, part);
    context.strokeStyle = `rgba(${r}, ${g}, ${b}, ${level.toFixed(3)})`;
    context.stroke(path);
  }
  const [tr, tg, tb] = look.tailColor;
  for (const { level, lead, parts, heads } of sparks.values()) {
    const width = Math.max(pixel, look.width * (lead ? 1 : 0.8));
    // From red-orange at the back to the colour of the tail at the front
    for (let part = 0; part < 3; part++) {
      const warm = 0.55 + 0.225 * part;
      const colour = `${tr}, ${Math.round(tg * warm)}, ${Math.round(tb * warm)}`;
      context.strokeStyle = `rgba(${colour}, ${(level * (0.35 + 0.3 * part)).toFixed(3)})`;
      context.lineWidth = width * (0.55 + 0.2 * part);
      context.stroke(parts[part]);
    }
    context.globalAlpha = level;
    context.fillStyle = look.head;
    context.fill(heads);
    context.globalAlpha = 1;
  }
  context.restore();
}
