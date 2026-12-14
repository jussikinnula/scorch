import React, { useEffect, useMemo, useState } from "react";

import { FieldState, PlayerInfo, TANK_TYPES } from "../../shared/protocol";
import { createField, TANK_HEIGHT } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import Field, { noAction } from "../components/Field";
import { rainLevel, RAIN_LEAN, RAIN_LEAN_MOST, showerStrength, StormMotion } from "../components/storm";
import "./stormPreview.css";

type Look<T> = { id: T; letter: string; name: string; about: string };

/** How fast the clouds drift with the wind (issue 272), in rows of the original a second at a wind of 100. */
const DRIFTS: (Look<string> & { drift: number })[] = [
  { id: "now", letter: "0", name: "Now", drift: 0, about: "The cloud stands still, as now." },
  {
    id: "slow",
    letter: "A",
    name: "Slow",
    drift: 2,
    about: "2 rows of the original a second at a wind of 100: across the field in about five minutes."
  },
  {
    id: "medium",
    letter: "B",
    name: "Medium",
    drift: 5,
    about: "5 rows a second at a wind of 100: across the field in about two minutes."
  },
  {
    id: "fast",
    letter: "C",
    name: "Fast",
    drift: 10,
    about: "10 rows a second at a wind of 100: across the field in about a minute."
  }
];

/** How far the rain slants with the wind (issue 272): sideways for each row down for a point of wind, and at most. */
const SLANTS: (Look<string> & { lean: number; leanMost: number })[] = [
  {
    id: "now",
    letter: "0",
    name: "Now",
    lean: RAIN_LEAN,
    leanMost: RAIN_LEAN_MOST,
    about: "1/450 a point of wind, at most 0.4: about 12° at a wind of 100, at most 22°."
  },
  {
    id: "clear",
    letter: "A",
    name: "Clear",
    lean: 1 / 250,
    leanMost: 0.7,
    about: "1/250 a point of wind, at most 0.7: about 22° at a wind of 100, at most 35°."
  },
  {
    id: "strong",
    letter: "B",
    name: "Strong",
    lean: 1 / 150,
    leanMost: 1,
    about: "1/150 a point of wind, at most 1: about 34° at a wind of 100, at most 45°."
  }
];

/** How hard it rains (issue 273). */
const RAINS: Look<StormMotion["rain"]>[] = [
  { id: "now", letter: "0", name: "Now", about: "A drizzle in showers, as now." },
  { id: "light", letter: "A", name: "Light", about: "The drizzle of now, raining all the time here to compare." },
  {
    id: "medium",
    letter: "B",
    name: "Medium",
    about: "As many again of longer, faster and a little clearer drops (twice the drops)."
  },
  {
    id: "heavy",
    letter: "C",
    name: "Heavy",
    about: "Twice as many again of the longest, fastest and clearest drops (four times the drops of light)."
  },
  {
    id: "showers",
    letter: "D",
    name: "Random showers",
    about:
      "As the game would run it: showers come and go, each light (half of them), medium (35 in a hundred) or heavy (15 in a hundred), easing from one to the next."
  }
];

const VIEWS = [
  { id: "drift", name: "Drift" },
  { id: "slant", name: "Slant" },
  { id: "rain", name: "Rain" },
  { id: "together", name: "Together" }
] as const;
type View = (typeof VIEWS)[number]["id"];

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

/** A field of four tanks under a storm, the game's own large field: the same land for a seed. */
function makeField(seed: number): FieldState {
  return createField([0, 1, 2, 3], createRandom(seed), 0, "none", {}, "large", DEFAULT_LAND, {
    sky: "storm",
    ground: "earth",
    seed
  });
}

