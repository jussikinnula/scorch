import React, { useCallback, useEffect, useMemo, useState } from "react";

import { FieldState, PlayerInfo, SHOTS_INTERVAL, Sky, TANK_TYPES } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { EXPLOSION_GROWTH, explosionTime, ORIGINAL_SCALE, STEPS_PER_SECOND } from "../../shared/sim/shots";
import { carve, DEFAULT_LAND, settle } from "../../shared/sim/terrain";
import { findWeapon } from "../../shared/weapons";
import Field, { Action, noAction } from "../components/Field";
import { GLOW_LOOK, GlowLook } from "../components/landGlow";
import "./glowPreview.css";

type Look = { id: string; letter: string; name: string; about: string; look: GlowLook | null };

/** The looks of the light to choose from (issue 466), beside the land of now, which no fire lights. */
export const LOOKS: Look[] = [
  {
    id: "now",
    letter: "0",
    name: "Now",
    about: "No light on the land: the fires light only the air around them.",
    look: null
  },
  {
    id: "faint",
    letter: "A",
    name: "Faint",
    about: "A dim glow close around each fire, shallow in the dirt.",
    look: { strength: 1, reach: 0.8, depth: 16 }
  },
  {
    id: "warm",
    letter: "B",
    name: "Warm",
    about: "A clear warm light on the slopes that face the fire, a little way into the dirt. Recommended.",
    look: GLOW_LOOK
  },
  {
    id: "bright",
    letter: "C",
    name: "Bright",
    about: "As B, brighter and deeper: the land near a fire glows orange.",
    look: { strength: 2.8, reach: 1.2, depth: 36 }
  },
  {
    id: "far",
    letter: "D",
    name: "Far",
    about: "Softer than B, reaching about half as far again: a large ball lights the hills around it.",
    look: { strength: 1.4, reach: 1.6, depth: 30 }
  }
];

const SKIES: { id: Sky; name: string }[] = [
  { id: "stars", name: "Stars" },
  { id: "black", name: "Black" },
  { id: "cavern", name: "Cavern" }
];

const WHATS = [
  { id: "missile", name: "Missile" },
  { id: "nuke", name: "Nuke" },
  { id: "napalm", name: "Napalm" },
  { id: "wreck", name: "Burning wreck" }
] as const;
export type What = (typeof WHATS)[number]["id"];

const SIZES = [
  { id: "phone", name: "Phone (844 × 390)" },
  { id: "big", name: "Big screen" }
] as const;
type Size = (typeof SIZES)[number]["id"];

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

/** The tank that burns, and where the shots land: on open ground between two tanks. */
const WRECK = 2;
const AT = 0.5;

function makeField(seed: number, sky: Sky): FieldState {
  return createField([0, 1, 2, 3], createRandom(seed), 0, "none", {}, "large", DEFAULT_LAND, {
    sky,
    ground: "earth",
    seed
  });
}

/** The top of the ground of a column, under the roof of a cavern. */
const groundOf = (field: FieldState, x: number) =>
  field.terrain[x].find((top, i) => i % 2 === 0 && top > 0) ?? field.height;

/**
 * When the simulation changes the dirt after a ball goes off, in milliseconds, as for the blasts in shared/sim/shots.ts:
 * the crater opens when the ball has grown to its full size, behind it, and what is left hanging falls when it has
 * faded, both on a step of the simulation.
 */
export function craterTimes(radius: number, weapon: string) {
  const duration = explosionTime(radius, weapon);
  const step = (ms: number) => (Math.ceil(((ms + SHOTS_INTERVAL) * STEPS_PER_SECOND) / 1000) * 1000) / STEPS_PER_SECOND;
  return { opens: step(duration * EXPLOSION_GROWTH), settles: step(duration) };
}

/**
 * What goes off on the field, as a round would tell it, and the field as it is a time after: a ball whose crater opens
 * and whose dirt falls when the game's do (craterTimes), napalm that lies, a tank that is destroyed.
 */
