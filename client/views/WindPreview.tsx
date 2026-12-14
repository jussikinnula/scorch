import React, { useEffect, useMemo, useState } from "react";

import { FieldState, PlayerInfo, Sky, SKIES, TANK_TYPES } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { ORIGINAL_SCALE } from "../../shared/sim/shots";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import { findWeapon } from "../../shared/weapons";
import Field, { noAction, WindSkyTrial } from "../components/Field";
import { SmokeLook } from "../components/smoke";
import { CloudAmount, CloudLook } from "../components/thinClouds";
import "./windPreview.css";

type Look<T> = { id: T; letter: string; name: string; about: string };

/** The looks of the smoke of the explosions to choose from (issue 278). */
const SMOKE_LOOKS: Look<SmokeLook>[] = [
  {
    id: "none",
    letter: "0",
    name: "Now",
    about: "As now: a nuke leaves a little smoke that rises and is gone in two seconds, whatever the wind."
  },
  {
    id: "drift",
    letter: "A",
    name: "Drifting",
    about:
      "The smoke of the nukes (Baby Nuke, Nuke, Plasma Blast, the last ball of a Funky Bomb) lingers about 10 s, rises, grows and drifts with the wind, about a third of the field in a wind of 100."
  },
  {
    id: "trail",
    letter: "B",
    name: "Long trail",
    about:
      "The smoke of the nukes lingers about 25 s, and a strong wind pulls it out into a long, thinning trail across the sky."
  },
  {
    id: "every",
    letter: "C",
    name: "Every blast",
    about: "As A, and every explosion of fire leaves some: a Missile a small puff, the larger the blast the more."
  },
  {
    id: "column",
    letter: "D",
    name: "Rising column",
    about: "Smoke keeps rising from the crater of a nuke for about 7 s, in a dark column that bends over with the wind."
  },
  {
    id: "haze",
    letter: "E",
    name: "Haze",
    about:
      "Every explosion of fire leaves a pale, faint haze that spreads wide and hangs over the field for about 30 s, drifting slowly."
  }
];

/** The looks of the thin clouds to choose from (issue 282). */
const CLOUD_LOOKS: Look<CloudLook>[] = [
  { id: "none", letter: "0", name: "Now", about: "No clouds, as now." },
  {
    id: "scattered",
    letter: "A",
    name: "Scattered",
    about:
      "Many fair weather puffs: large and high ones, and smaller, flatter and fainter ones further down towards the horizon."
  },
  {
    id: "towers",
    letter: "B",
    name: "A few big",
    about: "Three or four large heaped cumulus with cauliflower tops, sunlit on top and grey underneath."
  },
  {
    id: "stretched",
    letter: "C",
    name: "Stretched",
    about: "Sparse, long, low and softer clouds with torn edges, as if pulled along by the wind."
  },
  {
    id: "mixed",
    letter: "D",
    name: "Of the round",
    about: "One of A, B and C, chosen by the seed: different in each round. Try Another round."
  }
];

const AMOUNTS: { id: CloudAmount; name: string }[] = [
  { id: "few", name: "Few" },
  { id: "some", name: "Some" },
  { id: "many", name: "Many" }
];

const SKY_NAMES: Record<Sky, string> = {
  plain: "Plain",
  shaded: "Shaded",
  sunset: "Sunset",
  stars: "Stars",
  cavern: "Cavern",
  storm: "Stormy",
  black: "Black"
};

const VIEWS = [
  { id: "smoke", name: "Smoke side by side" },
  { id: "clouds", name: "Clouds side by side" },
  { id: "together", name: "One large" }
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

/** A field of four tanks under a sky, the game's own large field: the same land for a seed. */
function makeField(seed: number, sky: Sky): FieldState {
  return createField([0, 1, 2, 3], createRandom(seed), 0, "none", {}, "large", DEFAULT_LAND, {
    sky,
    ground: "earth",
    seed
  });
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
    <div className="wind__choice" role="group" aria-label={label}>
      <span className="wind__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === value ? "wind__button wind__button--on" : "wind__button"}
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.name}
        </button>
      ))}
    </div>
  );
}

const title = <T,>(look: Look<T>) => `${look.letter} · ${look.name}`;
const named = <T extends string>(looks: Look<T>[]) =>
  looks.map((each) => ({ id: each.id, name: `${each.letter} ${each.name}` }));

/**
 * A trial of how the wind could be shown on the skies without a storm: looks of debris blown across the field (issue
 * 278) and of thin clouds drifting behind the land (issue 282), on the game's own field under any sky, side by side
 * beside the field of now, with a wind from strong left to strong right. Not linked from anywhere.
 */