/** Where the strike of a number falls: on the ground or, every third, on a tank, as the rules let it. */
function strikeOf(field: FieldState, strike: number) {
  if (strike % 3 === 2) {
    const tank = field.tanks[Math.floor(strike / 3) % field.tanks.length];
    return { x: tank.x, y: tank.y - TANK_HEIGHT };
  }
  const x = Math.floor(createRandom(strike * 7 + 1)() * field.width);
  return { x, y: field.terrain[x]?.[0] ?? field.height };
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

/** How hard it rains in the random showers now, read four times a second. */
function useShower(seed: number, pace: number) {
  const [shower, setShower] = useState({ level: 0, strength: 0 });
  useEffect(() => {
    const read = () => {
      const time = Date.now() * pace;
      setShower({ level: rainLevel(seed, time), strength: showerStrength(seed, time) });
    };
    read();
    const timer = window.setInterval(read, 250);
    return () => window.clearInterval(timer);
  }, [seed, pace]);
  return shower;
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
    <div className="storm__choice" role="group" aria-label={label}>
      <span className="storm__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === value ? "storm__button storm__button--on" : "storm__button"}
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.name}
        </button>
      ))}
    </div>
  );
}

const named = <T extends string>(looks: Look<T>[]) =>
  looks.map((look) => ({ id: look.id, name: `${look.letter} ${look.name}` }));
const title = <T extends string>(looks: Look<T>[], id: T) => {
  const look = looks.find((each) => each.id === id)!;
  return `${look.letter} · ${look.name}`;
};

/** The strength of a shower in words, from 0 (light) to 2 (heavy). */
const strengthName = (strength: number) => (strength < 0.5 ? "light" : strength < 1.5 ? "medium" : "heavy");

/**
 * A trial of how the storm moves (issues 272 and 273): the clouds drifting with the wind, the rain slanting with it,
 * and light, medium and heavy rain, on the game's own field under the Stormy sky, side by side beside the storm of
 * now. Not linked from anywhere.
 */