export function shot(base: FieldState, what: What, at: number) {
  const action: Action = { ...noAction(), at };
  const x = Math.round(base.width * AT);
  if (what === "wreck") {
    const tanks = base.tanks.map((tank) => (tank.id === WRECK ? { ...tank, energy: 0 } : tank));
    return { action, fields: [{ after: 0, field: { ...base, tanks } }] };
  }
  if (what === "napalm") {
    // A pool that has run down the slope, deepest in the middle
    const wide = 70;
    const depths = Array.from({ length: wide }, (_, i) => 2 + 7 * Math.sin((Math.PI * (i + 0.5)) / wide));
    action.burns.push({ id: 1, x: x - wide / 2, depths, weapon: "napalm", at });
    return { action, fields: [{ after: 0, field: base }] };
  }
  const radius = (findWeapon(what)?.radius ?? 20) * ORIGINAL_SCALE;
  const y = groundOf(base, x);
  action.explosions.push({ x, y, radius, weapon: what, at });
  const { opens, settles } = craterTimes(radius, what);
  const carved = base.terrain.map((column) => [...column]);
  carve(carved, x, y, radius);
  const settled = carved.map((column) => [...column]);
  settle(settled, base.height, base.scenery?.sky === "cavern");
  return {
    action,
    fields: [
      { after: 0, field: base },
      { after: opens, field: { ...base, terrain: carved } },
      { after: settles, field: { ...base, terrain: settled } }
    ]
  };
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
  options: readonly { id: T; name: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="glow__choice" role="group" aria-label={label}>
      <span className="glow__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === value ? "glow__button glow__button--on" : "glow__button"}
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.name}
        </button>
      ))}
    </div>
  );
}

const title = (look: Look) => `${look.letter} · ${look.name}`;

/**
 * A trial of the light of explosions and fires on the land at night (issue 466): looks of it side by side beside the
 * land of now, under the Stars, the black sky and in the Cavern, with a Missile, a Nuke, Napalm or a burning wreck, at
 * the size of a phone or of a big screen. Space or Enter fires again. Not linked from anywhere.
 */
export default function GlowPreview() {
  const [sky, setSky] = useState<Sky>("stars");
  const [what, setWhat] = useState<What>("missile");
  const [size, setSize] = useState<Size>("phone");
  const [seed, setSeed] = useState(468);
  const [shots, setShots] = useState(0);
  const rate = useFrameRate();

  const base = useMemo(() => makeField(seed, sky), [seed, sky]);
  // A wreck burns again only from a tank that was whole: it is alive for a moment before each shot
  const [whole, setWhole] = useState(true);
  const again = useCallback(() => {
    setWhole(true);
    window.setTimeout(() => {
      setWhole(false);
      setShots((n) => n + 1);
    }, 120);
  }, []);
  useEffect(again, [what, sky, seed, again]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key !== " " && event.key !== "Enter") return;
      if (event.target instanceof HTMLButtonElement) return;
      event.preventDefault();
      again();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [again]);

  // Each pane has an action of its own, as the field takes what it has drawn out of it
  const scenes = useMemo(
    () =>
      LOOKS.map(() =>
        whole ? { action: noAction(), fields: [{ after: 0, field: base }] } : shot(base, what, performance.now())
      ),
    [base, what, whole, shots]
  );
  // The dirt changes when the game's does: the field of each pane follows the time since the shot
  const [staged, setStaged] = useState<{ of: typeof scenes | null; stage: number }>({ of: null, stage: 0 });
  useEffect(() => {
    const timers = scenes[0].fields
      .slice(1)
      .map(({ after }, i) => window.setTimeout(() => setStaged({ of: scenes, stage: i + 1 }), after));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [scenes]);
  // A new shot starts from the land before it, whatever the one before had come to
  const stage = staged.of === scenes ? staged.stage : 0;
  const fieldOf = (i: number) => scenes[i].fields[Math.min(stage, scenes[i].fields.length - 1)].field;

  return (
    <section className="glow">
      <h2>The light of fires at night</h2>
      <p className="glow__note">
        Issue 466: under the Stars, the black sky and in the Cavern, an explosion, burning Napalm or a burning wreck
        casts a short warm light on the dirt around it, more on the slopes that face it, fading with the distance. Only
        the look, at Ultra and Balanced: nothing in the game changes. The flash of a nuke lights the ground first, and
        this light comes as the flash fades.
      </p>
      <div className="glow__controls">
        <Choice label="Sky" options={SKIES} value={sky} onChange={setSky} />
        <Choice label="Fire" options={WHATS} value={what} onChange={setWhat} />
        <Choice label="Size" options={SIZES} value={size} onChange={setSize} />
        <div className="glow__choice">
          <button type="button" className="glow__button" onClick={again}>
            Fire again (Space)
          </button>
          <button type="button" className="glow__button" onClick={() => setSeed((n) => n + 1)}>
            Another land
          </button>
          <span className="glow__rate" role="status">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
        </div>
      </div>
      <ul className="glow__about">
        {LOOKS.map((each) => (
          <li key={each.id}>
            <strong>{title(each)}:</strong> {each.about}
          </li>
        ))}
      </ul>
      <div className={`glow__panes glow__panes--${size}`}>
        {LOOKS.map((each, i) => (
          <figure key={each.id} className="glow__pane">
            <figcaption>{title(each)}</figcaption>
            <div className="glow__frame">
              <Field
                field={fieldOf(i)}
                players={PLAYERS}
                action={scenes[i].action}
                boxed
                quality="ultra"
                glow={each.look}
              />
            </div>
          </figure>
        ))}
      </div>
    </section>
  );
}
