import React, { useEffect, useMemo, useRef, useState } from "react";

import { ExplosionScale, FieldState, PlayerInfo, SHOTS_INTERVAL, Sky, TANK_TYPES } from "../../shared/protocol";
import { ballisticPower } from "../../shared/sim/ballistic";
import { createField, TANK_WIDTHS } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEATH_KINDS, deathShot, isFunkyLast, launch, Shot, stepShots, STEPS_PER_SECOND } from "../../shared/sim/shots";
import { DEFAULT_LAND, groundAt } from "../../shared/sim/terrain";
import Field, { Action, dropPartTraces, extendPartTrace, noAction } from "../components/Field";
import { Bits, BlastLook, FUNKY_FIRES, NUKE_FIRES, PLAIN_FIRES, prepareFilms } from "../components/fire";
import { smokeColor } from "../components/smoke";
import "./blastPreview.css";

type Look<T extends string> = { id: T; letter: string; name: string; about: string };
type PlainId = "now" | keyof typeof PLAIN_FIRES;
type FunkyId = "now" | keyof typeof FUNKY_FIRES;
type NukeId = "now" | keyof typeof NUKE_FIRES;

/** The looks of a plain explosion of fire to choose from (issue 301). */
const PLAINS: Look<PlainId>[] = [
  { id: "now", letter: "0", name: "Now", about: "The original's ball of reds that run outwards, blended smoothly." },
  {
    id: "fireball",
    letter: "A",
    name: "Fireball",
    about:
      "Billows of orange and yellow fire that roll outwards. Soot wraps them from the top as they cool, and the ball comes apart into the smoke that the wind then takes."
  },
  {
    id: "smoky",
    letter: "B",
    name: "Black smoke",
    about:
      "Sooty from the start: dark, heavy billows with the fire glowing between them, as oil burns. Less bright than A."
  },
  {
    id: "red",
    letter: "C",
    name: "Red fire",
    about: "The billows of A in the original's reds, from black to red and barely orange: the nearest to the original."
  }
];

/** The looks of the balls of a Funky Bomb, from all of its four hues to nearly none of them. */
const FUNKIES: Look<FunkyId>[] = [
  {
    id: "now",
    letter: "0",
    name: "Now",
    about: "The measured waves of orange, magenta, red and pink, as smooth rings."
  },
  {
    id: "waves",
    letter: "A",
    name: "Four-hue fire",
    about:
      "Each ball is a fire in all four hues, which run outwards through its billows as the original's waves do, each ball from a hue of its own."
  },
  {
    id: "flares",
    letter: "B",
    name: "A hue a bomb",
    about:
      "Each ball burns in one of the four hues, as a coloured flare does, and the bombs take turns: orange, magenta, red, pink."
  },
  {
    id: "smoke",
    letter: "C",
    name: "Coloured smoke",
    about: "An ordinary orange fire whose smoke is dyed in one of the four hues: the colour comes as the fire cools."
  },
  {
    id: "tint",
    letter: "D",
    name: "A hint of colour",
    about: "The least of the hues: the plain Fireball, with only its soot tinted and its light on the field coloured."
  }
];

const NUKES: Look<NukeId>[] = [
  { id: "now", letter: "0", name: "Now", about: "The lit plasma: red and black clouds whose colours run." },
  {
    id: "fire",
    letter: "A",
    name: "Fire",
    about:
      "The billows of the Fireball, finer and slower, for the Baby Nuke, the Nuke and the last ball of a Funky Bomb, with the shock ring and the flash of now. The Plasma Blast stays plasma."
  }
];

const BITS: Look<Bits>[] = [
  { id: "none", letter: "0", name: "None", about: "Nothing flies out of the fire." },
  { id: "embers", letter: "A", name: "Embers", about: "A few short sparks that go out within half a second." },
  { id: "dirt", letter: "B", name: "Dirt and embers", about: "Also small clods of dirt, thrown up and falling back." }
];

const VIEWS = [
  { id: "plain", name: "Plain explosions" },
  { id: "funky", name: "Funky Bomb" },
  { id: "nuke", name: "Nukes" },
  { id: "together", name: "The chosen ones beside now" }
] as const;
type View = (typeof VIEWS)[number]["id"];

const SHOTS = [
  { id: "baby-missile", name: "Baby Missile" },
  { id: "missile", name: "Missile" },
  { id: "mirv", name: "MIRV" },
  { id: "deaths-head", name: "Death's Head" },
  { id: "leap-frog", name: "Leap Frog" },
  { id: "roller", name: "Roller" },
  { id: "funky-bomb", name: "Funky Bomb" },
  { id: "baby-nuke", name: "Baby Nuke" },
  { id: "nuke", name: "Nuke" },
  { id: "chain", name: "Tanks in a chain" }
] as const;
type ShotId = (typeof SHOTS)[number]["id"];

