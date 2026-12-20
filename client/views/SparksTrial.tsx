import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { FieldState, PlayerInfo, Sky, SKIES, TANK_TYPES, TankState } from "../../shared/protocol";
import { createField, TANK_WIDTHS } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import {
  DEATH_DELAY,
  DEATH_KINDS,
  deathShot,
  Shot,
  ShotEvent,
  STEPS_PER_SECOND,
  stepShots
} from "../../shared/sim/shots";
import { standBelow, Terrain, TerrainOp } from "../../shared/sim/terrain";
import Field, { Action, noAction } from "../components/Field";
import { raysFrom, SPARK_LOOK, SPARK_LOOKS, SparkLook } from "../components/deathSparks";
import "./sparksTrial.css";

const SKY_NAMES: Record<Sky, string> = {
  plain: "Day",
  storm: "Stormy",
  stars: "Night",
  shaded: "Shaded",
  sunset: "Sunset",
  cavern: "Cavern",
  black: "Black"
};
const NAMES = ["Ann", "Bo", "Cy", "Di", "Ed", "Flo"];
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
const SIZES = [
  { id: "upright", name: "Phone upright" },
  { id: "sideways", name: "Phone sideways" },
  { id: "big", name: "Big screen" }
] as const;
type SizeId = (typeof SIZES)[number]["id"];

/** Where the tanks stand: on flat ground, on slopes, in a valley and on a hilltop, some deep in the dirt of a hill. */
const SPOTS = [150, 330, 520, 735, 930, 1130];

/** Hills with slopes and a valley, the same every time, in pixels of the large field. */
function slopes(width: number, height: number, cavern: boolean): Terrain {
  return Array.from({ length: width }, (_, x) => {
    const hills = 70 * Math.sin(x / 130 + 0.4) + 28 * Math.sin(x / 47 + 1.3);
    const top = Math.round(height * 0.62 + hills);
    return cavern ? [0, Math.round(height * 0.14), top, height] : [top, height];
  });
}

/** The game's own large field with six tanks on it, the same for a sky. */
function makeField(sky: Sky): FieldState {
  const widths = Object.fromEntries(PLAYERS.map((player) => [player.id, TANK_WIDTHS[player.tank]]));
  const scenery = { sky, ground: "earth" as const, seed: 461 };
  const field = createField(
    PLAYERS.map(({ id }) => id),
    createRandom(461),
    0,
    "none",
    widths,
    "large",
    undefined,
    scenery
  );
  field.terrain = slopes(field.width, field.height, sky === "cavern");
  field.tanks = field.tanks
    .sort((a, b) => a.id - b.id)
    .map((tank, i): TankState => {
      const x = SPOTS[i];
      const half = (tank.width ?? 28) / 2;
      return { ...tank, x, y: standBelow(field.terrain, x, half, field.height * 0.2, field.height) };
    });
  return field;
}

const SPARKS = DEATH_KINDS.find(({ death }) => death === "sparks")!;

/**
 * A tank going up in sparks, as the game's own simulation does it: the explosion that is told, the changes of the
 * terrain after it, and the field as it is then.
 */
function blowUp(field: FieldState, tank: TankState, id: number) {
  const after: FieldState = structuredClone(field);
  let shots: Shot[] = [{ ...deathShot(tank, (tank.id + 1) % PLAYERS.length, id, SPARKS), wait: 1 }];
  const events: ShotEvent[] = [];
  for (let step = 0; step < 4 * STEPS_PER_SECOND && shots.length > 0; step++) {
    const next = stepShots(after, shots);
    shots = next.shots;
    events.push(...next.events);
  }
  const explosion = events.find((event) => event.event === "explode") as Extract<ShotEvent, { event: "explode" }>;
  const changes = events.flatMap((event) => (event.event === "terrain" ? event.ops : [])) as TerrainOp[];
  return { explosion, changes, after };
}

