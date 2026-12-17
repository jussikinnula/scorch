import React, { useEffect, useMemo, useRef, useState } from "react";

import { BombIcon, FieldState, PlayerInfo, SHOTS_INTERVAL, Sky, TANK_TYPES } from "../../shared/protocol";
import { ballisticPower } from "../../shared/sim/ballistic";
import { createField, FIELD_WIDTH, TANK_WIDTHS } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { isFunkyLast, launch, Shot, stepShots, STEPS_PER_SECOND } from "../../shared/sim/shots";
import { DEFAULT_LAND, groundAt } from "../../shared/sim/terrain";
import { findWeapon, WEAPONS } from "../../shared/weapons";
import Field, { Action, dropPartTraces, extendPartTrace, noAction, shotDot } from "../components/Field";
import { drawWeapon, painted, projectileGrowth, ProjectileLook } from "../components/projectiles";
import { drawScenery } from "../components/Scenery";
import "./projectilesPreview.css";

interface Option<T extends string> {
  id: T;
  letter: string;
  name: string;
  about: string;
}

const STYLES: Option<ProjectileLook["style"] | "now">[] = [
  { id: "now", letter: "0", name: "Now", about: "The same white dot for every weapon." },
  {
    id: "metal",
    letter: "A",
    name: "Lit metal",
    about: "Painted steel with the light from above, whichever way it flies, as the new tanks."
  },
  {
    id: "drawn",
    letter: "B",
    name: "Drawn",
    about: "The same machines in three flat tones with a black line around them: clearest from far away, less real."
  },
  {
    id: "shop",
    letter: "C",
    name: "Icons of the shop",
    about:
      "The icons themselves where they are a picture of the thing. Those of the MIRV, the Leap Frog, the diggers and the sandhogs draw what the weapon does, so these are flat pictures made for this."
  }
];
const SIZES: Option<"s" | "m" | "l">[] = [
  { id: "s", letter: "S", name: "Small", about: "A Missile is 12 pixels of the field long." },
  { id: "m", letter: "M", name: "Middle", about: "A Missile is 16 pixels long, a little shorter than a tank is wide." },
  { id: "l", letter: "L", name: "Large", about: "A Missile is 22 pixels long, longer than a tank is wide." }
];
const SIZE_OF = { s: 0.75, m: 1, l: 1.4 };
const HUMOURS: Option<ProjectileLook["humour"]>[] = [
  { id: "none", letter: "0", name: "None", about: "Plain machines, told apart by shape and colour." },
  {
    id: "wink",
    letter: "A",
    name: "A wink",
    about:
      "Where it tells the weapon: the frog has eyes, Death's Head is a skull, the nukes have the sign of radiation, the Funky Bomb is a ball of mirrors, the sandhog is a hog, and a worm looks out of the dirt."
  },
  {
    id: "full",
    letter: "B",
    name: "All of it",
    about:
      "Also the teeth of a shark on the Missile, a pacifier on what is a baby, a grin on the Nuke, legs on the frog, sunglasses on the Funky Bomb, rollers as eight balls, a mole, a curly tail, and Hot Napalm as a chilli."
  }
];
const FIRES: Option<ProjectileLook["fire"]>[] = [
  { id: "none", letter: "0", name: "No flame", about: "Only Napalm glows, as it does in all three." },
  { id: "small", letter: "A", name: "A small flame", about: "Behind what is a missile. Bombs and balls have none." },
  { id: "glow", letter: "B", name: "A flame with light", about: "A longer flame that lights the air around it." }
];
const DIRTS: Option<ProjectileLook["dirt"]>[] = [
  { id: "lump", letter: "A", name: "Lumps", about: "A lump of dirt by size, as in the shop. Liquid Dirt is a drop." },
  { id: "missile", letter: "B", name: "Brown missiles", about: "The first idea of the issue: a missile of dirt." }
];
const SMALLS: Option<ProjectileLook["small"]>[] = [
  { id: "half", letter: "A", name: "Half the picture", about: "Bomb Icon Small draws the pictures at half the size." },
  { id: "dot", letter: "B", name: "The dot of now", about: "Bomb Icon Small keeps the small white dot." }
];

