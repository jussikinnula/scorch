import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  FieldState,
  LAND_FORMS,
  LandForm,
  Mountain,
  MOUNTAINS,
  PlayerInfo,
  Scenery,
  Sky,
  SKIES,
  TANK_TYPES
} from "../../shared/protocol";
import { createField, TANK_WIDTHS } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { POUR_SPEED } from "../../shared/sim/shots";
import { applyTerrainOp, groundAt, hasCeiling } from "../../shared/sim/terrain";
import { findWeapon } from "../../shared/weapons";
import Field, { Action, noAction } from "../components/Field";
import { MUD_LOOK, MUD_LOOKS } from "../components/mud";
import { dirtColor, FORM_DIRTS } from "../components/Scenery";
import "./mudTrial.css";

const SKY_NAMES: Record<Sky, string> = {
  plain: "Day",
  storm: "Stormy",
  stars: "Night",
  shaded: "Shaded",
  sunset: "Sunset",
  cavern: "Cavern",
  black: "Black"
};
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
const WIDTHS = Object.fromEntries(PLAYERS.map(({ id, tank }) => [id, TANK_WIDTHS[tank]]));
const SIZES = [
  { id: "upright", name: "Phone upright" },
  { id: "sideways", name: "Phone sideways" },
  { id: "big", name: "Big screen" }
] as const;
type SizeId = (typeof SIZES)[number]["id"];
/** A land form of the game, or a scanned mountain. */
type Land = LandForm | Mountain;
const LANDS: { id: Land; name: string }[] = [
  ...LAND_FORMS.map((form) => ({ id: form, name: form[0].toUpperCase() + form.slice(1) })),
  ...MOUNTAINS.map((mountain) => ({ id: mountain, name: `Mountain of ${mountain}` }))
];
const isMountain = (land: Land): land is Mountain => (MOUNTAINS as readonly string[]).includes(land);

/** How much Liquid Dirt pours out, and how much at each step of the trial: as fast as in the game. */
const AMOUNT = findWeapon("liquid-dirt")?.amount ?? 8000;
const STEP_TIME = 1000 / 30;
const STEP = Math.ceil((POUR_SPEED * STEP_TIME) / 1000);
/** How many steps the trial waits before it pours. */
const WAIT = 8;

/** A seed for a land and a dirt: the first from the one given whose dirt is that colour. */
function seedOf(seed: number, form: LandForm, dirt: string) {
  for (let tried = seed; tried < seed + 1000; tried++) if (dirtColor({ seed: tried, form }) === dirt) return tried;
  return seed;
}

/** The field of a land, sky, dirt and seed. */
function makeField(land: Land, sky: Sky, dirt: number, seed: number): FieldState {
  const mountain = isMountain(land);
  const form: LandForm = mountain ? "classic" : land;
  const colours = FORM_DIRTS[form];
  const scenery: Scenery = mountain
    ? { sky, ground: "earth", seed, mountain: land }
    : { sky, ground: "earth", seed: seedOf(seed, form, colours[dirt % colours.length]), form };
  return createField(
    PLAYERS.map(({ id }) => id),
    createRandom(scenery.seed),
    0,
    "none",
    WIDTHS,
    "large",
    undefined,
    scenery
  );
}

