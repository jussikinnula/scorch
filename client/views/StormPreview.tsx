import React, { useEffect, useLayoutEffect, useMemo, useState } from "react";

import { FieldState, PlayerInfo, TANK_TYPES } from "../../shared/protocol";
import { createField, TANK_HEIGHT } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import Field, { noAction } from "../components/Field";
import { BoltLook, CloudLook, RainLook, StormLook } from "../components/storm";
import { effects } from "../sound/sound";
import { Theme } from "../theme";
import "./stormPreview.css";

type Look<T> = { id: T; letter: string; name: string; about: string };

/** The clouds to choose from (issue 243), with what each is. */
const CLOUDS: Look<CloudLook>[] = [
  { id: "now", letter: "0", name: "Now", about: "The present cloud: the measured wave of the original, smoothed." },
  {
    id: "billows",
    letter: "A",
    name: "Billows",
    about: "Two rows of round, soft billows under a dark top, lit from below with pale rims: a cumulonimbus base."
  },
  {
    id: "shelf",
    letter: "B",
    name: "Shelf",
    about: "Layers that step down to a long, low roll with a lit underside: a shelf cloud before a storm."
  },
  {
    id: "mammatus",
    letter: "C",
    name: "Mammatus",
    about: "A heavy base with patches of round pouches hanging under it, lit from below."
  },
  {
    id: "veil",
    letter: "D",
    name: "Veil",
    about: "A flat, streaky layer with a ragged, torn underside: the calmest of them."
  }
];

const RAINS: Look<RainLook>[] = [
  { id: "none", letter: "0", name: "None", about: "No rain, as now." },
  { id: "drizzle", letter: "A", name: "Drizzle", about: "Few short, faint drops." },
  { id: "light", letter: "B", name: "Light", about: "Twice as many, a little longer and faster." },
  { id: "steady", letter: "C", name: "Steady", about: "Twice as many again: the most there would be." }
];

const BOLTS: Look<BoltLook>[] = [
  {
    id: "now",
    letter: "0",
    name: "Now",
    about: "The present bolt: yellow, thin, no glow, fraying into strands, as measured from the original."
  },
  {
    id: "branching",
    letter: "A",
    name: "Branching",
    about:
      "A jagged white channel with a violet glow and branches that end in the air. A faint leader creeps down, then the return stroke lights the sky, and it flickers two or three times."
  },
  {
    id: "forked",
    letter: "B",
    name: "Forked",
    about: "Thinner and crisper, pale blue, with many fine forks and a slower leader; no wide halo."
  },
  {
    id: "yellow",
    letter: "C",
    name: "Yellow glow",
    about: "The original's yellow bolt and strands as now, with a glow, the flicker and the lit sky."
  }
];

const VIEWS = [
  { id: "clouds", name: "Clouds" },
  { id: "rain", name: "Rain" },
  { id: "bolts", name: "Bolts" },
  { id: "together", name: "Together" }
] as const;
type View = (typeof VIEWS)[number]["id"];

const THEMES: { id: Theme; name: string }[] = [
  { id: "day", name: "Day" },
  { id: "night", name: "Night" }
];

/** How often lightning strikes while Repeat is on, in milliseconds: far more often than in a game, to compare. */
const REPEAT = 3000;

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

/**
 * A trial of the looks of the storm (issue 243): clouds, rain and bolts on the game's own field under the Stormy sky,
 * side by side, with the wind, by day and by night, and calmer as with prefers-reduced-motion. Not linked from
 * anywhere.
 */
