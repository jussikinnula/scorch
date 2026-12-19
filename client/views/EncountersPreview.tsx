import React, { useCallback, useEffect, useMemo, useState } from "react";

import { FieldState, PlayerInfo, RANDOM_SKIES, Sky, TANK_TYPES } from "../../shared/protocol";
import { createField, TANK_WIDTHS } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import {
  CyclistSize,
  ENCOUNTER_CHANCES,
  EncounterKind,
  EncounterTrial,
  hasFullMoon,
  JET_SKIES,
  JetLook
} from "../components/encounters";
import Field from "../components/Field";
import { MOON_CHANCE, MOON_FULL_CHANCE } from "../components/skyBodies";
import "./encountersPreview.css";

type Option<T extends string> = { id: T; name: string };

const JET_LOOKS: Option<JetLook>[] = [
  { id: "one", name: "A · One trail" },
  { id: "two", name: "B · Two trails that become one" },
  { id: "none", name: "C · No trail" }
];
const CYCLIST_SIZES: Option<CyclistSize>[] = [
  { id: "film", name: "A · As in the film" },
  { id: "large", name: "B · Larger" }
];
const DAY_SKIES: Option<Sky>[] = [
  { id: "plain", name: "Plain" },
  { id: "shaded", name: "Shaded" },
  { id: "sunset", name: "Sunset" }
];
const WINDS = [
  { id: "4", name: "Calm (4)" },
  { id: "25", name: "Usual (25)" },
  { id: "-90", name: "Strong (90, to the left)" }
] as const;
type Wind = (typeof WINDS)[number]["id"];
const SIZES = [
  { id: "wide", name: "Wide" },
  { id: "phone", name: "Phone, 390 px" }
] as const;
type Size = (typeof SIZES)[number]["id"];

const CYCLIST_SHARES = [
  { id: "0.33", name: "One full moon in three" },
  { id: "0.5", name: "Half of the full moons" },
  { id: "1", name: "Every full moon" }
] as const;
const JET_SHARES = [
  { id: "0.1", name: "One day round in ten" },
  { id: "0.15", name: "About one in seven" },
  { id: "0.25", name: "One in four" }
] as const;
const PERIODS = [
  { id: "120", name: "Every 2 minutes" },
  { id: "180", name: "Every 3 minutes" },
  { id: "300", name: "Every 5 minutes" }
] as const;

const PLAYERS: PlayerInfo[] = ["Ann", "Bo", "Cy", "Di"].map((name, id) => ({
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

/** The first seed from 389 on whose Stars sky has a full moon, for the cyclist. */
function fullMoonSeed() {
  let seed = 389;
  while (!hasFullMoon(seed)) seed++;
  return seed;
}

function makeField(sky: Sky, seed: number): FieldState {
  const widths = Object.fromEntries(PLAYERS.map(({ id, tank }) => [id, TANK_WIDTHS[tank]]));
  const scenery = { sky, ground: "earth" as const, seed };
  const ids = PLAYERS.map(({ id }) => id);
  return createField(ids, createRandom(seed), 0, "none", widths, "large", DEFAULT_LAND, scenery);
}

function Choice<T extends string>({
  label,
  options,
  value,
  onChange
}: {
  label: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="encounters__choice" role="group" aria-label={label}>
      <span className="encounters__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === value ? "encounters__button encounters__button--on" : "encounters__button"}
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.name}
        </button>
      ))}
    </div>
  );
}

/** How many of the rounds of a random sky have an encounter, with the chances chosen. */
export function encounterShare(cyclist: number, jet: number) {
  const skies = RANDOM_SKIES.length;
  const moon = (1 / skies) * MOON_CHANCE * MOON_FULL_CHANCE * cyclist;
  const day = (JET_SKIES.length / skies) * jet;
  return { cyclist: moon, jet: day };
}

/**
 * A trial of the random encounters of the sky (issue 389): each can be started at once with a key, in each of its
 * looks, and how often they come is chosen apart. Not linked from anywhere.
 */