/** One look: its own field and what happens on it, blown up when the page says. */
function Pane({
  name,
  look,
  field,
  blows
}: {
  name: string;
  look: SparkLook | null;
  field: FieldState;
  blows: Blow[];
}) {
  const action = useRef<Action>(noAction());
  const [shown, setShown] = useState(field);
  useEffect(() => {
    action.current = noAction();
    setShown(field);
  }, [field]);
  useEffect(() => {
    const blow = blows[blows.length - 1];
    if (!blow) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    // First the tank is destroyed, and its turret spins until it goes up, as in the game
    setShown((now) => ({
      ...now,
      terrain: blow.before.terrain,
      tanks: now.tanks.map((tank) => (tank.id === blow.tank ? { ...tank, energy: 0 } : tank))
    }));
    timers.push(
      setTimeout(
        () => {
          const at = performance.now();
          const explosion = { ...blow.explosion, at, sparks: look !== null };
          action.current.explosions.push(explosion);
          if (look) {
            const rays = raysFrom(explosion, blow.changes);
            action.current.sparks = [...(action.current.sparks ?? []), { x: explosion.x, y: explosion.y, at, rays }];
          }
          setShown((now) => ({ ...now, terrain: blow.after.terrain }));
        },
        (DEATH_DELAY / STEPS_PER_SECOND) * 1000
      )
    );
    return () => timers.forEach(clearTimeout);
  }, [blows, look]);
  return (
    <figure className="sparks__pane">
      <figcaption>
        {name}
        {look === SPARK_LOOK && <span className="sparks__about"> · in the game</span>}
      </figcaption>
      <div className="sparks__window" style={{ aspectRatio: `${field.width} / ${field.height}` }}>
        <Field field={shown} players={PLAYERS} boxed action={action.current} sparkLook={look ?? undefined} />
      </div>
    </figure>
  );
}

interface Blow {
  tank: number;
  before: FieldState;
  explosion: Extract<ShotEvent, { event: "explode" }>;
  changes: TerrainOp[];
  after: FieldState;
}

function Choice<T extends string>({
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
    <div className="sparks__choice" role="group" aria-label={label}>
      <span className="sparks__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className="sparks__button"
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
 * A trial of the sparks of a tank that goes up in them (issue 461): the same tank on the same field with each look,
 * side by side, and a key to blow it up again. Not linked from anywhere.
 */
export default function SparksTrial() {
  const [sky, setSky] = useState<Sky>("plain");
  const [size, setSize] = useState<SizeId>("sideways");
  const field = useMemo(() => makeField(sky), [sky]);
  const [blows, setBlows] = useState<Blow[]>([]);
  const count = useRef(0);
  useEffect(() => setBlows([]), [field]);

  const blow = useCallback(() => {
    // Each time another tank, and another shot, so the rays are others
    const n = count.current++;
    const tank = field.tanks[(n * 5 + 4) % field.tanks.length];
    const { explosion, changes, after } = blowUp(field, tank, 100 + n);
    setBlows((all) => [...all.slice(-4), { tank: tank.id, before: field, explosion, changes, after }]);
  }, [field]);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === " " || event.key.toLowerCase() === "b") {
        event.preventDefault();
        blow();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [blow]);

  return (
    <section className="view sparks">
      <h2>A tank that goes up in sparks</h2>
      <p className="sparks__note">
        A trial page: how should a tank look that goes up in a burst of sparks, which burn rays of holes into the dirt?
        The same tank and the same rays are drawn with each look; &ldquo;0 · Now&rdquo; is the small light blue ball of
        a Riot Blast of before. The rays, how far they reach and the falling dirt are as in the game and do not change;
        the sparks follow the holes the game burns. With less motion asked for, the sparks fly half as fast with no
        tails and no fall, and the pop of light is much softer.
      </p>
      <div className="sparks__controls">
        <Choice label="Sky" options={SKIES.map((id) => ({ id, name: SKY_NAMES[id] }))} value={sky} onChange={setSky} />
        <Choice label="Size" options={SIZES} value={size} onChange={setSize} />
        <div className="sparks__choice">
          <button type="button" className="sparks__button" onClick={blow}>
            Blow up
          </button>
          <span className="sparks__key">or press B or the space bar: another tank each time</span>
        </div>
      </div>
      <div className={`sparks__panes sparks__panes--${size}`}>
        {SPARK_LOOKS.map(({ name, look }) => (
          <Pane key={name} name={name} look={look} field={field} blows={blows} />
        ))}
      </div>
    </section>
  );
}
