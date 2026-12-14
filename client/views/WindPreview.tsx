import React, { useEffect, useMemo, useState } from "react";

import { FieldState, PlayerInfo, Sky, SKIES, TANK_TYPES } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import Field, { noAction, WindSkyTrial } from "../components/Field";
import { DebrisLook } from "../components/debris";
import { CloudAmount, CloudLook } from "../components/thinClouds";
import "./windPreview.css";

type Look<T> = { id: T; letter: string; name: string; about: string };

/** The looks of the debris to choose from (issue 278). */
const DEBRIS_LOOKS: Look<DebrisLook>[] = [
  { id: "none", letter: "0", name: "Now", about: "No debris, as now." },
  {
    id: "leaves",
    letter: "A",
    name: "Leaves",
    about:
      "About 20 leaves in a full wind, tumbling and turning over, hopping over the land up to about a sixth of the field high. They cross the field in about 5 s in a wind of 100."
  },
  {
    id: "grass",
    letter: "B",
    name: "Grass and seeds",
    about: "About 40 straws and tufts of seed, smaller and lower than the leaves, spinning as they go."
  },
  {
    id: "dust",
    letter: "C",
    name: "Dust streaks",
    about:
      "Soft streaks of dust in a paler colour of the dirt, low over the ground, fast. They come and go, and show only in a wind over 25, all of them at 150."
  },
  {
    id: "litter",
    letter: "D",
    name: "Litter",
    about: "A few bits of paper, flipping over and fluttering high over the land. The fewest of all."
  },
  {
    id: "pollen",
    letter: "E",
    name: "Pollen",
    about:
      "About 80 tiny pale specks drifting free across the whole sky, slowly, bobbing and twinkling, each seen a while and then gone."
  },
  {
    id: "motes",
    letter: "F",
    name: "Dust motes",
    about: "Fainter and slower specks, made for the night (Stars): in the other skies they are as E but quieter."
  }
];

/** The looks of the thin clouds to choose from (issue 282). */
const CLOUD_LOOKS: Look<CloudLook>[] = [
  { id: "none", letter: "0", name: "Now", about: "No clouds, as now." },
  {
    id: "cirrus",
    letter: "A",
    name: "Cirrus",
    about: "High thin wisps of many streaks on a gentle curve, now and then with hooks hanging down and back."
  },
  {
    id: "puffs",
    letter: "B",
    name: "Small cumulus",
    about: "A few small round puffs on a flat base, middle high, lit from above, and from below at sunset."
  },
  {
    id: "stratus",
    letter: "C",
    name: "Thin stratus",
    about: "Long, flat and very faint bands across the sky."
  },
  {
    id: "mixed",
    letter: "D",
    name: "Of the round",
    about: "One or two of A, B and C, chosen by the seed: different in each round. Try Another round."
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
  { id: "debris", name: "Debris side by side" },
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
  const [view, setView] = useState<View>("debris");
  const [sky, setSky] = useState<Sky>("shaded");
  const [debris, setDebris] = useState<DebrisLook>("leaves");
  const [clouds, setClouds] = useState<CloudLook>("mixed");
  const [amount, setAmount] = useState<CloudAmount>("some");
  const [soft, setSoft] = useState(false);
  const [full, setFull] = useState(false);
  const [wind, setWind] = useState(80);
  const [seed, setSeed] = useState(278);
  const rate = useFrameRate();

  const base = useMemo(() => makeField(seed, sky), [seed, sky]);
  const field = useMemo(() => ({ ...base, wind }), [base, wind]);

  const trial = (each: Partial<WindSkyTrial>): WindSkyTrial => ({ debris, clouds, amount, soft, ...each });
  const panes =
    view === "debris"
      ? DEBRIS_LOOKS.map((each) => ({ title: title(each), windSky: trial({ debris: each.id }) }))
      : view === "clouds"
        ? CLOUD_LOOKS.map((each) => ({ title: title(each), windSky: trial({ clouds: each.id }) }))
        : [{ title: "Debris and clouds as chosen", windSky: trial({}) }];
  const actions = useMemo(() => panes.map(() => noAction()), [panes.length, seed]);

  return (
    <section className="wind">
      <h2>The wind in the sky</h2>
      <p className="wind__note">
        Issues 278 and 282: on the skies without a storm, the wind could be seen in debris blown across the field and in
        thin clouds drifting slowly behind the land. Both follow the wind: with no wind there is no debris and the
        clouds stand still, and a change of the wind is followed in about a second and a half. The clouds drift at the
        speed of the cloud of a storm. No debris under the Stormy sky, where the rain shows the wind, and no clouds
        under the Stormy, Stars (a clear night), Black and Cavern skies. Only the look: from the seed and the clock, so
        every screen sees the same.
      </p>
      <div className="wind__controls">
        <Choice label="View" options={VIEWS} value={view} onChange={setView} />
        <Choice label="Sky" options={SKIES.map((id) => ({ id, name: SKY_NAMES[id] }))} value={sky} onChange={setSky} />
        <Choice label="Debris" options={named(DEBRIS_LOOKS)} value={debris} onChange={setDebris} />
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
          {DEBRIS_LOOKS.map((each) => (
            <li key={each.id}>
              <strong>Debris {title(each)}:</strong> {each.about}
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