const COMPARED = [
  { id: "style", name: "Style" },
  { id: "size", name: "Size" },
  { id: "humour", name: "Humour" },
  { id: "fire", name: "Flame" },
  { id: "dirt", name: "Dirt" },
  { id: "small", name: "Bomb Icon Small" },
  { id: "chosen", name: "The chosen one beside now" }
] as const;
type Compared = (typeof COMPARED)[number]["id"];

const SKIES: { id: Sky; name: string }[] = [
  { id: "plain", name: "Plain" },
  { id: "shaded", name: "Shaded" },
  { id: "sunset", name: "Sunset" },
  { id: "stars", name: "Stars" },
  { id: "storm", name: "Stormy" },
  { id: "cavern", name: "Cavern" },
  { id: "black", name: "Black" }
];
const SPEEDS = [
  { id: "1", name: "As in the game" },
  { id: "0.5", name: "½" },
  { id: "0.25", name: "¼" },
  { id: "0.1", name: "⅒" },
  { id: "0", name: "Stopped" }
] as const;
const ICONS: { id: BombIcon; name: string }[] = [
  { id: "big", name: "Big" },
  { id: "small", name: "Small" },
  { id: "invisible", name: "Invisible" }
];
/** How wide the field is on each kind of screen, in pixels of the page. */
const SCREENS = [
  { id: "fit", name: "As it fits", width: null },
  { id: "upright", name: "Phone upright", width: 390 },
  { id: "sideways", name: "Phone sideways", width: 620 },
  { id: "desktop", name: "Desktop", width: 1280 }
] as const;
type Screen = (typeof SCREENS)[number]["id"];

const WAYS = [
  { id: "high", name: "High arc" },
  { id: "usual", name: "Usual" },
  { id: "flat", name: "Flat" }
] as const;
type Way = (typeof WAYS)[number]["id"];
const ANGLES: Record<Way, number> = { high: 70, usual: 60, flat: 32 };

/** The weapons that fly and are not only a point of light. */
export const FLYING = WEAPONS.filter(({ kind }) => !["charge", "plasma", "laser", "tracer"].includes(kind));
const SEVERAL = [
  { id: "ten", name: "Ten at once" },
  { id: "worst", name: "Two MIRVs, a Death's Head and a Funky Bomb" },
  { id: "tracer", name: "Tracer" }
];
const TEN = [
  "nuke",
  "missile",
  "deaths-head",
  "leap-frog",
  "hot-napalm",
  "ton-of-dirt",
  "funky-bomb",
  "heavy-digger",
  "heavy-roller",
  "baby-missile"
];

const PLAYERS: PlayerInfo[] = ["Ann", "Bo", "Cy", "Di", "Ed"].map((name, id) => ({
  id,
  name,
  connected: true,
  wins: 0,
  money: 0,
  score: 0,
  interest: 0,
  tank: TANK_TYPES[id % TANK_TYPES.length],
  team: id
}));

/** The game's own large field with five tanks on it: the same land for a seed. */
function makeField(seed: number, sky: Sky, bombIcon: BombIcon): FieldState {
  const widths = Object.fromEntries(PLAYERS.map((player) => [player.id, TANK_WIDTHS[player.tank]]));
  const ids = PLAYERS.map((player) => player.id);
  const scenery = { sky, ground: "earth" as const, seed };
  return {
    ...createField(ids, createRandom(seed), 0, "none", widths, "large", DEFAULT_LAND, scenery),
    bombIcon,
    tunnelling: true
  };
}

type Point = { x: number; y: number };

