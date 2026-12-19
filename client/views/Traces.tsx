import React, { useMemo, useState } from "react";

import { FieldState, GROUND_PALETTES, PlayerInfo, Sky, SKIES, TANK_TYPES } from "../../shared/protocol";
import { ballisticPower } from "../../shared/sim/ballistic";
import { createField, TANK_WIDTHS } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { launch, Shot, stepShots } from "../../shared/sim/shots";
import Field, { Action, noAction, Trace } from "../components/Field";
import { setTraceStyle, TRACE_LEVELS, traceStyle, TraceStyle } from "../components/traceTrial";

const SKY_NAMES: Record<Sky, string> = {
  plain: "Day",
  storm: "Stormy",
  stars: "Night",
  shaded: "Shaded",
  sunset: "Sunset",
  cavern: "Cavern",
  black: "Black"
};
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
const ROUNDS = [
  { id: 1, name: "One shot each" },
  { id: 3, name: "Three each" },
  { id: 6, name: "Six each" }
];
const SIZES = [
  { id: "page", name: "As wide as fits" },
  { id: "phone", name: "Phone" }
] as const;
/** As the server tells where a projectile is: every third step of its flight (docs/ORIGINAL.md, "Traces"). */
const TOLD_EVERY = 3;

type Ground = (typeof GROUND_PALETTES)[number];

const levelName = (alpha: number) => (alpha === 1 ? "Solid, as now" : `${Math.round(alpha * 100)} %`);

/** The game's own large field with five tanks on it, the same land for a seed. */
function makeField(seed: number, sky: Sky, ground: Ground): FieldState {
  const widths = Object.fromEntries(PLAYERS.map((player) => [player.id, TANK_WIDTHS[player.tank]]));
  const scenery = { sky, ground, seed };
  return createField(
    PLAYERS.map(({ id }) => id),
    createRandom(seed),
    0,
    "none",
    widths,
    "large",
    undefined,
    scenery
  );
}

/**
 * The traces of rounds of Tracers, flown by the simulation of the game: each tank fires in turn at another, near it
 * but not on it, and its trace is the places told every third step as in a game. The land stays as it is.
 */
function tracesOf(field: FieldState, rounds: number, seed: number): Map<number, Trace> {
  const random = createRandom(seed + 1);
  const traces = new Map<number, Trace>();
  let id = 0;
  for (let round = 0; round < rounds; round++) {
    for (const shooter of field.tanks) {
      const others = field.tanks.filter((tank) => tank.id !== shooter.id);
      const target = others[Math.floor(random() * others.length)];
      const aside = (random() - 0.5) * 160;
      const point = { x: Math.round(target.x + aside), y: target.y };
      const angle = Math.round((point.x > shooter.x ? 45 : 135) + (random() - 0.5) * 40);
      const aimed = { ...shooter, angle };
      const power = ballisticPower(field, aimed, point) ?? 400;
      let shots: Shot[] = [launch({ ...aimed, power }, ++id, "tracer")];
      const points: Trace["points"] = [{ x: shots[0].x, y: shots[0].y }];
      for (let step = 1; step < 3000 && shots.length > 0; step++) {
        shots = stepShots(field, shots).shots.filter((shot) => shot.id === id);
        if (shots[0] && step % TOLD_EVERY === 0) points.push({ x: shots[0].x, y: shots[0].y });
      }
      traces.set(id, { owner: shooter.id, points });
    }
  }
  return traces;
}

function Choice<T extends string | number>({
  label,
  options,
  value,
  onChange
}: {
  label: string;
  options: readonly { id: T; name: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="traces__choice" role="group" aria-label={label}>
      <span>{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className="traces__button"
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.name}
        </button>
      ))}
    </div>
  );
}

/**
 * A trial of shot paths that the field shows through (issue 438): the same traces at each level, side by side. Not
 * linked from anywhere. A level can be tried in a game on this device too.
 */
export default function Traces() {
  const [sky, setSky] = useState<Sky>("plain");
  const [ground, setGround] = useState<Ground>("earth");
  const [rounds, setRounds] = useState(3);
  const [newest, setNewest] = useState(true);
  const [size, setSize] = useState<(typeof SIZES)[number]["id"]>("page");
  const [seed, setSeed] = useState(438);
  const [inGame, setInGame] = useState<TraceStyle>(traceStyle);

  const field = useMemo(() => makeField(seed, sky, ground), [seed, sky, ground]);
  const actions = useMemo(() => {
    const traces = tracesOf(structuredClone(field), rounds, seed);
    return TRACE_LEVELS.map((): Action => ({ ...noAction(), traces: new Map(traces) }));
  }, [field, rounds, seed]);

  const choose = (style: TraceStyle) => {
    setTraceStyle(style);
    setInGame(style);
  };

  return (
    <section className="view traces">
      <h2>Shot paths the field shows through</h2>
      <p className="traces__note">
        A trial page: how much of the field should show through the paths of shots (Trace Paths, the Tracer and the
        Smoke Tracer)? The same paths are drawn at each level, flown by the game&apos;s own simulation. With
        &ldquo;Newest solid&rdquo; the last shot&apos;s path is solid over the older ones. Switch the theme of the page
        to see them at night, and choose a level for the game on this device to try it in a real round.
      </p>
      <p className="traces__note">
        In a game on this device: <strong>{levelName(inGame.alpha)}</strong>
        {inGame.newest && inGame.alpha < 1 ? ", newest solid" : ""}.{" "}
        {(inGame.alpha < 1 || inGame.newest) && (
          <button type="button" className="traces__button" onClick={() => choose({ alpha: 1, newest: false })}>
            Back to solid
          </button>
        )}
      </p>
      <div className="traces__controls">
        <Choice label="Sky" options={SKIES.map((id) => ({ id, name: SKY_NAMES[id] }))} value={sky} onChange={setSky} />
        <Choice
          label="Ground"
          options={GROUND_PALETTES.map((id) => ({ id, name: id[0].toUpperCase() + id.slice(1) }))}
          value={ground}
          onChange={setGround}
        />
        <Choice label="Shots" options={ROUNDS} value={rounds} onChange={setRounds} />
        <Choice label="Size" options={SIZES} value={size} onChange={setSize} />
        <div className="traces__choice">
          <label>
            <input type="checkbox" checked={newest} onChange={(event) => setNewest(event.target.checked)} /> Newest
            solid
          </label>
          <button type="button" className="traces__button" onClick={() => setSeed((n) => n + 1)}>
            Another land
          </button>
        </div>
      </div>
      <div className={`traces__panes traces__panes--${size}`}>
        {TRACE_LEVELS.map((alpha, i) => (
          <figure key={alpha} className="traces__pane">
            <figcaption>
              {levelName(alpha)}{" "}
              <button
                type="button"
                className="traces__button"
                aria-pressed={inGame.alpha === alpha && inGame.newest === newest}
                onClick={() => choose({ alpha, newest })}
              >
                Use in the game
              </button>
            </figcaption>
            <div className="traces__window" style={{ aspectRatio: `${field.width} / ${field.height}` }}>
              <Field field={field} players={PLAYERS} action={actions[i]} boxed traces={{ alpha, newest }} />
            </div>
          </figure>
        ))}
      </div>
    </section>
  );
}
