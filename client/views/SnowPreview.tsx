import React, { useEffect, useMemo, useRef, useState } from "react";

import { FieldState, PlayerInfo, SHOTS_INTERVAL, Sky, TANK_TYPES } from "../../shared/protocol";
import { ballisticPower } from "../../shared/sim/ballistic";
import { createField, TANK_WIDTHS } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { deathShot, isFunkyLast, launch, Shot, stepShots, STEPS_PER_SECOND } from "../../shared/sim/shots";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import Field, { Action, dropPartTraces, extendPartTrace, noAction } from "../components/Field";
import {
  FlakeLook,
  NewSnowLook,
  showerAt,
  showerOf,
  SHOWER_SLOT,
  SnowCloudLook,
  SnowTrial,
  WeatherAgo
} from "../components/snowfall";
import { hash } from "../components/stormCloud";
import "./snowPreview.css";

type Look<T extends string> = { id: T; letter: string; name: string; about: string };

/** The looks to choose from (issue 387), each part of the snow apart. */
const FLAKES: Look<FlakeLook>[] = [
  { id: "fine", letter: "A", name: "Fine", about: "Small soft points, as fine dry snow in the cold." },
  {
    id: "flakes",
    letter: "B",
    name: "Flakes",
    about: "Larger uneven flakes that tumble as they sink, as in mild weather."
  },
  {
    id: "blown",
    letter: "C",
    name: "Blown",
    about: "Drawn out along the way they move, as the eye sees them: nearly round in a calm, long in a strong wind."
  }
];
const CLOUDS: Look<SnowCloudLook>[] = [
  { id: "even", letter: "A", name: "Even grey", about: "One soft grey lid with an uneven lower edge." },
  { id: "heaped", letter: "B", name: "Heaped", about: "The billows of the storm cloud, in paler light." },
  { id: "torn", letter: "C", name: "Torn", about: "Banks with the grey sky between them, and rags under them." }
];
const STRENGTHS = [
  { id: "0", letter: "A", name: "Light", about: "A few flakes." },
  { id: "1", letter: "B", name: "Medium", about: "Ordinary snowfall." },
  { id: "2", letter: "C", name: "Heavy", about: "Thick snow." },
  { id: "3", letter: "D", name: "Snowstorm", about: "The heaviest, in gusts. In the game only in a hard wind." }
] as const satisfies Look<string>[];
type Strength = (typeof STRENGTHS)[number]["id"];
const GROUNDS: Look<NewSnowLook>[] = [
  { id: "none", letter: "A", name: "As it is", about: "Craters and wrecks stay bare." },
  { id: "craters", letter: "B", name: "Craters", about: "The edge of a crater slowly turns white while it snows." },
  {
    id: "wrecks",
    letter: "C",
    name: "Craters and wrecks",
    about: "Snow also comes to lie on a wreck that has burnt out."
  },
  { id: "all", letter: "D", name: "All the ground", about: "New snow on the whole land, the craters and the wrecks." }
];

const COMPARE = [
  { id: "all", name: "The chosen ones beside now" },
  { id: "flakes", name: "Flakes" },
  { id: "clouds", name: "Clouds" },
  { id: "strength", name: "How heavily" },
  { id: "ground", name: "New snow" }
] as const;
type Compare = (typeof COMPARE)[number]["id"];

