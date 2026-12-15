import React, { useEffect, useMemo, useRef, useState } from "react";

import { FieldState, PlayerInfo, SHOTS_INTERVAL, Sky, TANK_TYPES } from "../../shared/protocol";
import { createField, TANK_WIDTHS } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import {
  DEATH_KINDS,
  DeathKind,
  deathShot,
  isFunkyLast,
  Shot,
  stepShots,
  STEPS_PER_SECOND
} from "../../shared/sim/shots";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import Field, { dropPartTraces, extendPartTrace, noAction } from "../components/Field";
import { BlowLook, BlowWhen, BurnLook, WreckTrial } from "../components/wrecks";
import { WreckLook } from "../wreckPaint";
import "./wrecksPreview.css";

type Look<T extends string> = { id: T; letter: string; name: string; about: string };

/** The looks to choose from (issue 299): how a tank blows up, what is left of it, and how that burns. */
const BLOWS: Look<BlowLook>[] = [
  {
    id: "drop",
    letter: "A",
    name: "Two plates",
    about: "A ball of fire over the tank, and two plates drop beside it."
  },
  {
    id: "plates",
    letter: "B",
    name: "Plates fly",
    about: "Six plates, cut from the tank itself, are thrown a little up and outwards. They land and stay lying."
  },
  {
    id: "turret",
    letter: "C",
    name: "The turret flies",
    about: "The turret is blown off whole with its barrel and comes down beside the wreck, with three plates."
  }
];
const WRECKS: Look<WreckLook>[] = [
  { id: "burnt", letter: "A", name: "Burnt out", about: "The tank nearly whole, black with soot, its barrel hanging." },
  {
    id: "open",
    letter: "B",
    name: "Blown open",
    about: "The hull is torn open on top, the turret has slid off it and the barrel lies over the front."
  },
  {
    id: "heap",
    letter: "C",
    name: "Fallen in",
    about: "A low heap: the hull is pressed flat and the turret lies in it. The nearest to the heap of now."
  }
];
const BURNS: Look<BurnLook>[] = [
  { id: "smoulder", letter: "A", name: "Smoulders", about: "Low flames for 4 seconds and smoke for 12." },
  {
    id: "burnout",
    letter: "B",
    name: "Burns out",
    about: "Flames as high as the tank that die down over 11 seconds under black smoke, which thins until 22."
  },
  {
    id: "long",
    letter: "C",
    name: "Burns on",
    about: "Higher flames for 30 seconds and smoke for a minute: most wrecks burn until the round is over."
  }
];
const WHENS: Look<BlowWhen>[] = [
  {
    id: "with",
    letter: "A",
    name: "With its explosion",
    about:
      "As in the original: the tank first catches fire, and 1.2 seconds later it explodes in one of its nine ways and breaks up in that."
  },
  {
    id: "once",
    letter: "B",
    name: "At once",
    about: "It breaks up as its energy runs out, and the burning wreck then explodes 1.2 seconds later."
  }
];

const COMPARE = [
  { id: "all", name: "The chosen ones beside now" },
  { id: "blow", name: "Blow-up" },
  { id: "wreck", name: "Wreck" },
  { id: "burn", name: "Fire" },
  { id: "when", name: "When" }
] as const;
type Compare = (typeof COMPARE)[number]["id"];

const DEATH_NAMES: Record<DeathKind, string> = {
  vanish: "Nothing seen",
  missile: "Missile",
  "baby-nuke": "Baby Nuke",
  nuke: "Nuke",
  "funky-bomb": "Funky Bomb",
  napalm: "Napalm",
  beam: "Beam",
  sparks: "Sparks",
  dirt: "Dirt"
};
type DeathChoice = DeathKind | "each";
const DEATHS: { id: DeathChoice; name: string }[] = [
  { id: "vanish", name: DEATH_NAMES.vanish },
  { id: "each", name: "One of each" },
  ...DEATH_KINDS.filter(({ death }) => death !== "vanish").map(({ death }) => ({ id: death, name: DEATH_NAMES[death] }))
];
/** One tank for each kind of death, the large ones last, so that they do not blow away what is still to come. */
const IN_TURN: DeathKind[] = [
  "vanish",
  "missile",
  "napalm",
  "sparks",
  "beam",
  "dirt",
  "funky-bomb",
  "baby-nuke",
  "nuke"
];