/** The projectiles of a shot at a target, each from a tank at the angle asked for. */
function shotsOf(field: FieldState, shot: string, way: Way, target: Point | null): Shot[] {
  const tanks = [...field.tanks].sort((a, b) => a.x - b.x);
  const fire = (weapon: string, from: number, at: Point, angle: number, id: number): Shot => {
    const tank = tanks[from];
    const aimed = { ...tank, angle: tank.x < at.x ? angle : 180 - angle };
    return launch({ ...aimed, power: ballisticPower(field, aimed, at) ?? 620 }, id, weapon);
  };
  const ground = (x: number) => ({ x, y: groundAt(field.terrain, x, field.height, field.scenery?.sky === "cavern") });
  if (shot === "ten")
    return TEN.map((weapon, i) => fire(weapon, i % 5, ground(140 + ((i * 397) % 1000)), 50 + ((i * 13) % 32), i + 1));
  if (shot === "worst")
    return ["mirv", "funky-bomb", "deaths-head", "mirv"].map((weapon, i) =>
      fire(weapon, i, ground([820, 560, 420, 300][i]), 66 + i * 3, i + 1)
    );
  // A roller comes down where it has the longest way to roll
  if (findWeapon(shot)?.kind === "roller" && !target) {
    const tops = field.terrain.map((_, x) => ground(x).y);
    const run = (x: number, side: 1 | -1) => {
      let n = 0;
      while (
        tops[x + side * (n + 1)] >= tops[x + side * n] &&
        !tanks.some((tank) => Math.abs(tank.x - x - side * n) < 20)
      )
        n++;
      return n;
    };
    const places = tanks.flatMap((_, from) =>
      [...tops.keys()]
        .filter((x) => x % 10 === 0 && Math.abs(x - tanks[from].x) > 250)
        .map((x) => ({ from, x: x + (tanks[from].x < x ? 12 : -12), far: run(x, tanks[from].x < x ? 1 : -1) }))
    );
    const best = places.sort((a, b) => b.far - a.far)[0];
    return [fire(shot, best.from, ground(best.x), ANGLES[way], 1)];
  }
  // From the tank that is far enough away for the arc to be seen
  const at = target ?? ground(Math.round((tanks[3].x + tanks[4].x) / 2));
  const from = [...tanks.keys()].sort(
    (a, b) => Math.abs(Math.abs(tanks[a].x - at.x) - 480) - Math.abs(Math.abs(tanks[b].x - at.x) - 480)
  )[0];
  return [fire(shot, from, at, ANGLES[way], 1)];
}

/** How long after everything is over the next shot comes with Repeat on, in milliseconds. */
const PAUSE = 1400;
const STEPS = Math.round((STEPS_PER_SECOND * SHOTS_INTERVAL) / 1000);

interface Battle {
  field: FieldState;
  shots: Shot[];
  nextId: number;
  /** When the next tick of the simulation is, on the clock of the page. */
  next: number;
  /** Since when nothing has moved. */
  quiet: number | null;
}

/**
 * A shot played by the simulation of the game, on a clock that can be slowed down and stopped: what flies and explodes
 * goes to each of the fields that are shown, so that they all show the same shot.
 */
