import React, { useEffect, useMemo, useState } from "react";

import { FieldState, PlayerInfo, Sky, TANK_TYPES, TankType } from "../../shared/protocol";
import { createField, TANK_WIDTHS } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import { DentLook, SmokeLook } from "../components/damage";
import Field, { noAction } from "../components/Field";
import "./damagePreview.css";

type DentChoice = { id: DentLook | "none"; letter: string; name: string; about: string };
type SmokeChoice = { id: SmokeLook | "none"; letter: string; name: string; about: string };

/** The looks of the dents to choose from (issue 289). */
const DENTS: DentChoice[] = [
  { id: "none", letter: "0", name: "Now", about: "No dents: the tank looks whole until it is destroyed." },
  {
    id: "dents",
    letter: "A",
    name: "Dents",
    about:
      "Small dark hollows with a light lower edge, as the light from above falls into them. One more for each eighth of the energy lost, up to seven."
  },
  {
    id: "scuffs",
    letter: "B",
    name: "Dents and scuffs",
    about: "Every other mark is a scratch through the paint instead of a dent: a rougher, more worn look."
  },
  {
    id: "scorched",
    letter: "C",
    name: "Scorched",
    about: "Dents that are nearly black, each in a faint patch of soot: the tank looks burnt where it was hit."
  }
];

/** The looks of the smoke to choose from (issue 289). */
const SMOKES: SmokeChoice[] = [
  { id: "none", letter: "0", name: "Now", about: "No smoke." },
  {
    id: "wisp",
    letter: "A",
    name: "Wisp",
    about: "A few faint puffs that rise straight up from the back of the tank and fade; a few more under a quarter."
  },
  {
    id: "drift",
    letter: "B",
    name: "Wisp in the wind",
    about: "The same wisp, bent over by the wind: the stronger the wind, the more it leans."
  },
  {
    id: "puffs",
    letter: "C",
    name: "Puffs",
    about: "Rounder puffs that grow larger as they rise and lean with the wind: a little more body, still faint."
  },
  {
    id: "thread",
    letter: "D",
    name: "Thread",
    about: "A thin curling line of smoke that leans with the wind; two of them under a quarter."
  }
];

const SKIES: { id: Sky; name: string }[] = [
  { id: "plain", name: "Plain" },
  { id: "shaded", name: "Shaded" },
  { id: "sunset", name: "Sunset" },
  { id: "stars", name: "Night" }
];

const WINDS = [
  { wind: 0, name: "Calm" },
  { wind: 30, name: "Breeze →" },
  { wind: 100, name: "Strong →" },
  { wind: -100, name: "← Strong" }
];

/** The tanks of a strip: their types and energies, from the left. */
type Row = { type: TankType; energy: number }[];

const players = (row: Row): PlayerInfo[] =>
  row.map((tank, id) => ({
    id,
    name: String(tank.energy),
    connected: true,
    wins: 0,
    money: 0,
    score: 0,
    interest: 0,
    tank: tank.type,
    team: id
  }));

/** How much room each tank of a strip has, in pixels of the field: it is narrow, so the tanks are seen large. */
const SLOT = 70;
const STRIP_HEIGHT = 120;

/**
 * A narrow field of a row of tanks on gently rolling ground, seen close: each tank on a level spot, the
 * barrels turned this way and that, so both sides of each are seen.
 */
function strip(row: Row, sky: Sky, seed: number): FieldState {
  const width = SLOT * row.length + 40;
  const ground = (x: number) => Math.round(STRIP_HEIGHT - 32 + 5 * Math.sin(x / 37 + seed) + 3 * Math.sin(x / 13));
  const tops = Array.from({ length: width }, (_, x) => ground(x));
  const tanks = row.map((tank, id) => {
    const x = 20 + SLOT * (id + 0.5);
    const half = TANK_WIDTHS[tank.type] / 2 + 2;
    const level = ground(x);
    for (let at = Math.floor(x - half); at <= Math.ceil(x + half); at++) tops[at] = level;
    return {
      id,
      x,
      y: level,
      angle: id % 2 === 0 ? 55 : 125,
      power: 500,
      energy: tank.energy,
      shield: 0,
      shieldMax: 0,
      width: TANK_WIDTHS[tank.type]
    };
  });
  return {
    width,
    height: STRIP_HEIGHT,
    terrain: tops.map((top) => [top, STRIP_HEIGHT]),
    tanks,
    wind: 0,
    walls: "none",
    scenery: { sky, ground: "earth", seed }
  };
}

const everyType = (energy: number): Row => TANK_TYPES.map((type) => ({ type, energy }));

/** The strips, from whole to nearly destroyed, and one that goes down step by step. */
const STRIPS: { name: string; row: Row }[] = [
  { name: "Full energy (100): green bar, as now", row: everyType(100) },
  { name: "Yellow (40, under a half): a wisp of smoke", row: everyType(40) },
  { name: "Red (15, under a quarter): a little more smoke", row: everyType(15) },
  {
    name: "Step by step: 90, 75, 60, 51, 49, 35, 26, 24, 10",
    row: [90, 75, 60, 51, 49, 35, 26, 24, 10].map((energy, i) => ({ type: TANK_TYPES[i % TANK_TYPES.length], energy }))
  }
];

/** Ten tanks on the game's own large field, most of them hurt, to measure the frame rate of the worst case. */
const TEN_ENERGIES = [100, 80, 60, 45, 40, 30, 22, 15, 10, 5];
const TEN: Row = TEN_ENERGIES.map((energy, i) => ({ type: TANK_TYPES[i % TANK_TYPES.length], energy }));