const SKIES: { id: Sky; name: string }[] = [
  { id: "plain", name: "Plain (day)" },
  { id: "shaded", name: "Shaded" },
  { id: "sunset", name: "Sunset" },
  { id: "stars", name: "Stars (night)" },
  { id: "storm", name: "Stormy" }
];
const WINDS = [
  { id: "0", name: "Calm" },
  { id: "40", name: "Breeze" },
  { id: "-120", name: "Strong" }
] as const;
const SPEEDS = [
  { id: "1", name: "As in the game" },
  { id: "0.25", name: "¼" },
  { id: "0", name: "Stopped" }
] as const;

const SHOWN_LOOKS = [
  { id: "now", name: "0 · Now" },
  { id: "chosen", name: "The chosen ones" }
] as const;

const playersOf = (count: number): PlayerInfo[] =>
  Array.from({ length: count }, (_, id) => ({
    id,
    name: "",
    connected: true,
    wins: 0,
    money: 0,
    score: 0,
    interest: 0,
    tank: TANK_TYPES[id % TANK_TYPES.length],
    team: id
  }));
const SEVEN = playersOf(TANK_TYPES.length);
const TEN = playersOf(10);

const SLOT = 62;

/** A narrow field with a tank of each type on gently rolling ground, seen close. */
function strip(sky: Sky, wind: number): FieldState {
  const [width, height] = [SLOT * SEVEN.length, 150];
  const ground = (x: number) => Math.round(112 + 4 * Math.sin(x / 31) + 2 * Math.sin(x / 13));
  const tops = Array.from({ length: width }, (_, x) => ground(x));
  const tanks = SEVEN.map(({ id, tank }) => {
    const x = SLOT * (id + 0.5);
    const half = TANK_WIDTHS[tank] / 2 + 2;
    for (let at = Math.floor(x - half); at <= Math.ceil(x + half); at++) tops[at] = ground(x);
    const angle = id % 2 ? 125 : 50;
    return { id, x, y: ground(x), angle, power: 500, energy: 100, shield: 0, shieldMax: 0, width: TANK_WIDTHS[tank] };
  });
  const terrain = tops.map((top) => [top, height]);
  return { width, height, terrain, tanks, wind, walls: "none", scenery: { sky, ground: "earth", seed: 299 } };
}

/** The game's own large field with ten tanks on it. */
function wholeField(sky: Sky, wind: number): FieldState {
  const widths = Object.fromEntries(TEN.map(({ id, tank }) => [id, TANK_WIDTHS[tank]]));
  const ids = TEN.map(({ id }) => id);
  const scenery = { sky, ground: "earth" as const, seed: 303 };
  return { ...createField(ids, createRandom(303), 0, "none", widths, "large", DEFAULT_LAND, scenery), wind };
}

const STEPS = Math.round((STEPS_PER_SECOND * SHOTS_INTERVAL) / 1000);
/** When the first tank is destroyed, how long after it each of the others is, and how long it is all shown, in milliseconds. */
const FIRST = 700;
const APART = { strip: 260, whole: 900 };
const SHOWN = 26000;

/**
 * Destroys the tanks of a field one after another and lets the simulation of the game play their explosions, on a
 * clock that can be slowed down and stopped. Every field that is shown is told the same.
 */