function useBattle(
  start: FieldState,
  shot: string,
  way: Way,
  speed: number,
  repeat: boolean,
  count: number,
  target: Point | null,
  fired: number
) {
  const actions = useRef<Action[]>([]);
  while (actions.current.length < count) actions.current.push(noAction());
  const clock = useRef(1000);
  const [field, setField] = useState(start);
  const latest = useRef({ speed, repeat });
  latest.current = { speed, repeat };

  useEffect(() => {
    let battle: Battle;
    const begin = () => {
      const copy = structuredClone(start);
      battle = { field: copy, shots: shotsOf(copy, shot, way, target), nextId: 100, next: clock.current, quiet: null };
      for (const tank of copy.tanks) {
        const own = battle.shots.find(({ owner }) => owner === tank.id);
        if (own) tank.angle = Math.round((Math.atan2(-own.vy, own.vx) * 180) / Math.PI);
      }
      for (const action of actions.current) Object.assign(action, noAction());
      setField(structuredClone(battle.field));
    };

    /** Moves the battle by the time between two tellings of the server, and tells the fields what happened. */
    const advance = (now: number) => {
      let told = false;
      for (let step = 0; step < STEPS; step++) {
        const moved = stepShots(battle.field, battle.shots, () => battle.nextId++);
        battle.shots = moved.shots;
        for (const event of moved.events) {
          if (event.event === "explode") {
            const { x, y, radius, weapon, part } = event;
            for (const action of actions.current) {
              action.explosions.push({ x, y, radius, weapon, part, at: now });
              if (isFunkyLast({ weapon, radius, part }, battle.field.scale)) dropPartTraces(action.traces);
            }
          } else if (event.event === "burn") {
            const { id, x, depths, weapon } = event;
            for (const action of actions.current)
              action.burns = [...action.burns.filter((burn) => burn.id !== id), { id, x, depths, weapon, at: now }];
          } else if (event.event !== "beam") told = true;
        }
      }
      // As the server tells them (server/rooms.ts)
      const seen = battle.shots
        .filter((each) => !each.landing && !each.settlement && !each.wait && !each.last)
        .map(({ id, owner, weapon, x, y, part, walk, spill, pour, roll }) => ({
          id,
          owner,
          weapon,
          x: Math.round(x),
          y: Math.round(y),
          ...(part === undefined ? {} : { part }),
          ...(walk || roll || spill || pour ? { landed: true as const } : {})
        }));
      for (const action of actions.current) {
        for (const each of seen) {
          if (each.part === undefined) continue;
          const trace = action.traces.get(each.id) ?? { owner: each.owner, part: each.part, points: [] };
          const from = action.explosions.find(({ weapon, part }) => weapon === each.weapon && part === undefined);
          if (trace.points.length === 0 && from) trace.points.push({ x: from.x, y: from.y });
          extendPartTrace(trace, each, battle.field);
          action.traces.set(each.id, trace);
        }
        action.previous = action.shots;
        action.shots = seen;
        action.at = now;
      }
      if (told) setField(structuredClone(battle.field));
    };

    begin();
    let frame = 0;
    let last = performance.now();
    const tick = (real: number) => {
      const { speed, repeat } = latest.current;
      clock.current += Math.min(100, Math.max(0, real - last)) * speed;
      last = real;
      while (clock.current >= battle.next) {
        if (battle.shots.length > 0) advance(battle.next);
        else battle.quiet ??= battle.next;
        battle.next += SHOTS_INTERVAL;
      }
      if (battle.quiet !== null && repeat && clock.current - battle.quiet > PAUSE) begin();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [start, shot, way, target, fired, count]);

  return { field, actions: actions.current, clock };
}

/** The frames a second and the longest frame of the last second, read from requestAnimationFrame. */
function useFrameRate() {
  const [rate, setRate] = useState({ fps: 0, worst: 0 });
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let times: number[] = [];
    let shown = last;
    const tick = (now: number) => {
      times.push(now - last);
      last = now;
      if (now - shown > 1000) {
        setRate({ fps: Math.round((times.length * 1000) / (now - shown)), worst: Math.round(Math.max(...times)) });
        times = [];
        shown = now;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  return rate;
}

function Choice<T extends string>({
  label,
  options,
  value,
  onChange
}: {
  label: string;
  options: readonly { id: T; name: string; letter?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="shots__choice" role="group" aria-label={label}>
      <span className="shots__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === value ? "shots__button shots__button--on" : "shots__button"}
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.letter ? `${option.letter} · ${option.name}` : option.name}
        </button>
      ))}
    </div>
  );
}

/** The pixels around the first projectile in the air, enlarged without smoothing: what the screen really shows. */
function Loupe({ action, field, clock }: { action: Action; field: FieldState; clock: () => number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ action, field });
  latest.current = { action, field };
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const { action, field } = latest.current;
      const own = canvas.current;
      const context = own?.getContext("2d");
      const source = own?.parentElement?.querySelector<HTMLCanvasElement>("canvas.field");
      const shot = action.shots.find((each) => !each.landed) ?? action.shots[0];
      if (!own || !context || !source || !shot) return;
      const from = action.previous.find(({ id }) => id === shot.id) ?? shot;
      const t = Math.min(1, Math.max(0, (clock() - action.at) / SHOTS_INTERVAL));
      const scale = source.width / field.width;
      const size = 64 * Math.max(1, projectileGrowth(source.clientWidth ? field.width / source.clientWidth : 1));
      const wide = size * scale;
      context.imageSmoothingEnabled = false;
      context.fillStyle = "#000";
      context.fillRect(0, 0, own.width, own.height);
      context.drawImage(
        source,
        (from.x + (shot.x - from.x) * t) * scale - wide / 2,
        (from.y + (shot.y - from.y) * t) * scale - wide / 2,
        wide,
        wide,
        0,
        0,
        own.width,
        own.height
      );
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [clock]);
  return <canvas ref={canvas} className="shots__loupe" width={320} height={320} aria-hidden="true" />;
}