/** Where to pour on a field when nowhere is chosen: on the slope above the lowest place of its middle. */
function placeOf(field: FieldState) {
  const ground = (x: number) => groundAt(field.terrain, x, field.height, hasCeiling(field));
  let lowest = Math.round(field.width / 2);
  for (let x = Math.round(field.width * 0.3); x < field.width * 0.7; x++) if (ground(x) > ground(lowest)) lowest = x;
  let x = lowest;
  while (x > lowest - 160 && x > 0 && ground(x - 1) <= ground(x)) x--;
  return x;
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
    <div className="mud__choice" role="group" aria-label={label}>
      <span className="mud__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className="mud__button"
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
 * A trial of the wet mud of Liquid Dirt (issue 459): the same field with each look side by side, and the dirt poured
 * on it as fast as in the game, again with a key or a tap on a field. Not linked from anywhere.
 */
export default function MudTrial() {
  const [sky, setSky] = useState<Sky>("plain");
  const [land, setLand] = useState<Land>("classic");
  const [size, setSize] = useState<SizeId>("sideways");
  const [dirt, setDirt] = useState(0);
  const [seed, setSeed] = useState(459);
  const start = useMemo(() => makeField(land, sky, dirt, seed), [land, sky, dirt, seed]);
  const [field, setField] = useState(start);
  // The field as it is now, for what pours next
  const now = useRef(start);
  // Each field its own action, with the shot that pours while it pours
  const [actions, setActions] = useState<Action[]>(() => MUD_LOOKS.map(noAction));
  const pouring = useRef<{ x: number; left: number; timer: number; wait: number } | null>(null);
  // Where it poured last, where it pours again
  const lastAt = useRef<number | null>(null);

  const stop = () => {
    if (pouring.current) window.clearInterval(pouring.current.timer);
    pouring.current = null;
  };
  const show = (shown: FieldState) => {
    now.current = shown;
    setField(shown);
  };
  /** Pours Liquid Dirt at a column of the field as it is now, or of another, as fast as in the game. */
  const pour = useCallback((at: number | null, from?: FieldState) => {
    stop();
    const shown = from ?? now.current;
    show(shown);
    const x = Math.max(0, Math.min(shown.width - 1, Math.round(at ?? placeOf(shown))));
    lastAt.current = x;
    const y = groundAt(shown.terrain, x, shown.height, hasCeiling(shown));
    const shot = { id: 1, owner: 0, weapon: "liquid-dirt", x, y, landed: true as const };
    setActions(MUD_LOOKS.map(() => ({ ...noAction(), shots: [shot] })));
    // It begins a moment later, so that the field is drawn as it was before, as it is while the lump flies in a game
    const going = { x, left: AMOUNT, timer: 0, wait: WAIT };
    going.timer = window.setInterval(() => {
      if (going.wait-- > 0) return;
      const amount = Math.min(going.left, STEP);
      going.left -= amount;
      const last = now.current;
      const terrain = [...last.terrain];
      applyTerrainOp(terrain, { op: "pour", x, amount }, last.height, undefined, hasCeiling(last));
      show({ ...last, terrain });
      if (going.left <= 0) {
        stop();
        setActions(MUD_LOOKS.map(noAction));
      }
    }, STEP_TIME);
    pouring.current = going;
  }, []);

  // A new field pours at once
  useEffect(() => {
    pour(null, start);
    return stop;
  }, [start, pour]);

  // P or the space bar pours again where it poured last; A pours again on a field as it was at first
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === "p" || event.key === "P" || event.key === " ") {
        event.preventDefault();
        pour(lastAt.current);
      } else if (event.key === "a" || event.key === "A") pour(null, start);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [pour, start]);

  const mountain = isMountain(land);
  const colours = FORM_DIRTS[mountain ? "classic" : land];

  return (
    <section className="view mud">
      <h2>The mud of Liquid Dirt</h2>
      <p className="mud__note">
        A trial page: how should the dirt of Liquid Dirt look while it flows, and how should it dry? The same field is
        drawn with each look, and the dirt is poured on all of them at once, as fast as in the game; &ldquo;0 ·
        Now&rdquo; is dry from the first moment. Tap a field to pour there, press P or the space bar to pour again, and
        A to pour on the field as it was at first. With less motion asked for, nothing ripples and the mud dries more
        slowly.
      </p>
      <div className="mud__controls">
        <Choice label="Sky" options={SKIES.map((id) => ({ id, name: SKY_NAMES[id] }))} value={sky} onChange={setSky} />
        <Choice label="Land" options={LANDS} value={land} onChange={setLand} />
        {!mountain && (
          <div className="mud__choice" role="group" aria-label="Dirt">
            <span className="mud__label">Dirt</span>
            {colours.map((colour, index) => (
              <button
                key={colour}
                type="button"
                className="mud__button mud__swatch"
                aria-pressed={index === dirt % colours.length}
                aria-label={colour}
                style={{ background: colour }}
                onClick={() => setDirt(index)}
              />
            ))}
          </div>
        )}
        <Choice label="Size" options={SIZES} value={size} onChange={setSize} />
        <div className="mud__choice">
          <button type="button" className="mud__button" onClick={() => pour(lastAt.current)}>
            Pour again (P)
          </button>
          <button type="button" className="mud__button" onClick={() => pour(null, start)}>
            As at first (A)
          </button>
          <button type="button" className="mud__button" onClick={() => setSeed((n) => n + 1)}>
            Another land
          </button>
        </div>
      </div>
      <div className={`mud__panes mud__panes--${size}`}>
        {MUD_LOOKS.map(({ name, look }, index) => (
          <figure key={name} className="mud__pane">
            <figcaption>
              {name}
              {look && (
                <span className="mud__about">
                  {" "}
                  · dries in {look.dry} s{look === MUD_LOOK && " · in the game"}
                </span>
              )}
            </figcaption>
            <div className="mud__window" style={{ aspectRatio: `${field.width} / ${field.height}` }}>
              <Field
                key={`${land} ${sky} ${dirt} ${seed}`}
                field={field}
                players={PLAYERS}
                action={actions[index]}
                boxed
                mud={look}
                onPoint={(point) => pour(point.x)}
              />
            </div>
          </figure>
        ))}
      </div>
    </section>
  );
}