export default function StormPreview() {
  const [view, setView] = useState<View>("drift");
  const [drift, setDrift] = useState("medium");
  const [slant, setSlant] = useState("clear");
  const [rain, setRain] = useState<StormMotion["rain"]>("medium");
  const [soft, setSoft] = useState(false);
  const [fast, setFast] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [full, setFull] = useState(false);
  const [wind, setWind] = useState(100);
  const [seed, setSeed] = useState(272);
  const [strike, setStrike] = useState(0);
  const rate = useFrameRate();
  const pace = fast ? 10 : 1;
  const shower = useShower(seed, pace);

  const base = useMemo(() => makeField(seed), [seed]);
  const field = useMemo(() => ({ ...base, wind }), [base, wind]);

  // The fields that are shown, and how the storm moves on each
  const panes = useMemo(() => {
    const motion = (d: string, s: string, r: StormMotion["rain"]): StormMotion => {
      const { lean, leanMost } = SLANTS.find((each) => each.id === s)!;
      return { drift: DRIFTS.find((each) => each.id === d)!.drift, lean, leanMost, rain: r, pace };
    };
    if (view === "drift")
      return DRIFTS.map((each) => ({ title: title(DRIFTS, each.id), storm: motion(each.id, slant, rain) }));
    if (view === "slant")
      return SLANTS.map((each) => ({ title: title(SLANTS, each.id), storm: motion(drift, each.id, rain) }));
    if (view === "rain")
      return RAINS.map((each) => ({ title: title(RAINS, each.id), storm: motion(drift, slant, each.id) }));
    return [
      {
        title: `${title(DRIFTS, drift)}, ${title(SLANTS, slant)}, ${title(RAINS, rain)}`,
        storm: motion(drift, slant, rain)
      }
    ];
  }, [view, drift, slant, rain, pace]);

  const actions = useMemo(() => panes.map(() => noAction()), [panes.length, seed]);

  // Lightning strikes the same place on every field at once, when asked and while Repeat is on
  useEffect(() => {
    if (strike === 0 && !repeat) return;
    let count = strike;
    const hit = () => {
      const { x, y } = strikeOf(base, count++);
      const at = performance.now();
      for (const action of actions) action.beams.push({ x1: x, y1: 0, x2: x, y2: y, at, lightning: true });
    };
    const first = window.setTimeout(hit, 100);
    const again = repeat ? window.setInterval(hit, 4000) : undefined;
    return () => {
      window.clearTimeout(first);
      window.clearInterval(again);
    };
  }, [actions, base, repeat, strike]);

  const about = view === "drift" ? DRIFTS : view === "slant" ? SLANTS : view === "rain" ? RAINS : null;

  return (
    <section className="storm">
      <h2>The storm</h2>
      <p className="storm__note">
        Issues 272 and 273: the clouds drift with the wind, the rain slants with it, and it rains light, medium or
        heavy. Only the look: where, when and how hard lightning strikes does not change. The wind slider changes the
        wind as a turn would: the drift and the slant follow it smoothly. Everything comes from the seed of the round
        and the clock, so every screen sees the same.
      </p>
      <div className="storm__controls">
        <Choice label="View" options={VIEWS} value={view} onChange={setView} />
        <Choice label="Drift" options={named(DRIFTS)} value={drift} onChange={setDrift} />
        <Choice label="Slant" options={named(SLANTS)} value={slant} onChange={setSlant} />
        <Choice label="Rain" options={named(RAINS)} value={rain} onChange={setRain} />
        <div className="storm__choice">
          <label className="storm__wind">
            Wind {wind > 0 ? `${wind} →` : wind < 0 ? `← ${-wind}` : "0"}
            <input
              type="range"
              min={-300}
              max={300}
              step={10}
              value={wind}
              aria-label="Wind"
              onChange={(event) => setWind(Number(event.target.value))}
            />
          </label>
          <button type="button" className="storm__button" onClick={() => setWind(0)}>
            No wind
          </button>
        </div>
        <div className="storm__choice">
          <label className="storm__check">
            <input type="checkbox" checked={fast} onChange={(event) => setFast(event.target.checked)} /> Showers ten
            times faster
          </label>
          <label className="storm__check">
            <input type="checkbox" checked={soft} onChange={(event) => setSoft(event.target.checked)} /> Reduced motion
          </label>
          <label className="storm__check">
            <input type="checkbox" checked={repeat} onChange={(event) => setRepeat(event.target.checked)} /> Lightning
            every 4 s
          </label>
          <button type="button" className="storm__button" onClick={() => setStrike((n) => n + 1)}>
            Strike
          </button>
          <button type="button" className="storm__button" onClick={() => setSeed((n) => n + 1)}>
            Another round
          </button>
          <button type="button" className="storm__button" onClick={() => setFull(true)}>
            Whole window
          </button>
        </div>
        <div className="storm__choice">
          <span className="storm__shower" role="status">
            Random showers now:{" "}
            {shower.level > 0
              ? `raining, ${strengthName(shower.strength)} (${shower.strength.toFixed(2)} of 2), ${Math.round(shower.level * 100)} %`
              : `dry, the next shower ${strengthName(shower.strength)}`}
          </span>
          <span className="storm__rate" role="status">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
        </div>
      </div>
      {about && (
        <ul className="storm__about">
          {about.map((each) => (
            <li key={each.id}>
              <strong>
                {each.letter} · {each.name}:
              </strong>{" "}
              {each.about}
            </li>
          ))}
        </ul>
      )}
      {full && (
        <>
          {/* The first pane over the whole window, as a game draws it, to see it large and measure its frame rate */}
          <Field field={field} players={PLAYERS} action={actions[0]} wind={wind} storm={panes[0].storm} soft={soft} />
          <button type="button" className="storm__button storm__back" onClick={() => setFull(false)}>
            Back
          </button>
          <span className="storm__rate storm__rate--full">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
        </>
      )}
      <div className={`storm__panes storm__panes--${panes.length}`}>
        {panes.map((pane, i) => (
          <figure key={pane.title} className="storm__pane">
            <figcaption>{pane.title}</figcaption>
            <Field
              field={field}
              players={PLAYERS}
              action={actions[i]}
              wind={wind}
              boxed
              storm={pane.storm}
              soft={soft}
            />
          </figure>
        ))}
      </div>
    </section>
  );
}