const HEADINGS = [
  { id: "-45", name: "Going up" },
  { id: "0", name: "Level" },
  { id: "45", name: "Coming down" },
  { id: "90", name: "Straight down" }
] as const;

type Pane = { title: string; look?: ProjectileLook };

/** Every weapon in flight beside each other, enlarged and as large as on the screen asked for, over a sky. */
function LineUp({
  panes,
  sky,
  heading,
  width,
  icon
}: {
  panes: Pane[];
  sky: Sky;
  heading: number;
  width: number;
  icon: BombIcon;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const own = canvas.current;
    const context = own?.getContext("2d");
    if (!own || !context) return;
    const draw = () => {
      const ratio = window.devicePixelRatio || 1;
      const page = own.clientWidth || 1000;
      const [names, high, top] = [130, 56, 26];
      const rows: { id: string; name: string; kind: { warhead?: boolean; part?: number } }[] = [
        ...FLYING.map(({ id, name }) => ({ id, name, kind: {} })),
        { id: "mirv", name: "MIRV, opened", kind: { warhead: true } },
        { id: "deaths-head", name: "Death's Head, opened", kind: { warhead: true } },
        ...[0, 2, 3].map((part) => ({ id: "funky-bomb", name: `Bomb ${part + 1} of a Funky Bomb`, kind: { part } }))
      ];
      const height = top + rows.length * high;
      own.width = page * ratio;
      own.height = height * ratio;
      own.style.height = `${height}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      drawScenery(context, 0, 0, page, height, { sky, ground: "earth", seed: 5 }, 0);
      // The lower part of each row is over the land, as a shot that comes down
      const column = (page - names) / panes.length;
      context.fillStyle = "rgba(0,0,0,0.55)";
      context.fillRect(0, 0, names, height);
      context.fillRect(0, 0, page, top);
      context.fillStyle = "#fff";
      context.font = "12px sans-serif";
      context.textBaseline = "middle";
      rows.forEach((row, i) => context.fillText(row.name, 6, top + (i + 0.5) * high, names - 10));
      panes.forEach((pane, i) => context.fillText(pane.title, names + i * column + 6, top / 2, column - 10));
      const scale = width / FIELD_WIDTH;
      const large = Math.min(2.4, (column * 0.5) / 34);
      panes.forEach(({ look }, i) => {
        const left = names + i * column;
        context.fillStyle = "#9a6038";
        context.fillRect(left + column * 0.82, top, column * 0.18, height - top);
        rows.forEach(({ id, kind }, row) => {
          const y = top + (row + 0.5) * high;
          const put = (x: number, zoom: number, growth: number) => {
            const pictured = look && icon !== "invisible" && (icon === "big" || look.small === "half");
            const times = growth * (icon === "small" ? 0.5 : 1);
            context.save();
            context.translate(x, y);
            context.scale(zoom, zoom);
            const view = { now: 1000, scale: zoom * ratio, growth: times, soft: true };
            // The middle of a missile is in the middle of its place, not its nose
            const back = look && pictured && !/roller|funky|dirt-|of-dirt/.test(id) ? 7 * times * look.size : 0;
            const [nx, ny] = [Math.cos(heading) * back, Math.sin(heading) * back];
            if (!pictured || !drawWeapon(context, id, nx, ny, heading, { ...view, look }, kind)) {
              const dot = shotDot(icon, findWeapon(id)?.kind === "tracer", 1 / zoom);
              if (dot !== null) {
                context.fillStyle = "#fff";
                context.beginPath();
                context.arc(0, 0, dot, 0, 2 * Math.PI);
                context.fill();
              }
            }
            context.restore();
          };
          put(left + column * 0.3, large, 1);
          put(left + column * 0.68, scale, projectileGrowth(1 / scale));
          put(left + column * 0.91, scale, projectileGrowth(1 / scale));
        });
      });
    };
    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, [panes, sky, heading, width, icon]);
  return <canvas ref={canvas} className="shots__line" role="img" aria-label="Every weapon in flight" />;
}

const titleOf = <T extends string>(options: Option<T>[], id: T) => {
  const option = options.find((each) => each.id === id)!;
  return `${option.letter} · ${option.name}`;
};

/**
 * A trial of the weapons in flight as pictures of what they are (issue 374), played by the simulation of the game on
 * its own field, beside the dot of now. Not linked from anywhere.
 */
export default function ProjectilesPreview() {
  const [compared, setCompared] = useState<Compared>("style");
  const [style, setStyle] = useState<ProjectileLook["style"] | "now">("metal");
  const [size, setSize] = useState<keyof typeof SIZE_OF>("m");
  const [humour, setHumour] = useState<ProjectileLook["humour"]>("wink");
  const [fire, setFire] = useState<ProjectileLook["fire"]>("small");
  const [dirt, setDirt] = useState<ProjectileLook["dirt"]>("lump");
  const [small, setSmall] = useState<ProjectileLook["small"]>("dot");
  const [icon, setIcon] = useState<BombIcon>("big");
  const [shot, setShot] = useState("missile");
  const [way, setWay] = useState<Way>("usual");
  const [sky, setSky] = useState<Sky>("shaded");
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]["id"]>("0.5");
  const [screen, setScreen] = useState<Screen>("fit");
  const [heading, setHeading] = useState<(typeof HEADINGS)[number]["id"]>("-45");
  const [loupe, setLoupe] = useState(true);
  const [soft, setSoft] = useState(false);
  const [repeat, setRepeat] = useState(true);
  const [full, setFull] = useState(false);
  const [seed, setSeed] = useState(374);
  const [target, setTarget] = useState<Point | null>(null);
  const [fired, setFired] = useState(0);
  const rate = useFrameRate();

  const start = useMemo(() => makeField(seed, sky, icon), [seed, sky, icon]);

  // The fields that are shown, and how the projectiles are drawn on each
  const panes = useMemo<Pane[]>(() => {
    const now: Pane = { title: "0 · Now" };
    const lookOf = (change: Partial<ProjectileLook>): ProjectileLook => ({
      style: style === "now" ? "metal" : style,
      size: SIZE_OF[size],
      humour,
      fire,
      dirt,
      small,
      ...change
    });
    if (compared === "style")
      return STYLES.map(({ id }) => ({
        title: titleOf(STYLES, id),
        look: id === "now" ? undefined : lookOf({ style: id })
      }));
    if (compared === "size")
      return [now, ...SIZES.map(({ id }) => ({ title: titleOf(SIZES, id), look: lookOf({ size: SIZE_OF[id] }) }))];
    if (compared === "humour")
      return [now, ...HUMOURS.map(({ id }) => ({ title: titleOf(HUMOURS, id), look: lookOf({ humour: id }) }))];
    if (compared === "fire")
      return [now, ...FIRES.map(({ id }) => ({ title: titleOf(FIRES, id), look: lookOf({ fire: id }) }))];
    if (compared === "dirt")
      return [now, ...DIRTS.map(({ id }) => ({ title: titleOf(DIRTS, id), look: lookOf({ dirt: id }) }))];
    if (compared === "small")
      return [now, ...SMALLS.map(({ id }) => ({ title: titleOf(SMALLS, id), look: lookOf({ small: id }) }))];
    return [now, { title: "The chosen one", look: style === "now" ? undefined : lookOf({}) }];
  }, [compared, style, size, humour, fire, dirt, small]);
  const chosen = useMemo<ProjectileLook | undefined>(
    () => (style === "now" ? undefined : { style, size: SIZE_OF[size], humour, fire, dirt, small }),
    [style, size, humour, fire, dirt, small]
  );

  const battle = useBattle(start, shot, way, Number(speed), repeat, full ? 1 : panes.length, target, fired);
  const clock = useRef(() => battle.clock.current).current;
  const again = () => setFired((n) => n + 1);
  const fireAt = (point: Point) => {
    setTarget(point);
    again();
  };
  /** What is compared, with what is needed to see it: the dirt by a lump of it, Small by the setting Small. */
  const compare = (next: Compared) => {
    setCompared(next);
    setIcon(next === "small" ? "small" : "big");
    if (next === "dirt") setShot("ton-of-dirt");
    if (next === "humour") setShot("leap-frog");
  };
  const width = SCREENS.find(({ id }) => id === screen)!.width;
  const rates = `${rate.fps} frames a second, longest frame ${rate.worst} ms, ${painted.count} pictures painted in ${Math.round(painted.ms)} ms`;
  const abouts: Option<string>[] =
    { style: STYLES, size: SIZES, humour: HUMOURS, fire: FIRES, dirt: DIRTS, small: SMALLS, chosen: [] }[compared] ??
    [];

  const playing = (
    <>
      <div className="shots__choice">
        <label className="shots__label" htmlFor="shots-weapon">
          Weapon
        </label>
        <select
          id="shots-weapon"
          value={shot}
          onChange={(event) => {
            setShot(event.target.value);
            again();
          }}
        >
          {[...SEVERAL, ...FLYING].map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        {["missile", "nuke", "mirv", "funky-bomb", "heavy-roller", "heavy-digger", "ten", "worst"].map((id) => (
          <button
            key={id}
            type="button"
            className={id === shot ? "shots__button shots__button--on" : "shots__button"}
            aria-pressed={id === shot}
            onClick={() => {
              setShot(id);
              again();
            }}
          >
            {[...SEVERAL, ...FLYING].find((each) => each.id === id)!.name}
          </button>
        ))}
      </div>
      <Choice label="Flight" options={WAYS} value={way} onChange={setWay} />
      <Choice label="Speed" options={SPEEDS} value={speed} onChange={setSpeed} />
    </>
  );

  return (
    <section className="shots">
      <h2>The weapons in flight</h2>
      <p className="shots__note">
        Issue 374, a trial to choose from. Press the field to fire at that place. The shots are played by the
        game&apos;s own simulation: the flight, the hit and the damage are the same in every look. A weapon hits with
        its nose, or with its middle if it is round, where the dot was. Everyone can now see which weapon is coming, not
        only the one who fired it.
      </p>
      <div className="shots__controls">
        <Choice label="Compare" options={COMPARED} value={compared} onChange={compare} />
        {playing}
        <Choice label="Sky" options={SKIES} value={sky} onChange={setSky} />
        <Choice label="Screen" options={SCREENS} value={screen} onChange={setScreen} />
        <div className="shots__choice">
          <button type="button" className="shots__button" onClick={again}>
            Fire again
          </button>
          <button type="button" className="shots__button" onClick={() => setFull(true)}>
            The chosen one, whole window
          </button>
          <button
            type="button"
            className="shots__button"
            onClick={() => {
              setTarget(null);
              setSeed((n) => n + 1);
            }}
          >
            Another land
          </button>
          <label className="shots__check">
            <input type="checkbox" checked={loupe} onChange={(event) => setLoupe(event.target.checked)} /> Enlarged
          </label>
          <label className="shots__check">
            <input type="checkbox" checked={repeat} onChange={(event) => setRepeat(event.target.checked)} /> Repeat
          </label>
          <label className="shots__check">
            <input type="checkbox" checked={soft} onChange={(event) => setSoft(event.target.checked)} /> Reduced motion
          </label>
          <span className="shots__rate" role="status">
            {rates}
          </span>
        </div>
      </div>
      {full && (
        <>
          <Field
            field={battle.field}
            players={PLAYERS}
            action={battle.actions[0]}
            wind={0}
            onPoint={fireAt}
            trial={{ look: chosen, clock, soft }}
          />
          <div className="shots__over">
            <button type="button" className="shots__button" onClick={() => setFull(false)}>
              Back
            </button>
            {playing}
            <span className="shots__rate">{rates}</span>
          </div>
        </>
      )}
      {/* Not drawn behind the whole window, so that its frame rate is its own */}
      {!full && (
        <>
          <div className={width ? "shots__panes shots__panes--sized" : "shots__panes"}>
            {panes.map((pane, i) => (
              <figure key={pane.title} className="shots__pane" style={width ? { width } : undefined}>
                <figcaption>{pane.title}</figcaption>
                <div className="shots__window" style={{ aspectRatio: `${start.width} / ${start.height}` }}>
                  <div
                    className="shots__field"
                    style={{ "--shape": `${start.width} / ${start.height}` } as React.CSSProperties}
                  >
                    <Field
                      field={battle.field}
                      players={PLAYERS}
                      action={battle.actions[i]}
                      wind={0}
                      boxed
                      onPoint={fireAt}
                      trial={{ look: pane.look, clock, soft }}
                    />
                  </div>
                  {loupe && <Loupe action={battle.actions[i]} field={battle.field} clock={clock} />}
                </div>
              </figure>
            ))}
          </div>
          <ul className="shots__about">
            {abouts.map((each) => (
              <li key={each.id}>
                <strong>{`${each.letter} · ${each.name}:`}</strong> {each.about}
              </li>
            ))}
          </ul>
          <h3>The choices</h3>
          <p className="shots__note">
            Each is chosen apart. What is compared above is shown in all its ways, with the others as chosen here.
          </p>
          <div className="shots__controls">
            <Choice label="Style" options={STYLES} value={style} onChange={setStyle} />
            <Choice label="Size" options={SIZES} value={size} onChange={setSize} />
            <Choice label="Humour" options={HUMOURS} value={humour} onChange={setHumour} />
            <Choice label="Flame" options={FIRES} value={fire} onChange={setFire} />
            <Choice label="Dirt" options={DIRTS} value={dirt} onChange={setDirt} />
            <Choice label="Small is" options={SMALLS} value={small} onChange={setSmall} />
            <Choice label="Bomb Icon" options={ICONS} value={icon} onChange={setIcon} />
          </div>
          <h3>Every weapon beside each other</h3>
          <p className="shots__note">
            In each column: enlarged, then as large as on the screen chosen above, over the sky and over the land.
          </p>
          <Choice label="Pointing" options={HEADINGS} value={heading} onChange={setHeading} />
          <LineUp
            panes={panes}
            sky={sky}
            heading={(Number(heading) * Math.PI) / 180}
            width={width ?? 1280}
            icon={icon}
          />
        </>
      )}
    </section>
  );
}