function useDeaths(start: FieldState, deaths: DeathChoice, speed: number, count: number, apart: number, again: number) {
  const actions = useMemo(() => Array.from({ length: count }, noAction), [count, start, deaths, again]);
  const clock = useRef(1000);
  const [field, setField] = useState(start);
  const pace = useRef(speed);
  pace.current = speed;

  useEffect(() => {
    let battle: FieldState;
    let shots: Shot[];
    let nextId: number;
    let began: number;
    let next: number;
    let left: number[];
    const begin = () => {
      battle = structuredClone(start);
      shots = [];
      nextId = 1;
      began = next = clock.current;
      left = [...battle.tanks].sort((a, b) => a.x - b.x).map(({ id }) => id);
      for (const action of actions) Object.assign(action, noAction());
      setField(structuredClone(battle));
    };
    const advance = (now: number) => {
      let told = false;
      while (left.length > 0 && now >= began + FIRST + (battle.tanks.length - left.length) * apart) {
        const turn = battle.tanks.length - left.length;
        const tank = battle.tanks.find(({ id }) => id === left[0])!;
        left.shift();
        told = true;
        // One that another has already destroyed has an explosion of its own coming
        if (tank.energy <= 0) continue;
        tank.energy = 0;
        const kind = deaths === "each" ? IN_TURN[turn % IN_TURN.length] : deaths;
        shots.push(
          deathShot(
            tank,
            tank.id,
            nextId++,
            DEATH_KINDS.find(({ death }) => death === kind)
          )
        );
      }
      for (let step = 0; step < STEPS; step++) {
        const moved = stepShots(battle, shots, () => nextId++);
        shots = moved.shots;
        for (const event of moved.events) {
          for (const action of actions) {
            if (event.event === "explode") {
              const { x, y, radius, weapon, part } = event;
              action.explosions.push({ x, y, radius, weapon, part, at: now });
              if (isFunkyLast({ weapon, radius, part }, battle.scale)) dropPartTraces(action.traces);
            } else if (event.event === "beam") {
              const { x1, y1, x2, y2, weapon } = event;
              action.beams.push({ x1, y1, x2, y2, at: now, death: weapon === "death-beam" });
            } else if (event.event === "burn") {
              const { id, x, depths, weapon } = event;
              action.burns = [...action.burns.filter((burn) => burn.id !== id), { id, x, depths, weapon, at: now }];
            }
          }
          told = true;
        }
      }
      const seen = shots
        .filter((each) => !each.landing && !each.settlement && !each.wait && !each.last)
        .map(({ id, owner, weapon, x, y, part }) => ({ id, owner, weapon, x, y, part }));
      for (const action of actions) {
        for (const each of seen) {
          if (each.part === undefined) continue;
          const trace = action.traces.get(each.id) ?? { owner: each.owner, part: each.part, points: [] };
          extendPartTrace(trace, each, battle);
          action.traces.set(each.id, trace);
        }
        action.previous = action.shots;
        action.shots = seen;
        action.at = now;
      }
      if (told) setField(structuredClone(battle));
    };

    begin();
    let frame = 0;
    let last = performance.now();
    const tick = (real: number) => {
      clock.current += Math.min(100, Math.max(0, real - last)) * pace.current;
      last = real;
      while (clock.current >= next) {
        advance(next);
        next += SHOTS_INTERVAL;
      }
      if (clock.current - began > SHOWN) begin();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [start, deaths, actions, apart]);

  return { field, actions, clock };
}

/** The frames a second and the longest frame of the last second. */
function FrameRate() {
  const [rate, setRate] = useState({ fps: 0, worst: 0 });
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let shown = last;
    let times: number[] = [];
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
  return (
    <span className="wrecks__rate">
      {rate.fps} frames a second, longest frame {rate.worst} ms
    </span>
  );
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
    <div className="wrecks__choice" role="group" aria-label={label}>
      <span className="wrecks__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === value ? "wrecks__button wrecks__button--on" : "wrecks__button"}
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.letter ? `${option.letter} · ${option.name}` : option.name}
        </button>
      ))}
    </div>
  );
}

const titleOf = <T extends string>(looks: Look<T>[], id: T) => {
  const look = looks.find((each) => each.id === id)!;
  return `${look.letter} · ${look.name}`;
};

/**
 * A trial of how a destroyed tank blows up, what is left of it and how that burns (issue 299), each chosen apart and
 * beside how it is now. Not linked from anywhere.
 */
