import React, { useEffect, useMemo, useState } from "react";

import { FieldSize, FieldState, PlayerInfo, Sky, TANK_TYPES } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { NAPALM_FILM, NAPALM_REACH } from "../../shared/sim/shots";
import { flow, groundAt, scorch, Terrain } from "../../shared/sim/terrain";
import { findWeapon } from "../../shared/weapons";
import Field, { Action, noAction } from "../components/Field";
import { FlameLook } from "../components/flames";
import { effects } from "../sound/sound";
import "./flamePreview.css";

/** The looks to choose from (issue 244), with what each is. */
const LOOKS: { id: FlameLook; letter: string; name: string; about: string }[] = [
  {
    id: "now",
    letter: "N",
    name: "Now",
    about: "The flames of the game now: in a pool about twice as high as the original's, with a glow and pale smoke."
  },
  {
    id: "lower",
    letter: "A",
    name: "Lower",
    about:
      "The flames of now in the same three layers, lower (about 13 to 21 pixels of the original over a pool, as the original's) and calmer, with no glow and no smoke."
  },
  {
    id: "tongues",
    letter: "B",
    name: "Tongues",
    about:
      "Tongues of flame side by side over the burning liquid, white-hot at the foot and red and see-through at the tips. They flicker, lean and now and then lick upwards, and the fire cools to dull red as it dies down. A little dark smoke."
  },
  {
    id: "embers",
    letter: "C",
    name: "Embers",
    about:
      "The tongues of B, with sparks that fly up, the glow of the fire on the dirt and the air, and darker smoke that drifts on for a moment after the fire is out."
  },
  {
    id: "steady",
    letter: "D",
    name: "Steady",
    about:
      "The tongues of B standing still, as the original's do: they rise, only breathe and shimmer, and die down at the end. No smoke."
  }
];

const WEAPONS = [
  { id: "napalm", name: "Napalm" },
  { id: "hot-napalm", name: "Hot Napalm" }
] as const;
type WeaponId = (typeof WEAPONS)[number]["id"];

/** The skies: Shaded is the day, Stars the night. */
const SKIES: { id: Sky; name: string }[] = [
  { id: "shaded", name: "Day (Shaded)" },
  { id: "plain", name: "Plain" },
  { id: "sunset", name: "Sunset" },
  { id: "storm", name: "Storm" },
  { id: "stars", name: "Night (Stars)" },
  { id: "black", name: "Black" }
];

const SIZES: { id: FieldSize; name: string }[] = [
  { id: "small", name: "Small field" },
  { id: "large", name: "Large field" }
];

const VIEWS = [
  { id: "looks", name: "All looks" },
  { id: "one", name: "One look" },
  { id: "daynight", name: "Day and night" }
] as const;
type View = (typeof VIEWS)[number]["id"];

/** How often the fires are lit again, in milliseconds: the fire burns 0.9 s, and the smoke of C a moment longer. */
const REPEAT = 2600;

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

/**
 * The land of the trial, by the part of the width of the field: a round crater that the Napalm pools in, a hill
 * with a steep side that it runs down as a film into a hollow, and flat ground with a tank on it.
 */
function landAt(part: number, height: number) {
  const base = 0.62 * height;
  const crater = Math.sqrt(Math.max(0, 0.06 ** 2 - (part - 0.17) ** 2));
  const hill = part < 0.33 ? 0 : part < 0.4 ? (part - 0.33) / 0.07 : part < 0.42 ? 1 : 0;
  const side = part >= 0.42 && part < 0.55 ? 1 - (part - 0.42) / 0.13 : 0;
  const hollow =
    part >= 0.55 && part < 0.66 ? -0.35 : part >= 0.66 && part < 0.72 ? -0.35 * (1 - (part - 0.66) / 0.06) : 0;
  return base + crater * height * 1.2 - (hill + side) * 0.25 * height - hollow * 0.25 * height;
}

/** Where the fires are lit, by the part of the width of the field: in the crater, at the top of the side, and on the tank. */
const FIRES = [0.17, 0.44, 0.82];
/** Where the tanks stand. The first is the one the Napalm lands on. */
const TANKS = [0.82, 0.05, 0.3, 0.92];

/** Spills Napalm on the ground at a column as the game does: how deep it lies on each column from x to the right. */
function spill(terrain: Terrain, height: number, x: number, amount: number) {
  const ground = terrain.map((_, column) => groundAt(terrain, column, height));
  const tops = [...ground];
  flow(tops, x, amount, NAPALM_REACH, { under: ground, film: NAPALM_FILM });
  const depths = ground.map((top, column) => top - tops[column]);
  const from = depths.findIndex((depth) => depth > 0);
  let to = depths.length - 1;
  while (to > from && depths[to] === 0) to--;
  return { x: from, depths: depths.slice(from, to + 1) };
}