const SKIES: { id: Sky; name: string }[] = [
  { id: "plain", name: "Plain (day)" },
  { id: "shaded", name: "Shaded (day)" },
  { id: "stars", name: "Stars (night)" },
  { id: "storm", name: "Stormy" },
  { id: "sunset", name: "Sunset" },
  { id: "black", name: "Black" }
];
const MOUNTAINS = [
  { id: "snow", name: "Snow mountain" },
  { id: "ice", name: "Ice mountain" }
] as const;
type Mountain = (typeof MOUNTAINS)[number]["id"];
const WINDS = [
  { id: "4", name: "Calm (4)" },
  { id: "25", name: "Usual (25)" },
  { id: "-80", name: "Strong (80)" },
  { id: "200", name: "Very strong (200)" },
  { id: "turns", name: "Turns every 8 s" }
] as const;
type Wind = (typeof WINDS)[number]["id"];
const SHOWN = [
  { id: "whole", name: "A whole shower in 30 s" },
  { id: "game", name: "At the pace of the game" },
  { id: "on", name: "Snows all the time" }
] as const;
type Shown = (typeof SHOWN)[number]["id"];
const SHOTS = [
  { id: "round", name: "A round" },
  { id: "large", name: "Large explosions" },
  { id: "none", name: "No shots" }
] as const;
type Shots = (typeof SHOTS)[number]["id"];
const SIZES = [
  { id: "wide", name: "Wide" },
  { id: "phone", name: "Phone, 390 px" }
] as const;
type Size = (typeof SIZES)[number]["id"];
const SHARES = [
  { id: "0.33", name: "One round in three" },
  { id: "0.5", name: "Half of the rounds" },
  { id: "0.75", name: "Three in four" },
  { id: "1", name: "Every round" }
] as const;
type Share = (typeof SHARES)[number]["id"];