export default function EncountersPreview() {
  const [jet, setJet] = useState<JetLook>("one");
  const [cyclist, setCyclist] = useState<CyclistSize>("film");
  const [daySky, setDaySky] = useState<Sky>("plain");
  const [kind, setKind] = useState<EncounterKind>("cyclist");
  const [wind, setWind] = useState<Wind>("25");
  const [size, setSize] = useState<Size>("wide");
  const [started, setStarted] = useState<EncounterTrial["started"]>();
  const [cyclistShare, setCyclistShare] = useState<(typeof CYCLIST_SHARES)[number]["id"]>("0.5");
  const [jetShare, setJetShare] = useState<(typeof JET_SHARES)[number]["id"]>("0.15");
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["id"]>("180");

  const sky = kind === "cyclist" ? "stars" : daySky;
  const seed = useMemo(() => (kind === "cyclist" ? fullMoonSeed() : 389), [kind]);
  const field = useMemo(() => makeField(sky, seed), [sky, seed]);

  const start = useCallback((which: EncounterKind) => {
    setKind(which);
    setStarted((before) => ({ kind: which, at: Date.now(), leftward: before ? !before.leftward : false }));
  }, []);
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "c" || event.key === "C") start("cyclist");
      if (event.key === "j" || event.key === "J") start("jet");
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [start]);

  const trial = useMemo<EncounterTrial>(() => ({ jet, cyclist, started }), [jet, cyclist, started]);
  const share = encounterShare(Number(cyclistShare), Number(jetShare));
  const once = (part: number) => `about one round in ${Math.round(1 / part)}`;
  const game = 1 - (1 - share.cyclist - share.jet) ** 10;

  return (
    <section className="encounters">
      <h2>Encounters</h2>
      <p className="encounters__note">
        Issue 389. A trial page: on this preview the game already has them with the looks A and the values marked
        &quot;now&quot; below, and nothing is final until chosen. Start an encounter with its button or its key (C for
        the cyclist, J for the jet); each start goes the other way. They are only drawn, behind the land, the tanks and
        the shots, and change nothing in the game.
      </p>
      <div className="encounters__controls">
        <div className="encounters__choice">
          <span className="encounters__label">Start</span>
          <button type="button" className="encounters__button" onClick={() => start("cyclist")}>
            Cyclist across the full moon (C)
          </button>
          <button type="button" className="encounters__button" onClick={() => start("jet")}>
            Jet plane (J)
          </button>
        </div>
        <Choice label="Cyclist" options={CYCLIST_SIZES} value={cyclist} onChange={setCyclist} />
        <Choice label="Jet" options={JET_LOOKS} value={jet} onChange={setJet} />
        <Choice
          label="Jet's sky"
          options={DAY_SKIES}
          value={daySky}
          onChange={(chosen) => {
            setDaySky(chosen);
            setKind("jet");
          }}
        />
        <Choice label="Wind" options={WINDS} value={wind} onChange={setWind} />
        <Choice label="Size" options={SIZES} value={size} onChange={setSize} />
      </div>
      <figure
        className={size === "phone" ? "encounters__pane encounters__pane--phone" : "encounters__pane"}
        style={{ "--shape": `${field.width} / ${field.height}` } as React.CSSProperties}
      >
        <Field field={field} players={PLAYERS} wind={Number(wind)} boxed encounters={trial} />
      </figure>
      <ul className="encounters__about">
        <li>
          <strong>Cyclist:</strong> a black silhouette of our own, a rider in a hood with a basket on the handlebars,
          who pedals slowly across a full moon, a little rising, in 9 seconds. Only on the Stars sky with a full moon.
          A, about as large to the moon as in the film; B, larger, easier to tell on a phone.
        </li>
        <li>
          <strong>Jet:</strong> a small airliner from the side, high in a day sky or a sunset, across the field in 16
          seconds, with a light that blinks. Its trail is white (warm at sunset), widens and fades in 12 seconds and is
          blown along by the wind. A, one trail; B, two from the engines that soon become one; C, none.
        </li>
        <li>
          <strong>Sound:</strong> none yet. A faint hum of the jet can follow if it is wanted.
        </li>
        <li>
          <strong>Reduced motion:</strong> none of them is drawn, as the shooting stars are not.
        </li>
      </ul>
      <h3>How often</h3>
      <p className="encounters__note">
        Which round has one, and which, comes from its seed, so a round never has two. A round that has one sees it at a
        time of its own, again after each period, the same on every screen. Now: the cyclist in{" "}
        {ENCOUNTER_CHANCES.cyclist * 100} % of the full moons, the jet in {ENCOUNTER_CHANCES.jet * 100} % of the day
        rounds, every {ENCOUNTER_CHANCES.period / 60000} minutes.
      </p>
      <div className="encounters__controls">
        <Choice label="Cyclist" options={CYCLIST_SHARES} value={cyclistShare} onChange={setCyclistShare} />
        <Choice label="Jet" options={JET_SHARES} value={jetShare} onChange={setJetShare} />
        <Choice label="Seen" options={PERIODS} value={period} onChange={setPeriod} />
      </div>
      <p className="encounters__note" aria-label="How often with these choices">
        With a random sky: the cyclist in {once(share.cyclist)}, the jet in {once(share.jet)}. A game of ten rounds has
        one or more in {Math.round(game * 100)} % of games. A round of {Number(period) / 60} minutes or longer sees its
        encounter for sure; a shorter one by chance, and a longer one may see it again.
      </p>
    </section>
  );
}