export default function StormPreview() {
  const [view, setView] = useState<View>("clouds");
  const [cloud, setCloud] = useState<CloudLook>("billows");
  const [rain, setRain] = useState<RainLook>("light");
  const [bolt, setBolt] = useState<BoltLook>("branching");
  const [flashes, setFlashes] = useState(true);
  const [showers, setShowers] = useState(false);
  const [soft, setSoft] = useState(false);
  const [repeat, setRepeat] = useState(true);
  const [full, setFull] = useState(false);
  const [wind, setWind] = useState(60);
  const [seed, setSeed] = useState(243);
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.dataset.theme === "night" ? "night" : "day"
  );
  const [strike, setStrike] = useState(0);
  const rate = useFrameRate();

  // The page is shown in the look chosen here, without changing the player's own choice; it is put back on leaving
  useLayoutEffect(() => {
    const before = document.documentElement.dataset.theme;
    document.documentElement.dataset.theme = theme;
    return () => {
      if (before) document.documentElement.dataset.theme = before;
    };
  }, [theme]);

  const base = useMemo(() => makeField(seed), [seed]);
  const field = useMemo(() => ({ ...base, wind }), [base, wind]);

  // The fields that are shown, and how the storm is drawn on each
  const panes = useMemo(() => {
    const chosen: StormLook = { cloud, rain, bolt, flashes, showers, soft };
    const title = <T extends string>(looks: Look<T>[], id: T) => {
      const look = looks.find((each) => each.id === id)!;
      return `${look.letter} · ${look.name}`;
    };
    if (view === "clouds")
      return CLOUDS.map((each) => ({ title: title(CLOUDS, each.id), storm: { ...chosen, cloud: each.id } }));
    if (view === "rain")
      return RAINS.map((each) => ({ title: title(RAINS, each.id), storm: { ...chosen, rain: each.id } }));
    if (view === "bolts")
      return BOLTS.map((each) => ({ title: title(BOLTS, each.id), storm: { ...chosen, bolt: each.id } }));
    return [
      {
        title: `${title(CLOUDS, cloud)}, ${title(RAINS, rain)}, ${title(BOLTS, bolt)}`,
        storm: chosen
      }
    ];
  }, [view, cloud, rain, bolt, flashes, showers, soft]);

  const actions = useMemo(() => panes.map(() => noAction()), [panes.length, seed]);

  // Lightning strikes the same place on every field at once, now and then while Repeat is on
  useEffect(() => {
    let count = strike;
    const hit = () => {
      const { x, y } = strikeOf(base, count++);
      const at = performance.now();
      for (const action of actions) action.beams.push({ x1: x, y1: 0, x2: x, y2: y, at, lightning: true });
    };
    const first = window.setTimeout(hit, 300);
    const again = repeat ? window.setInterval(hit, REPEAT) : undefined;
    return () => {
      window.clearTimeout(first);
      window.clearInterval(again);
    };
  }, [actions, base, repeat, strike]);

  const about = view === "rain" ? RAINS : view === "bolts" ? BOLTS : view === "clouds" ? CLOUDS : null;

  return (
    <section className="storm">
      <h2>The storm</h2>
      <p className="storm__note">
        Issue 243: a generative storm cloud, flashes inside it, light rain now and then that leans with the wind, and a
        bolt that looks like lightning. Only the look: where, when and how hard lightning strikes does not change.
        Everything comes from the seed of the round and the clock, so every screen sees the same. Lightning strikes here
        every {REPEAT / 1000} seconds to compare; in a game it strikes now and then before a volley.
      </p>
      <div className="storm__controls">
        <Choice label="View" options={VIEWS} value={view} onChange={setView} />
        <Choice label="Cloud" options={named(CLOUDS)} value={cloud} onChange={setCloud} />
        <Choice label="Rain" options={named(RAINS)} value={rain} onChange={setRain} />
        <Choice label="Bolt" options={named(BOLTS)} value={bolt} onChange={setBolt} />
        <Choice label="Page" options={THEMES} value={theme} onChange={setTheme} />
        <div className="storm__choice">
          <label className="storm__check">
            <input type="checkbox" checked={flashes} onChange={(event) => setFlashes(event.target.checked)} /> Flashes
            in the cloud
          </label>
          <label className="storm__check">
            <input type="checkbox" checked={showers} onChange={(event) => setShowers(event.target.checked)} /> Rain now
            and then
          </label>
          <label className="storm__check">
            <input type="checkbox" checked={soft} onChange={(event) => setSoft(event.target.checked)} /> Reduced motion
          </label>
          <label className="storm__check">
            <input type="checkbox" checked={repeat} onChange={(event) => setRepeat(event.target.checked)} /> Repeat
          </label>
          <button type="button" className="storm__button" onClick={() => setFull(true)}>
            Whole window
          </button>
        </div>
        <div className="storm__choice">
          <label className="storm__wind">
            Wind {wind > 0 ? `${wind} →` : wind < 0 ? `← ${-wind}` : "0"}
            <input
              type="range"
              min={-200}
              max={200}
              step={10}
              value={wind}
              onChange={(event) => setWind(Number(event.target.value))}
            />
          </label>
          <button
            type="button"
            className="storm__button"
            onClick={() => {
              effects.thunder();
              setStrike((n) => n + 1);
            }}
          >
            Strike
          </button>
          <button type="button" className="storm__button" onClick={() => setSeed((n) => n + 1)}>
            Another round
          </button>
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
          <Field field={field} players={PLAYERS} action={actions[0]} wind={wind} storm={panes[0].storm} />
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
            <Field field={field} players={PLAYERS} action={actions[i]} wind={wind} boxed storm={pane.storm} />
          </figure>
        ))}
      </div>
    </section>
  );
}