const PLAYERS: PlayerInfo[] = ["Ann", "Bo", "Cy", "Di", "Ed", "Flo", "Gus"].map((name, id) => ({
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

/** The game's own large field, its land a mountain, with seven tanks on it. */
function makeField(sky: Sky, mountain: Mountain, seed: number): FieldState {
  const widths = Object.fromEntries(PLAYERS.map(({ id, tank }) => [id, TANK_WIDTHS[tank]]));
  const scenery = { sky, ground: "snow" as const, seed, mountain };
  const ids = PLAYERS.map(({ id }) => id);
  return createField(ids, createRandom(seed), 0, "none", widths, "large", DEFAULT_LAND, scenery);
}

const STEPS = Math.round((STEPS_PER_SECOND * SHOTS_INTERVAL) / 1000);
const WEAPONS: Record<Shots, string[]> = {
  round: ["missile", "baby-missile", "baby-nuke", "missile", "mirv", "funky-bomb", "napalm"],
  large: ["nuke", "funky-bomb", "deaths-head", "baby-nuke"],
  none: []
};
/** How long after the last shot is over the next one comes, and how long the last tanks are seen, in milliseconds. */
const NEXT_SHOT = 1300;
const AFTER_ROUND = 30000;

/**
 * A round that plays itself with the simulation of the game: the tanks fire at each other in turn, with a wind that the
 * shots feel, and every field that is shown is told the same.
 */
function useRound(start: FieldState, shots: Shots, wind: number, count: number, again: number) {
  const actions = useMemo<Action[]>(() => Array.from({ length: count }, noAction), [count, start, shots, again]);
  const [field, setField] = useState(start);
  // Each round is drawn on fields of its own, as nothing of the one before is left in it
  const [round, setRound] = useState(0);
  const blowing = useRef(wind);
  blowing.current = wind;
  useEffect(() => {
    let battle: FieldState;
    let flying: Shot[];
    let [nextId, turn, quiet, next] = [1, 0, performance.now(), performance.now()];
    const random = createRandom(387);
    const begin = (now: number) => {
      battle = structuredClone(start);
      flying = [];
      [turn, quiet] = [0, now];
      for (const action of actions) Object.assign(action, noAction());
      setField(structuredClone(battle));
      setRound((before) => before + 1);
    };
    const fire = () => {
      const alive = battle.tanks.filter((tank) => tank.energy > 0);
      if (alive.length < 2) return;
      const shooter = alive[turn % alive.length];
      const others = alive.filter((tank) => tank !== shooter);
      const target = others[Math.floor(random() * others.length)];
      shooter.angle = (shooter.x < target.x ? 62 : 118) + Math.round(6 * random() - 3);
      battle.wind = blowing.current;
      const beside = { x: target.x + Math.round(50 * (random() - 0.5)), y: target.y - 4 };
      const power = ballisticPower(battle, shooter, beside);
      const weapon = WEAPONS[shots][turn % WEAPONS[shots].length];
      flying.push(launch({ ...shooter, power: power ?? 700 }, nextId++, weapon));
      turn++;
    };
    const advance = (now: number) => {
      let told = false;
      if (flying.length === 0 && shots !== "none") {
        const over = battle.tanks.filter((tank) => tank.energy > 0).length < 2;
        if (over && now - quiet > AFTER_ROUND) begin(now);
        else if (!over && now - quiet > NEXT_SHOT) {
          fire();
          told = true;
        }
      }
      if (flying.length > 0) quiet = now;
      for (let step = 0; step < STEPS; step++) {
        const before = new Set(battle.tanks.filter((tank) => tank.energy > 0).map(({ id }) => id));
        const moved = stepShots(battle, flying, () => nextId++);
        flying = moved.shots;
        for (const tank of battle.tanks)
          if (before.has(tank.id) && tank.energy <= 0 && !flying.some((shot) => shot.death && shot.owner === tank.id))
            flying.push(deathShot(tank, tank.id, nextId++));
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
      const seen = flying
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
    begin(next);
    let frame = 0;
    const tick = () => {
      const now = performance.now();
      // A tab that was hidden goes on from now
      if (now - next > 1000) next = now;
      while (now >= next) {
        advance(next);
        next += SHOTS_INTERVAL;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [start, shots, actions]);
  return { field, actions, round };
}

/** A shower of the page: how long it is in the game, and how many seconds pass between it and the next. */
const LONG = 95;
const BETWEEN = 12;
const PACES: Record<Shown, number> = { whole: LONG / 30, game: 1, on: 1 };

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
    <span className="snow__rate">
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
    <div className="snow__choice" role="group" aria-label={label}>
      <span className="snow__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === value ? "snow__button snow__button--on" : "snow__button"}
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.letter ? `${option.letter} · ${option.name}` : option.name}
        </button>
      ))}
    </div>
  );
}

/** How often it would snow: ten rounds of five minutes on a snow mountain, each from a seed of its own, as the game would draw them. */
function Rounds({ share }: { share: Share }) {
  const minutes = 5;
  const rounds = Array.from({ length: 10 }, (_, round) => {
    const seed = Math.floor(hash(round, 387) * 2 ** 32);
    if (hash(seed, 0, 3869) >= Number(share)) return [];
    const from = Math.floor(hash(seed, 1, 3869) * 1000) * 60;
    const first = Math.floor(from / SHOWER_SLOT) - 1;
    return Array.from({ length: Math.ceil((minutes * 60) / SHOWER_SLOT) + 2 }, (_, n) => showerOf(seed, first + n))
      .flatMap((shower) => (shower ? [{ ...shower, begins: shower.begins - from }] : []))
      .filter(({ begins, long }) => begins + long > 0 && begins < minutes * 60);
  });
  return (
    <div className="snow__rounds" aria-label="When it snows in ten rounds of five minutes">
      {rounds.map((showers, round) => (
        <React.Fragment key={round}>
          <span>Round {round + 1}</span>
          <div className="snow__round">
            {showers.map(({ begins, long, strength }) => {
              const [from, to] = [Math.max(0, begins), Math.min(minutes * 60, begins + long)];
              return (
                <span
                  key={begins}
                  className={`snow__shower snow__shower--${strength}`}
                  title={STRENGTHS[strength].name}
                  style={{ left: `${from / minutes / 0.6}%`, width: `${(to - from) / minutes / 0.6}%` }}
                />
              );
            })}
          </div>
        </React.Fragment>
      ))}
    </div>
  );
}

const titleOf = (looks: readonly Look<string>[], id: string) => {
  const look = looks.find((each) => each.id === id)!;
  return `${look.letter} · ${look.name}`;
};

interface Chosen {
  flakes: FlakeLook;
  clouds: SnowCloudLook;
  strength: Strength;
  ground: NewSnowLook;
}

/**
 * A trial of snowfall on the snow mountain (issue 387): the flakes, the clouds, how heavily it snows and the new snow on
 * the ground, each chosen apart and beside how it is now. Not linked from anywhere.
 */
export default function SnowPreview() {
  const [compare, setCompare] = useState<Compare>("flakes");
  const [chosen, setChosen] = useState<Chosen>({ flakes: "blown", clouds: "even", strength: "1", ground: "wrecks" });
  const [sky, setSky] = useState<Sky>("shaded");
  const [mountain, setMountain] = useState<Mountain>("snow");
  const [wind, setWind] = useState<Wind>("25");
  const [shown, setShown] = useState<Shown>("whole");
  const [shots, setShots] = useState<Shots>("round");
  const [size, setSize] = useState<Size>("wide");
  const [share, setShare] = useState<Share>("0.5");
  const [soft, setSoft] = useState(false);
  const [full, setFull] = useState(false);
  const [now, setNow] = useState(false);
  const [seed, setSeed] = useState(387);
  const [again, setAgain] = useState(0);
  const choose = (part: Partial<Chosen>) => setChosen((before) => ({ ...before, ...part }));

  // A wind that turns, to see the snow follow it
  const [turned, setTurned] = useState(false);
  useEffect(() => {
    if (wind !== "turns") return;
    const timer = setInterval(() => setTurned((before) => !before), 8000);
    return () => clearInterval(timer);
  }, [wind]);
  const blowing = wind === "turns" ? (turned ? -70 : 70) : Number(wind);

  const began = useRef(performance.now());
  useEffect(() => {
    began.current = performance.now();
  }, [shown, again, seed]);

  const panes = useMemo(() => {
    const trialOf = (of: Chosen): SnowTrial => {
      const pace = PACES[shown];
      const weather: WeatherAgo = (ago) => {
        if (shown === "on") return { cover: 1, fall: 1, strength: Number(of.strength) };
        const into = ((performance.now() - began.current) / 1000) * pace;
        const length = LONG + BETWEEN;
        const at = (into % length) - ago;
        // What fell before the page was opened, or at the end of the shower before this one
        return showerAt(at < 0 && into >= length ? at + length : at, LONG, Number(of.strength));
      };
      return { flakes: of.flakes, clouds: of.clouds, ground: of.ground, weather, pace: shown === "on" ? 2 : pace };
    };
    const before: { title: string; snow?: SnowTrial } = { title: "0 · Now" };
    const each = <K extends keyof Chosen>(part: K, looks: readonly Look<Chosen[K]>[]) => [
      before,
      ...looks.map(({ id }) => ({ title: titleOf(looks, id), snow: trialOf({ ...chosen, [part]: id }) }))
    ];
    if (compare === "flakes") return each("flakes", FLAKES);
    if (compare === "clouds") return each("clouds", CLOUDS);
    if (compare === "strength") return each("strength", STRENGTHS);
    if (compare === "ground") return each("ground", GROUNDS);
    const title = [
      titleOf(FLAKES, chosen.flakes),
      titleOf(CLOUDS, chosen.clouds),
      titleOf(STRENGTHS, chosen.strength),
      titleOf(GROUNDS, chosen.ground)
    ];
    return [before, { title: title.join(", "), snow: trialOf(chosen) }];
  }, [compare, chosen, shown]);
  const alone = useMemo(() => panes.find((pane) => pane.title.startsWith("0")), [panes]);

  const start = useMemo(() => makeField(sky, mountain, seed), [sky, mountain, seed]);
  const { field, actions, round } = useRound(start, shots, blowing, full ? 1 : panes.length, again);
  const ready = field.scenery?.sky === sky && field.scenery.mountain === mountain;

  const looks = (
    <>
      <Choice label="Flakes" options={FLAKES} value={chosen.flakes} onChange={(flakes) => choose({ flakes })} />
      <Choice label="Clouds" options={CLOUDS} value={chosen.clouds} onChange={(clouds) => choose({ clouds })} />
      <Choice
        label="How heavily"
        options={STRENGTHS}
        value={chosen.strength}
        onChange={(strength) => choose({ strength })}
      />
      <Choice label="New snow" options={GROUNDS} value={chosen.ground} onChange={(ground) => choose({ ground })} />
    </>
  );
  const playing = (
    <>
      <Choice label="Sky" options={SKIES} value={sky} onChange={setSky} />
      <Choice label="Land" options={MOUNTAINS} value={mountain} onChange={setMountain} />
      <Choice label="Wind" options={WINDS} value={wind} onChange={setWind} />
      <Choice label="Weather" options={SHOWN} value={shown} onChange={setShown} />
      <Choice label="Shots" options={SHOTS} value={shots} onChange={setShots} />
    </>
  );
  const restart = (
    <>
      <button type="button" className="snow__button" onClick={() => setAgain((n) => n + 1)}>
        Again
      </button>
      <button type="button" className="snow__button" onClick={() => setSeed((n) => n + 1)}>
        Another round
      </button>
    </>
  );
  const calmer = (
    <label className="snow__check">
      <input type="checkbox" checked={soft} onChange={(event) => setSoft(event.target.checked)} /> Reduced motion
    </label>
  );
  // Over the whole window the chosen look is shown, whatever is compared on the page
  const whole = useMemo(() => {
    if (now) return undefined;
    const { flakes, clouds, strength, ground } = chosen;
    const like = panes.find((pane) => pane.snow)!.snow!;
    const weather: WeatherAgo = (ago) => ({ ...like.weather(ago), strength: Number(strength) });
    return { ...like, flakes, clouds, ground, weather };
  }, [now, chosen, panes]);

  return (
    <section className="snow">
      <h2>Snowfall</h2>
      <p className="snow__note">
        Issue 387. A trial page: nothing of this is in the game yet. The tanks play a round by themselves with the
        game&apos;s own simulation, the same in every picture. Each part of the snow is chosen apart.
      </p>
      <div className="snow__controls">
        <Choice label="Compare" options={COMPARE} value={compare} onChange={setCompare} />
        {looks}
        {playing}
        <Choice label="Size" options={SIZES} value={size} onChange={setSize} />
        <div className="snow__choice">
          {restart}
          <button type="button" className="snow__button" onClick={() => setFull(true)}>
            Whole window
          </button>
          {calmer}
          <FrameRate />
        </div>
      </div>
      {full && ready && (
        <>
          <Field
            key={round}
            field={field}
            players={PLAYERS}
            action={actions[0]}
            wind={blowing}
            trial={{ snow: whole, soft }}
          />
          <div className="snow__over">
            <details>
              <summary>Choices</summary>
              {looks}
              {playing}
            </details>
            <div className="snow__choice">
              <button type="button" className="snow__button" onClick={() => setFull(false)}>
                Back
              </button>
              <button type="button" className="snow__button" aria-pressed={now} onClick={() => setNow((is) => !is)}>
                {now ? "Show the snow" : alone!.title}
              </button>
              {restart}
              {calmer}
              <FrameRate />
            </div>
          </div>
        </>
      )}
      {!full && ready && (
        <div className={size === "phone" ? "snow__panes snow__panes--phone" : "snow__panes"}>
          {panes.map((pane, i) => (
            <figure
              key={pane.title}
              className="snow__pane"
              style={{ "--shape": `${start.width} / ${start.height}` } as React.CSSProperties}
            >
              <figcaption>{pane.title}</figcaption>
              <Field
                key={round}
                field={field}
                players={PLAYERS}
                action={actions[i]}
                wind={blowing}
                boxed
                trial={{ snow: pane.snow, soft }}
              />
            </figure>
          ))}
        </div>
      )}
      <ul className="snow__about">
        {[
          { name: "Flakes", looks: FLAKES },
          { name: "Clouds", looks: CLOUDS },
          { name: "How heavily", looks: STRENGTHS },
          { name: "New snow", looks: GROUNDS }
        ].flatMap(({ name, looks }) =>
          (looks as readonly Look<string>[]).map((look) => (
            <li key={name + look.id}>
              <strong>{`${name} ${look.letter} · ${look.name}:`}</strong> {look.about}
            </li>
          ))
        )}
        <li>
          <strong>On which skies, and on ice:</strong> try each with &quot;Sky&quot; and &quot;Land&quot;. Under the
          Stormy sky its own cloud and its lightning stay, and its rain is snow.
        </li>
      </ul>
      <h3>How often</h3>
      <p className="snow__note">
        Ten rounds of five minutes on a snow mountain. Pale blue is a shower, clearer the harder it snows: four in ten
        are light, a third medium and a quarter heavy. A heavy one is a snowstorm when the wind is 60 or more.
      </p>
      <Choice label="It snows in" options={SHARES} value={share} onChange={setShare} />
      <Rounds share={share} />
    </section>
  );
}