function tenField(sky: Sky, seed: number): FieldState {
  const ids = TEN.map((_, id) => id);
  const widths = Object.fromEntries(TEN.map((tank, id) => [id, TANK_WIDTHS[tank.type]]));
  const field = createField(ids, createRandom(seed), 0, "none", widths, "large", DEFAULT_LAND, {
    sky,
    ground: "earth",
    seed
  });
  return { ...field, tanks: field.tanks.map((tank) => ({ ...tank, energy: TEN[tank.id].energy })) };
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

function Choice<T extends string | number>({
  label,
  options,
  chosen,
  onChoose
}: {
  label: string;
  options: { id: T; text: string }[];
  chosen: T;
  onChoose: (id: T) => void;
}) {
  return (
    <div className="damage__choice" role="group" aria-label={label}>
      <span className="damage__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === chosen ? "damage__button damage__button--on" : "damage__button"}
          aria-pressed={option.id === chosen}
          onClick={() => onChoose(option.id)}
        >
          {option.text}
        </button>
      ))}
    </div>
  );
}

const lookOf = <T extends string>(id: T | "none") => (id === "none" ? undefined : id);

/**
 * A trial of how a hurt tank looks (issue 289): dents on its body, and a little smoke when its energy bar turns
 * yellow and red. Every type at full, yellow and red energy, seen close, under a day, sunset or night sky, in calm or
 * wind; and ten tanks on the game's own field over the whole window, to measure the frame rate. Not linked from
 * anywhere.
 */
export default function DamagePreview() {
  const [dents, setDents] = useState<DentChoice["id"]>("dents");
  const [smoke, setSmoke] = useState<SmokeChoice["id"]>("drift");
  const [sky, setSky] = useState<Sky>("plain");
  const [wind, setWind] = useState(30);
  const [seed, setSeed] = useState(289);
  const [full, setFull] = useState(false);
  const rate = useFrameRate();
  const strips = useMemo(() => STRIPS.map((one) => strip(one.row, sky, seed)), [sky, seed]);
  const ten = useMemo(() => tenField(sky, seed), [sky, seed]);
  const actions = useMemo(() => STRIPS.map(() => noAction()), [sky, seed]);
  const damage = { dents: lookOf(dents), smoke: lookOf(smoke) };

  return (
    <section className="damage">
      <h2>Hurt tanks</h2>
      <p className="damage__note">
        Issue 289, our own: a tank that has taken damage gets dents, placed from the id of its player and the seed of
        the round so that every screen shows the same, and more of them as it loses energy. When its energy bar turns
        yellow, a thin wisp of smoke rises from its back, and a little more when it turns red. The smoke is under the
        tanks, so their barrels and names stay over it. With less motion asked for, it moves four times slower.
      </p>
      <div className="damage__controls">
        <Choice
          label="Dents"
          options={DENTS.map((look) => ({ id: look.id, text: `${look.letter} · ${look.name}` }))}
          chosen={dents}
          onChoose={setDents}
        />
        <Choice
          label="Smoke"
          options={SMOKES.map((look) => ({ id: look.id, text: `${look.letter} · ${look.name}` }))}
          chosen={smoke}
          onChoose={setSmoke}
        />
        <Choice
          label="Sky"
          options={SKIES.map((one) => ({ id: one.id, text: one.name }))}
          chosen={sky}
          onChoose={setSky}
        />
        <Choice
          label="Wind"
          options={WINDS.map((one) => ({ id: one.wind, text: one.name }))}
          chosen={wind}
          onChoose={setWind}
        />
        <div className="damage__choice">
          <button type="button" className="damage__button" onClick={() => setSeed((n) => n + 1)}>
            Another round
          </button>
          <button type="button" className="damage__button" onClick={() => setFull(true)}>
            Ten tanks, whole window
          </button>
          <span className="damage__rate" role="status">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
        </div>
      </div>
      <ul className="damage__about">
        {DENTS.filter((look) => look.id !== "none").map((look) => (
          <li key={look.id}>
            <strong>{`Dents ${look.letter} · ${look.name}:`}</strong> {look.about}
          </li>
        ))}
        {SMOKES.filter((look) => look.id !== "none").map((look) => (
          <li key={look.id}>
            <strong>{`Smoke ${look.letter} · ${look.name}:`}</strong> {look.about}
          </li>
        ))}
      </ul>
      {full && (
        <>
          {/* Ten tanks over the whole window, as a game draws them, to see them at their size and measure the frame rate */}
          <Field field={ten} players={players(TEN)} action={actions[0]} wind={wind} damage={damage} />
          <button type="button" className="damage__button damage__back" onClick={() => setFull(false)}>
            Back
          </button>
          <span className="damage__rate damage__rate--full">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
        </>
      )}
      {/* Only the whole window draws while it is shown, so that its frame rate is its own */}
      <div className="damage__panes" hidden={full}>
        {!full &&
          STRIPS.map((one, i) => (
            <figure
              key={one.name}
              className="damage__pane"
              style={{ "--shape": `${strips[i].width} / ${strips[i].height}` } as React.CSSProperties}
            >
              <figcaption>{one.name}</figcaption>
              <Field
                field={strips[i]}
                players={players(one.row)}
                action={actions[i]}
                wind={wind}
                boxed
                damage={damage}
              />
            </figure>
          ))}
      </div>
    </section>
  );
}