export default function WindPreview() {
  const [view, setView] = useState<View>("smoke");
  const [sky, setSky] = useState<Sky>("shaded");
  const [smoke, setSmoke] = useState<SmokeLook>("drift");
  const [auto, setAuto] = useState(true);
  const [clouds, setClouds] = useState<CloudLook>("mixed");
  const [amount, setAmount] = useState<CloudAmount>("some");
  const [soft, setSoft] = useState(false);
  const [full, setFull] = useState(false);
  const [wind, setWind] = useState(80);
  const [seed, setSeed] = useState(278);
  const rate = useFrameRate();

  const base = useMemo(() => makeField(seed, sky), [seed, sky]);
  const field = useMemo(() => ({ ...base, wind }), [base, wind]);

  const trial = (each: Partial<WindSkyTrial>): WindSkyTrial => ({ smoke, clouds, amount, soft, ...each });
  const panes =
    view === "smoke"
      ? SMOKE_LOOKS.map((each) => ({ title: title(each), windSky: trial({ smoke: each.id }) }))
      : view === "clouds"
        ? CLOUD_LOOKS.map((each) => ({ title: title(each), windSky: trial({ clouds: each.id }) }))
        : [{ title: "Smoke and clouds as chosen", windSky: trial({}) }];
  const actions = useMemo(() => panes.map(() => noAction()), [panes.length, seed]);

  /** An explosion of a weapon on the land, by chance, in every field at once: only drawn, the land stays. */
  const blast = (weapon: string) => {
    const x = Math.floor(field.width * (0.1 + 0.8 * Math.random()));
    const y = field.terrain[x]?.[0] ?? field.height;
    const radius = (findWeapon(weapon)?.radius ?? 20) * ORIGINAL_SCALE;
    const explosion = { x, y, radius, weapon, at: performance.now() };
    for (const action of actions) action.explosions.push(explosion);
  };
  // Now and then a Missile, a Baby Nuke or a Nuke, so that there is smoke to see
  useEffect(() => {
    if (!auto) return;
    const timer = window.setInterval(() => {
      const chance = Math.random();
      blast(chance < 0.4 ? "missile" : chance < 0.75 ? "baby-nuke" : "nuke");
    }, 3500);
    return () => window.clearInterval(timer);
  });

  return (
    <section className="wind">
      <h2>The wind in the sky</h2>
      <p className="wind__note">
        Issues 278 and 282, a second round: the wind could be seen in the smoke that explosions leave, blown away with
        the wind, and in fair weather clouds drifting slowly behind the land, after the photographs Jussi chose. Both
        follow the wind: with no wind the smoke only rises and the clouds stand still, and a change of the wind is
        followed in about a second and a half. The clouds drift at the speed of the cloud of a storm. No clouds under
        the Stormy, Stars (a clear night), Black and Cavern skies. Only the look: the explosions, the craters and the
        damage do not change. The blasts here are only drawn, so the land stays as it is.
      </p>
      <div className="wind__controls">
        <Choice label="View" options={VIEWS} value={view} onChange={setView} />
        <Choice label="Sky" options={SKIES.map((id) => ({ id, name: SKY_NAMES[id] }))} value={sky} onChange={setSky} />
        <Choice label="Smoke" options={named(SMOKE_LOOKS)} value={smoke} onChange={setSmoke} />
        <Choice label="Clouds" options={named(CLOUD_LOOKS)} value={clouds} onChange={setClouds} />
        <Choice label="Amount" options={AMOUNTS} value={amount} onChange={setAmount} />
        <div className="wind__choice">
          <label className="wind__wind">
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
          <label className="wind__check">
            <input type="checkbox" checked={soft} onChange={(event) => setSoft(event.target.checked)} /> Less motion
          </label>
          <button type="button" className="wind__button" onClick={() => blast("missile")}>
            Missile
          </button>
          <button type="button" className="wind__button" onClick={() => blast("baby-nuke")}>
            Baby Nuke
          </button>
          <button type="button" className="wind__button" onClick={() => blast("nuke")}>
            Nuke
          </button>
          <label className="wind__check">
            <input type="checkbox" checked={auto} onChange={(event) => setAuto(event.target.checked)} /> Blasts now and
            then
          </label>
          <button type="button" className="wind__button" onClick={() => setSeed((n) => n + 1)}>
            Another round
          </button>
          <button type="button" className="wind__button" onClick={() => setFull(true)}>
            Whole window
          </button>
          <span className="wind__rate" role="status">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
        </div>
      </div>
      <div className="wind__about">
        <ul>
          {SMOKE_LOOKS.map((each) => (
            <li key={each.id}>
              <strong>Smoke {title(each)}:</strong> {each.about}
            </li>
          ))}
        </ul>
        <ul>
          {CLOUD_LOOKS.map((each) => (
            <li key={each.id}>
              <strong>Clouds {title(each)}:</strong> {each.about}
            </li>
          ))}
        </ul>
      </div>
      {full && (
        <>
          {/* The chosen looks over the whole window, as a game draws them, to see them large and measure the frame rate */}
          <Field field={field} players={PLAYERS} action={actions[0]} wind={wind} windSky={trial({})} />
          <button type="button" className="wind__button wind__back" onClick={() => setFull(false)}>
            Back
          </button>
          <span className="wind__rate wind__rate--full">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
        </>
      )}
      <div className={`wind__panes wind__panes--${panes.length}`}>
        {panes.map((pane, i) => (
          <figure key={pane.title} className="wind__pane">
            <figcaption>{pane.title}</figcaption>
            <Field field={field} players={PLAYERS} action={actions[i]} wind={wind} boxed windSky={pane.windSky} />
          </figure>
        ))}
      </div>
    </section>
  );
}