/** The shot that each view starts with. */
const FIRST_SHOT: Record<View, ShotId> = {
  plain: "missile",
  funky: "funky-bomb",
  nuke: "baby-nuke",
  together: "chain"
};

const SCALES: { id: ExplosionScale; name: string }[] = [
  { id: "normal", name: "Normal" },
  { id: "medium", name: "Medium" },
  { id: "large", name: "Large" }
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
  { id: "0.5", name: "½" },
  { id: "0.25", name: "¼" },
  { id: "0.1", name: "⅒" },
  { id: "0", name: "Stopped" }
] as const;
const ZOOMS = [
  { id: "2.6", name: "Close" },
  { id: "1", name: "The whole field" }
] as const;

const NAMES = ["Ann", "Bo", "Cy", "Di", "Ed"];
const PLAYERS: PlayerInfo[] = NAMES.map((name, id) => ({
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
function makeField(seed: number, sky: Sky, scale: ExplosionScale, wind: number): FieldState {
  const widths = Object.fromEntries(PLAYERS.map((player) => [player.id, TANK_WIDTHS[player.tank]]));
  const ids = PLAYERS.map((player) => player.id);
  const scenery = { sky, ground: "earth" as const, seed };
  const field = createField(ids, createRandom(seed), 0, "none", widths, "large", DEFAULT_LAND, scenery);
  return { ...field, scale, wind };
}

type Point = { x: number; y: number };

/** Where a shot comes down unless a point of the field was pressed: on the ground beside the middle tank. */
function usualTarget(field: FieldState): Point {
  const middle = [...field.tanks].sort((a, b) => a.x - b.x)[2];
  const x = Math.round(middle.x + 70);
  return { x, y: groundAt(field.terrain, x, field.height) };
}

/** The projectiles of a shot at a target, from the tank that is the furthest from it, or of four tanks that blow up. */
function shotsOf(field: FieldState, shot: ShotId, target: Point): Shot[] {
  if (shot === "chain") {
    // One after another from the left, in four of the ways of the original
    const ways = ["missile", "funky-bomb", "missile", "baby-nuke"];
    return [...field.tanks]
      .sort((a, b) => a.x - b.x)
      .slice(0, ways.length)
      .map((tank, i) => {
        const kind = DEATH_KINDS.find((each) => each.death === ways[i])!;
        tank.energy = 0;
        return { ...deathShot(tank, tank.id, i + 1, kind), wait: Math.round((0.3 + i * 0.55) * STEPS_PER_SECOND) };
      });
  }
  const shooter = [...field.tanks].sort((a, b) => Math.abs(b.x - target.x) - Math.abs(a.x - target.x))[0];
  const aimed = { ...shooter, angle: shooter.x < target.x ? 60 : 120 };
  const power = ballisticPower(field, aimed, target);
  if (power !== null) return [launch({ ...aimed, power }, 1, shot)];
  // Out of the reach of every tank: it falls on the target
  return [{ id: 1, owner: shooter.id, weapon: shot, x: target.x, y: Math.max(1, target.y - 200), vx: 0, vy: 250 }];
}

/** How long before the first explosion the shot is joined, in steps: its flight up there is the same in every look. */
const LEAD = 33;
/** How long after everything is over the next shot comes with Repeat on, in milliseconds. */
const PAUSE = 2600;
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
  shot: ShotId,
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
    let round = 0;
    const begin = () => {
      // Each time a little beside the last, so that the explosions are not all the same one
      const beside = Math.round(60 * Math.sin(round * 2.4));
      const usual = usualTarget(start);
      const x = Math.min(start.width - 5, Math.max(5, (target ?? usual).x + (target ? 0 : beside)));
      const at = target ?? { x, y: groundAt(start.terrain, x, start.height) };
      round++;
      const fresh = (): Battle => {
        const copy = structuredClone(start);
        return { field: copy, shots: shotsOf(copy, shot, at), nextId: 100, next: clock.current, quiet: null };
      };
      // Played once unseen to know when it first goes off, and joined a moment before that
      const unseen = fresh();
      let steps = 0;
      while (unseen.shots.length > 0 && steps < 3000) {
        const moved = stepShots(unseen.field, unseen.shots, () => unseen.nextId++);
        unseen.shots = moved.shots;
        steps++;
        if (moved.events.some((event) => event.event === "explode")) break;
      }
      battle = fresh();
      for (let step = 0; step < steps - LEAD; step++)
        battle.shots = stepShots(battle.field, battle.shots, () => battle.nextId++).shots;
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
          } else if (event.event !== "burn" && event.event !== "beam") told = true;
        }
      }
      const seen = battle.shots
        .filter((each) => !each.landing && !each.settlement && !each.wait && !each.last)
        .map(({ id, owner, weapon, x, y, part }) => ({ id, owner, weapon, x, y, part }));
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
  }, [start, shot, target, fired, count]);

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
    <div className="blasts__choice" role="group" aria-label={label}>
      <span className="blasts__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === value ? "blasts__button blasts__button--on" : "blasts__button"}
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
const given = <T extends string>(id: T | "now") => (id === "now" ? undefined : id);