export default function WrecksPreview() {
  const [compare, setCompare] = useState<Compare>("all");
  const [blow, setBlow] = useState<BlowLook>("plates");
  const [wreck, setWreck] = useState<WreckLook>("open");
  const [burn, setBurn] = useState<BurnLook>("burnout");
  const [when, setWhen] = useState<BlowWhen>("with");
  const [deaths, setDeaths] = useState<DeathChoice>("vanish");
  const [sky, setSky] = useState<Sky>("plain");
  const [wind, setWind] = useState<(typeof WINDS)[number]["id"]>("40");
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]["id"]>("1");
  const [soft, setSoft] = useState(false);
  const [full, setFull] = useState(false);
  const [shown, setShown] = useState<"now" | "chosen">("chosen");
  const [again, setAgain] = useState(0);

  const panes = useMemo(() => {
    const chosen: WreckTrial = { blow, wreck, burn, when };
    const now = { title: "0 · Now", looks: undefined as WreckTrial | undefined };
    if (compare === "blow")
      return [now, ...BLOWS.map(({ id }) => ({ title: titleOf(BLOWS, id), looks: { ...chosen, blow: id } }))];
    if (compare === "wreck")
      return [now, ...WRECKS.map(({ id }) => ({ title: titleOf(WRECKS, id), looks: { ...chosen, wreck: id } }))];
    if (compare === "burn")
      return [now, ...BURNS.map(({ id }) => ({ title: titleOf(BURNS, id), looks: { ...chosen, burn: id } }))];
    if (compare === "when")
      return [now, ...WHENS.map(({ id }) => ({ title: titleOf(WHENS, id), looks: { ...chosen, when: id } }))];
    const title = [titleOf(BLOWS, blow), titleOf(WRECKS, wreck), titleOf(BURNS, burn), titleOf(WHENS, when)];
    return [now, { title: title.join(", "), looks: chosen }];
  }, [compare, blow, wreck, burn, when]);

  const start = useMemo(() => (full ? wholeField : strip)(sky, Number(wind)), [full, sky, wind]);
  const apart = full ? APART.whole : APART.strip;
  const played = useDeaths(start, deaths, Number(speed), full ? 1 : panes.length, apart, again);
  const clock = () => played.clock.current;
  // The field of before is still shown until the new one has begun
  const ready = played.field.width === start.width;
  const chosen: WreckTrial = { blow, wreck, burn, when };

  const playing = (
    <>
      <Choice label="Death" options={DEATHS} value={deaths} onChange={setDeaths} />
      <Choice label="Sky" options={SKIES} value={sky} onChange={setSky} />
      <Choice label="Speed" options={SPEEDS} value={speed} onChange={setSpeed} />
    </>
  );
  const restart = (
    <button type="button" className="wrecks__button" onClick={() => setAgain((n) => n + 1)}>
      Again
    </button>
  );

  return (
    <section className="wrecks">
      <h2>Destroyed tanks</h2>
      <p className="wrecks__note">
        Issue 299. The tanks are destroyed one after another, and the game&apos;s own simulation plays their explosions:
        what they do to the ground and to the others is the same in every look. Four things are chosen apart.
      </p>
      <div className="wrecks__controls">
        <Choice label="Compare" options={COMPARE} value={compare} onChange={setCompare} />
        <Choice label="Blow-up" options={BLOWS} value={blow} onChange={setBlow} />
        <Choice label="Wreck" options={WRECKS} value={wreck} onChange={setWreck} />
        <Choice label="Fire" options={BURNS} value={burn} onChange={setBurn} />
        <Choice label="When" options={WHENS} value={when} onChange={setWhen} />
        {playing}
        <Choice label="Wind" options={WINDS} value={wind} onChange={setWind} />
        <div className="wrecks__choice">
          {restart}
          <button type="button" className="wrecks__button" onClick={() => setFull(true)}>
            Ten tanks, whole window
          </button>
          <label className="wrecks__check">
            <input type="checkbox" checked={soft} onChange={(event) => setSoft(event.target.checked)} /> Reduced motion
          </label>
          <FrameRate />
        </div>
      </div>
      {full && ready && (
        <>
          <Field
            field={played.field}
            players={TEN}
            action={played.actions[0]}
            wind={start.wind}
            trial={{ wrecks: shown === "chosen" ? chosen : undefined, clock, soft }}
          />
          <div className="wrecks__over">
            <div className="wrecks__choice">
              <button type="button" className="wrecks__button" onClick={() => setFull(false)}>
                Back
              </button>
              {restart}
              <FrameRate />
            </div>
            <Choice label="Look" options={SHOWN_LOOKS} value={shown} onChange={setShown} />
            {playing}
          </div>
        </>
      )}
      {!full && ready && (
        <div className="wrecks__panes">
          {panes.map((pane, i) => (
            <figure
              key={pane.title}
              className="wrecks__pane"
              style={{ "--shape": `${start.width} / ${start.height}` } as React.CSSProperties}
            >
              <figcaption>{pane.title}</figcaption>
              <Field
                field={played.field}
                players={SEVEN}
                action={played.actions[i]}
                wind={start.wind}
                boxed
                trial={{ wrecks: pane.looks, clock, soft }}
              />
            </figure>
          ))}
        </div>
      )}
      <ul className="wrecks__about">
        {[
          { name: "Blow-up", looks: BLOWS },
          { name: "Wreck", looks: WRECKS },
          { name: "Fire", looks: BURNS },
          { name: "When", looks: WHENS }
        ].flatMap(({ name, looks }) =>
          (looks as Look<string>[]).map((look) => (
            <li key={name + look.id}>
              <strong>{`${name} ${look.letter} · ${look.name}:`}</strong> {look.about}
            </li>
          ))
        )}
      </ul>
    </section>
  );
}