/** A field of the land of the trial, with the dirt under the fires of a weapon already blackened, as in the game. */
function makeField(sky: Sky, size: FieldSize, weapon: WeaponId) {
  const made = createField([0, 1, 2, 3], createRandom(244), 0, "none", {}, size, undefined, {
    sky,
    ground: "earth",
    seed: 244
  });
  const { width, height } = made;
  const terrain = Array.from({ length: width }, (_, x) => [Math.round(landAt(x / width, height)), height]);
  const amount = findWeapon(weapon)?.amount ?? 800;
  const fires = FIRES.map((part) => spill(terrain, height, Math.round(part * width), amount));
  const burnt: Terrain = terrain.map(() => []);
  for (const fire of fires) scorch(terrain, burnt, fire.x, fire.depths);
  const tanks = made.tanks.map((tank, index) => {
    const x = Math.round(TANKS[index] * width);
    return { ...tank, x, y: groundAt(terrain, x, height), angle: 60 + index * 20 };
  });
  const field: FieldState = { ...made, terrain, burnt, tanks };
  return { field, fires };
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
    <div className="flames__choice" role="group" aria-label={label}>
      <span className="flames__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === value ? "flames__button flames__button--on" : "flames__button"}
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
 * A trial of the flames of Napalm and Hot Napalm (issue 244): three fires on the game's own field, in a pool, on a
 * slope and on a tank, with each look of the flames. Not linked from anywhere.
 */
export default function FlamePreview() {
  const [look, setLook] = useState<FlameLook>("tongues");
  const [weapon, setWeapon] = useState<WeaponId>("napalm");
  const [sky, setSky] = useState<Sky>("shaded");
  const [size, setSize] = useState<FieldSize>("small");
  const [view, setView] = useState<View>("looks");
  const [calm, setCalm] = useState(false);
  const [repeat, setRepeat] = useState(true);
  const [sound, setSound] = useState(false);
  const [round, setRound] = useState(0);
  const rate = useFrameRate();

  const panes = useMemo(() => {
    const chosen = LOOKS.find((each) => each.id === look)!;
    if (view === "looks") return LOOKS.map((each) => ({ look: each.id, sky, title: `${each.letter} · ${each.name}` }));
    if (view === "daynight")
      return (["shaded", "stars"] as const).map((pane) => ({
        look,
        sky: pane,
        title: `${chosen.letter} · ${pane === "shaded" ? "Day" : "Night"}`
      }));
    return [{ look, sky, title: `${chosen.letter} · ${chosen.name}` }];
  }, [view, look, sky]);

  const fields = useMemo(() => {
    const skies = [...new Set(panes.map((pane) => pane.sky))];
    return Object.fromEntries(skies.map((each) => [each, makeField(each, size, weapon)])) as Partial<
      Record<Sky, ReturnType<typeof makeField>>
    >;
  }, [panes, size, weapon]);
  // A new action for every pane at each lighting, so that the fields start again from nothing
  const [actions, setActions] = useState<Action[]>([]);

  useEffect(() => {
    const light = () => {
      const at = performance.now();
      setActions(
        panes.map((pane) => {
          const action = noAction();
          action.burns = fields[pane.sky]!.fires.map((fire, id) => ({ id: id + 1, ...fire, weapon, at }));
          return action;
        })
      );
      if (sound) effects.burn(weapon === "hot-napalm");
    };
    const first = window.setTimeout(light, 300);
    const again = repeat ? window.setInterval(light, REPEAT) : undefined;
    return () => {
      window.clearTimeout(first);
      window.clearInterval(again);
    };
  }, [panes, fields, weapon, repeat, sound, round]);

  return (
    <section className="flames">
      <h2>The flames of Napalm</h2>
      <p className="flames__note">
        Issue 244: lower flames, and more real. Three fires burn on each field: in a crater, where the Napalm pools, on
        the steep side of a hill, where it runs down as a film, and on a tank. The original&apos;s flames stand about 13
        to 21 of its pixels over a pool and lower over a film, rise in about 0.2 s and stand still, and go out at once
        at 0.9 s (docs/ORIGINAL.md, &quot;Napalm&quot;). Every look burns as long as now: only how it looks changes.
      </p>
      <div className="flames__controls">
        <Choice label="View" options={VIEWS} value={view} onChange={setView} />
        <Choice
          label="Look"
          options={LOOKS.map((each) => ({ id: each.id, name: `${each.letter} ${each.name}` }))}
          value={look}
          onChange={setLook}
        />
        <Choice label="Weapon" options={WEAPONS} value={weapon} onChange={setWeapon} />
        <Choice label="Sky" options={SKIES} value={sky} onChange={setSky} />
        <Choice label="Field" options={SIZES} value={size} onChange={setSize} />
        <div className="flames__choice">
          <label className="flames__check">
            <input type="checkbox" checked={calm} onChange={(event) => setCalm(event.target.checked)} /> Reduced motion
          </label>
          <label className="flames__check">
            <input type="checkbox" checked={repeat} onChange={(event) => setRepeat(event.target.checked)} /> Repeat
          </label>
          <label className="flames__check">
            <input type="checkbox" checked={sound} onChange={(event) => setSound(event.target.checked)} /> Sound
          </label>
          <button type="button" className="flames__button flames__fire" onClick={() => setRound((n) => n + 1)}>
            Light
          </button>
          <span className="flames__rate" role="status">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
        </div>
      </div>
      <ul className="flames__about">
        {LOOKS.map((each) => (
          <li key={each.id}>
            <strong>
              {each.letter} · {each.name}:
            </strong>{" "}
            {each.about}
          </li>
        ))}
      </ul>
      <div className={`flames__panes flames__panes--${panes.length}`}>
        {panes.map((pane, i) => (
          <figure key={`${pane.look}-${pane.sky}`} className="flames__pane">
            <figcaption>{pane.title}</figcaption>
            <Field
              field={fields[pane.sky]!.field}
              players={PLAYERS}
              action={actions[i]}
              boxed
              flames={{ look: pane.look, calm }}
            />
          </figure>
        ))}
      </div>
    </section>
  );
}