/**
 * A trial of photorealistic looks for the explosions of fire and the balls of a Funky Bomb (issue 301), played by the
 * simulation of the game on its own field, beside the look of now. Not linked from anywhere.
 */
export default function BlastPreview() {
  const [view, setView] = useState<View>("plain");
  const [plain, setPlain] = useState<PlainId>("fireball");
  const [funky, setFunky] = useState<FunkyId>("waves");
  const [nuke, setNuke] = useState<NukeId>("now");
  const [bits, setBits] = useState<Bits>("embers");
  const [shot, setShot] = useState<ShotId>("missile");
  const [scale, setScale] = useState<ExplosionScale>("normal");
  const [sky, setSky] = useState<Sky>("plain");
  const [wind, setWind] = useState<(typeof WINDS)[number]["id"]>("40");
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]["id"]>("1");
  const [zoom, setZoom] = useState<(typeof ZOOMS)[number]["id"]>("2.6");
  const [soft, setSoft] = useState(false);
  const [repeat, setRepeat] = useState(true);
  const [full, setFull] = useState(false);
  const [seed, setSeed] = useState(301);
  const [target, setTarget] = useState<Point | null>(null);
  const [fired, setFired] = useState(0);
  const rate = useFrameRate();

  const start = useMemo(() => makeField(seed, sky, scale, Number(wind)), [seed, sky, scale, wind]);

  // The fields that are shown, and how the explosions are drawn on each
  const panes = useMemo(() => {
    const smoke = smokeColor(sky);
    const look = (plain: PlainId, funky: FunkyId, nuke: NukeId, bits: Bits): BlastLook => ({
      plain: given(plain),
      funky: given(funky),
      nuke: given(nuke),
      bits,
      smoke
    });
    if (view === "plain")
      return PLAINS.map(({ id }) => ({
        title: titleOf(PLAINS, id),
        look: look(id, funky, nuke, id === "now" ? "none" : bits)
      }));
    if (view === "funky")
      return FUNKIES.map(({ id }) => ({
        title: titleOf(FUNKIES, id),
        look: look(plain, id, id === "now" ? "now" : nuke, id === "now" ? "none" : bits)
      }));
    if (view === "nuke")
      return NUKES.map(({ id }) => ({ title: titleOf(NUKES, id), look: look(plain, funky, id, bits) }));
    return [
      { title: "0 · Now", look: look("now", "now", "now", "none") },
      {
        title: `Plain ${titleOf(PLAINS, plain)}, Funky ${titleOf(FUNKIES, funky)}, nukes ${titleOf(NUKES, nuke)}`,
        look: look(plain, funky, nuke, bits)
      }
    ];
  }, [view, plain, funky, nuke, bits, sky]);

  // The whole window shows the chosen looks, as a game would
  const chosen = useMemo<BlastLook>(
    () => ({ plain: given(plain), funky: given(funky), nuke: given(nuke), bits, smoke: smokeColor(sky) }),
    [plain, funky, nuke, bits, sky]
  );
  const battle = useBattle(start, shot, Number(speed), repeat, full ? 1 : panes.length, target, fired);
  const clock = () => battle.clock.current;

  // The films of the fires are made while nothing else goes on, before the first explosion needs them
  useEffect(() => {
    const scale = (window.innerWidth * (window.devicePixelRatio || 1)) / start.width;
    const looks = full ? [chosen] : panes.map((pane) => pane.look);
    const stops = looks.map((look) => prepareFilms(look, scale));
    return () => stops.forEach((stop) => stop());
  }, [full, chosen, panes, start.width]);

  const choose = (next: View) => {
    setView(next);
    setShot(FIRST_SHOT[next]);
  };
  const fireAt = (point: Point) => {
    setTarget(point);
    setFired((n) => n + 1);
  };

  // Seen close, the pane shows the part of the field around where the shot comes down
  const near = full ? 1 : Number(zoom);
  const { x, y } = target ?? usualTarget(start);
  const part = (middle: number) => Math.min(1 - 1 / near, Math.max(0, middle - 0.5 / near)) * 100;
  const close = {
    width: `${near * 100}%`,
    transform: `translate(${-part(x / start.width)}%, ${-part((y - 40) / start.height)}%)`
  };
  const about: Look<string>[] | null =
    view === "plain" ? PLAINS : view === "funky" ? FUNKIES : view === "nuke" ? NUKES : null;
  const rates = `${rate.fps} frames a second, longest frame ${rate.worst} ms`;

  const playing = (
    <>
      <Choice
        label="Shot"
        options={SHOTS}
        value={shot}
        onChange={(next) => {
          setShot(next);
          setFired((n) => n + 1);
        }}
      />
      <Choice label="Speed" options={SPEEDS} value={speed} onChange={setSpeed} />
    </>
  );

  return (
    <section className="blasts">
      <h2>Photorealistic explosions</h2>
      <p className="blasts__note">
        Issue 301. Press the field to fire at that place. The shots are played by the game&apos;s own simulation: the
        craters, the damage and how long each explosion takes are the same in every look. Bigger explosions come with
        the Scale, as in the settings of a game.
      </p>
      <div className="blasts__controls">
        <Choice label="Compare" options={VIEWS} value={view} onChange={choose} />
        <Choice label="Plain" options={PLAINS} value={plain} onChange={setPlain} />
        <Choice label="Funky" options={FUNKIES} value={funky} onChange={setFunky} />
        <Choice label="Nukes" options={NUKES} value={nuke} onChange={setNuke} />
        <Choice label="Bits" options={BITS} value={bits} onChange={setBits} />
        {playing}
        <Choice label="Scale" options={SCALES} value={scale} onChange={setScale} />
        <Choice label="Sky" options={SKIES} value={sky} onChange={setSky} />
        <Choice label="Wind" options={WINDS} value={wind} onChange={setWind} />
        <Choice label="Seen" options={ZOOMS} value={zoom} onChange={setZoom} />
        <div className="blasts__choice">
          <button type="button" className="blasts__button" onClick={() => setFired((n) => n + 1)}>
            Fire again
          </button>
          <button type="button" className="blasts__button" onClick={() => setFull(true)}>
            The chosen ones, whole window
          </button>
          <button
            type="button"
            className="blasts__button"
            onClick={() => {
              setTarget(null);
              setSeed((n) => n + 1);
            }}
          >
            Another land
          </button>
          <label className="blasts__check">
            <input type="checkbox" checked={repeat} onChange={(event) => setRepeat(event.target.checked)} /> Repeat
          </label>
          <label className="blasts__check">
            <input type="checkbox" checked={soft} onChange={(event) => setSoft(event.target.checked)} /> Reduced motion
          </label>
          <span className="blasts__rate" role="status">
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
            wind={start.wind}
            onPoint={fireAt}
            trial={{ blasts: chosen, clock, soft }}
          />
          <div className="blasts__over">
            <button type="button" className="blasts__button" onClick={() => setFull(false)}>
              Back
            </button>
            {playing}
            <span className="blasts__rate">{rates}</span>
          </div>
        </>
      )}
      {/* Not drawn behind the whole window, so that its frame rate is its own */}
      {!full && (
        <div className="blasts__panes">
          {panes.map((pane, i) => (
            <figure key={pane.title} className="blasts__pane">
              <figcaption>{pane.title}</figcaption>
              <div className="blasts__window" style={{ aspectRatio: `${start.width} / ${start.height}` }}>
                <div
                  className="blasts__field"
                  style={{ ...close, "--shape": `${start.width} / ${start.height}` } as React.CSSProperties}
                >
                  <Field
                    field={battle.field}
                    players={PLAYERS}
                    action={battle.actions[i]}
                    wind={start.wind}
                    boxed
                    onPoint={fireAt}
                    trial={{ blasts: pane.look, clock, soft }}
                  />
                </div>
              </div>
            </figure>
          ))}
        </div>
      )}
      <ul className="blasts__about">
        {about?.map((each) => (
          <li key={each.id}>
            <strong>{`${each.letter} · ${each.name}:`}</strong> {each.about}
          </li>
        ))}
        {BITS.map((each) => (
          <li key={each.id}>
            <strong>{`Bits ${each.letter} · ${each.name}:`}</strong> {each.about}
          </li>
        ))}
      </ul>
    </section>
  );
}
