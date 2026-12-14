import React, { useEffect, useMemo, useState } from "react";

import { FieldState, Mountain, MOUNTAINS, PlayerInfo, TANK_TYPES } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { carve, DEFAULT_LAND, settle } from "../../shared/sim/terrain";
import Field, { noAction, StormTrial } from "../components/Field";
import { dirtColor, DIRT_COLORS } from "../components/Scenery";
import { showers } from "../components/storm";
import { wetness, WetLook } from "../components/wetGround";
import "./stormPreview.css";

type Look<T> = { id: T; letter: string; name: string; about: string };

/** The looks of the wet ground to choose from (issue 274). */
const LOOKS: Look<WetLook>[] = [
  { id: "none", letter: "0", name: "Now", about: "The ground stays dry, as now." },
  {
    id: "dark",
    letter: "A",
    name: "Dark",
    about: "The top pixel of the original of the dirt darkens, up to a little over a third darker when it is wettest."
  },
  {
    id: "sheen",
    letter: "B",
    name: "Dark with sheen",
    about:
      "As A, with a faint pale line of light along the middle of the wet band, a pixel of the screen thin: the gloss of wet dirt."
  },
  {
    id: "sky",
    letter: "C",
    name: "Sky in it",
    about: "The dark of the wet layer is tinted by the blue of the sky that it mirrors, with the sheen of B."
  },
  {
    id: "specks",
    letter: "D",
    name: "Blue specks",
    about:
      "Drops tint pixels of the original on the top of the dirt bluish here and there, and each speck fades slowly away: more of them in a heavier rain, fewer in a light one."
  },
  {
    id: "deep",
    letter: "E",
    name: "Specks that soak in",
    about: "As D, and some of the drops soak a pixel deeper, fainter under the speck."
  },
  {
    id: "soaked",
    letter: "F",
    name: "Specks on damp dirt",
    about: "As D, over a faint dark wet band that grows in the rain and dries after it, half as dark as A."
  },
  {
    id: "soak",
    letter: "G",
    name: "Soaked",
    about: "The wet band is darkest on the top and fades into the dirt under it, so it reads as soaked, not as a line."
  },
  {
    id: "glint",
    letter: "H",
    name: "Soaked, with puddles",
    about: "As G, and the light of the sky glints in puddles on flat spots and in the bottoms of craters."
  }
];

/** How deep the wet band is (A, B, C, F, G, H), in pixels of the original. */
const DEPTHS = [
  { id: "1", name: "1 pixel" },
  { id: "2", name: "2 pixels" },
  { id: "3", name: "3 pixels" }
] as const;

/** How strong the wet look is: how much darker, bluer and brighter than the faintest (the first trial). */
const STRENGTHS = [
  { id: "1", name: "Faint" },
  { id: "1.8", name: "Clear" },
  { id: "2.4", name: "Strong" }
] as const;

/** How many times the zoom view magnifies the field, and the field it magnifies: as large as on a laptop. */
const ZOOM = 4;
const ZOOMED_WIDTH = 1200;
const STRIP = { width: 560, height: 170 };

const RAINS: { id: StormTrial["rain"]; name: string }[] = [
  { id: "showers", name: "Random showers" },
  { id: "light", name: "Light" },
  { id: "medium", name: "Medium" },
  { id: "heavy", name: "Heavy" }
];

const VIEWS = [
  { id: "zoom", name: `Zoom ${ZOOM}×` },
  { id: "looks", name: "Side by side" },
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

/** The grounds to try the looks on: the six dirt colours of the original and the three scanned mountains. */
const COLOUR_NAMES = ["Pale", "Brown", "Green", "Dark green", "Clay", "Light green"];
const GROUNDS = [
  { id: "any", name: "Of the round" },
  ...DIRT_COLORS.map((colour, i) => ({ id: colour, name: COLOUR_NAMES[i] })),
  ...MOUNTAINS.map((mountain) => ({ id: mountain, name: mountain[0].toUpperCase() + mountain.slice(1) }))
];

/**
 * A field of four tanks under a storm, the game's own large field: the same land for a seed. A dirt colour is had
 * from the first seed from this one on that draws it, as the colour comes from the seed.
 */
function makeField(from: number, ground: string): FieldState {
  const mountain = (MOUNTAINS as readonly string[]).includes(ground) ? (ground as Mountain) : undefined;
  let seed = from;
  while (!mountain && ground !== "any" && dirtColor({ seed }) !== ground) seed++;
  return createField([0, 1, 2, 3], createRandom(seed), 0, "none", {}, "large", DEFAULT_LAND, {
    sky: "storm",
    ground: "earth",
    seed,
    ...(mountain ? { mountain } : {})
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

const title = (look: Look<WetLook>) => `${look.letter} · ${look.name}`;

/**
 * A strip of the field magnified: the field drawn as large as on a laptop (ZOOMED_WIDTH), and a part of it around the
 * top of the dirt at `spot` (a share of the width) shown ZOOM times larger, pixel for pixel, so that the wet layer
 * of a look can be seen and compared.
 */
function ZoomStrip({
  field,
  storm,
  action,
  spot,
  caption
}: {
  field: FieldState;
  storm: StormTrial;
  action: ReturnType<typeof noAction>;
  spot: number;
  caption: string;
}) {
  const width = ZOOMED_WIDTH;
  const height = Math.round((width * field.height) / field.width);
  const scale = width / field.width;
  const x = Math.min(field.width - 1, Math.max(0, Math.round(spot * field.width)));
  const top = field.terrain[x]?.[0] ?? field.height / 2;
  const [px, py] = [x * scale, Math.min(field.height, top) * scale];
  return (
    <figure className="storm__zoom">
      <figcaption>{caption}</figcaption>
      <div className="storm__strip" style={{ width: STRIP.width, height: STRIP.height }}>
        <div
          className="storm__zoomed"
          style={{
            width,
            height,
            left: STRIP.width / 2 - px,
            top: STRIP.height / 2 - py,
            transform: `scale(${ZOOM})`,
            transformOrigin: `${px}px ${py}px`
          }}
        >
          <Field field={field} players={PLAYERS} action={action} wind={field.wind} boxed storm={storm} />
        </div>
      </div>
    </figure>
  );
}

/**
 * A trial of the wet ground of a storm (issue 274): looks of a thin wet layer on the top of the dirt, on the game's
 * own field under the Stormy sky, side by side beside the dry ground of now, in showers or in one strength of rain,
 * with a way to stop the rain to see the ground dry and to blast craters to see the layer follow the dirt. Not linked
 * from anywhere.
 */
export default function StormPreview() {
  const [view, setView] = useState<View>("zoom");
  const [look, setLook] = useState<WetLook>("specks");
  const [rain, setRain] = useState<StormTrial["rain"]>("heavy");
  const [depth, setDepth] = useState<(typeof DEPTHS)[number]["id"]>("2");
  const [boost, setBoost] = useState<(typeof STRENGTHS)[number]["id"]>("1.8");
  const [dry, setDry] = useState(false);
  const [spot, setSpot] = useState(50);
  const [fast, setFast] = useState(false);
  const [dryFrom, setDryFrom] = useState<number | null>(null);
  const [full, setFull] = useState(false);
  const [wind, setWind] = useState(60);
  const [seed, setSeed] = useState(274);
  const [blasts, setBlasts] = useState(0);
  const [ground, setGround] = useState("any");
  const rate = useFrameRate();
  const pace = fast ? 10 : 1;

  const base = useMemo(() => makeField(seed, ground), [seed, ground]);
  // The seed of the round drawn, whose showers wet its ground
  const roundSeed = base.scenery?.seed ?? seed;
  // Craters blasted in the land, where the dirt above falls, as after a shot
  const field = useMemo(() => {
    const terrain = base.terrain.map((column) => [...column]);
    const random = createRandom(seed * 31 + 7);
    for (let blast = 0; blast < blasts; blast++) {
      const x = Math.floor((0.1 + 0.8 * random()) * base.width);
      const y = terrain[x]?.[0] ?? base.height;
      carve(terrain, x, Math.round(y + 10 + random() * 30), 30 + Math.floor(random() * 30));
    }
    settle(terrain, base.height);
    return { ...base, terrain, wind };
  }, [base, blasts, wind, seed]);

  // A new choice of the rain or its pace starts it again
  useEffect(() => setDryFrom(null), [rain, pace]);

  // Shown dry, every look is the dry ground of now: the same spot before and after
  const trial = (wet: WetLook): StormTrial => ({
    wet: dry ? "none" : wet,
    rain,
    dryFrom,
    pace,
    depth: Number(depth),
    strength: Number(boost)
  });
  const panes =
    view === "together"
      ? [{ title: title(LOOKS.find((each) => each.id === look)!), storm: trial(look) }]
      : LOOKS.map((each) => ({ title: title(each), storm: trial(each.id) }));
  const actions = useMemo(() => panes.map(() => noAction()), [panes.length, seed]);

  // How wet the ground is and how it rains, read four times a second
  const [now, setNow] = useState({ wet: 0, level: 0, strength: 0 });
  useEffect(() => {
    const read = () => {
      const time = Date.now() * pace;
      const base = showers(roundSeed);
      const at = (t: number) =>
        dryFrom !== null && t >= dryFrom
          ? { level: 0, strength: 0 }
          : rain === "showers"
            ? base(t)
            : { level: 1, strength: { light: 0, medium: 1, heavy: 2 }[rain] };
      setNow({ wet: wetness(at, time), ...at(time) });
    };
    read();
    const timer = window.setInterval(read, 250);
    return () => window.clearInterval(timer);
  }, [roundSeed, pace, rain, dryFrom]);

  const strength = now.strength < 0.5 ? "light" : now.strength < 1.5 ? "medium" : "heavy";

  return (
    <section className="storm">
      <h2>The wet ground</h2>
      <p className="storm__note">
        Issue 274: in the rain the top of the dirt gets a thin wet layer, a pixel of the original deep. It gets wet in a
        shower in about ten seconds, is wetter in a heavier rain, and dries in about a minute or two after it. It
        follows the dirt as it changes. Only the look: nothing in the simulation changes. How wet it is comes from the
        showers of the round and the clock, so every screen sees the same. The zoom view shows a part of the field{" "}
        {ZOOM} times larger, pixel for pixel, for each look; the page opens in heavy rain, with the ground already wet.
      </p>
      <div className="storm__controls">
        <Choice label="View" options={VIEWS} value={view} onChange={setView} />
        <Choice
          label="Look"
          options={LOOKS.map((each) => ({ id: each.id, name: `${each.letter} ${each.name}` }))}
          value={look}
          onChange={setLook}
        />
        <Choice label="Rain" options={RAINS} value={rain} onChange={setRain} />
        <Choice label="Depth" options={DEPTHS} value={depth} onChange={setDepth} />
        <Choice label="Strength" options={STRENGTHS} value={boost} onChange={setBoost} />
        <Choice
          label="Ground"
          options={GROUNDS}
          value={ground}
          onChange={(chosen) => {
            setBlasts(0);
            setGround(chosen);
          }}
        />
        <div className="storm__choice">
          <button
            type="button"
            className={dry ? "storm__button storm__button--on" : "storm__button"}
            aria-pressed={dry}
            onClick={() => setDry(!dry)}
          >
            {dry ? "Showing it dry: show it wet" : "Show it dry (before)"}
          </button>
          <button
            type="button"
            className="storm__button"
            onClick={() => setDryFrom(dryFrom === null ? Date.now() * pace : null)}
          >
            {dryFrom === null ? "Stop the rain" : "Rain again"}
          </button>
          <button type="button" className="storm__button" onClick={() => setBlasts((n) => n + 1)}>
            Blast a crater
          </button>
          <button
            type="button"
            className="storm__button"
            onClick={() => {
              setBlasts(0);
              setSeed((n) => n + 1);
            }}
          >
            Another round
          </button>
          <button type="button" className="storm__button" onClick={() => setFull(true)}>
            Whole window
          </button>
          <label className="storm__check">
            <input type="checkbox" checked={fast} onChange={(event) => setFast(event.target.checked)} /> Weather ten
            times faster
          </label>
        </div>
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
          <label className="storm__wind">
            Zoomed at {spot} % of the width
            <input
              type="range"
              min={2}
              max={98}
              value={spot}
              aria-label="Where to zoom"
              onChange={(event) => setSpot(Number(event.target.value))}
            />
          </label>
        </div>
        <div className="storm__choice">
          <span className="storm__shower" role="status">
            {now.level > 0 ? `Raining, ${strength}, ${Math.round(now.level * 100)} %` : "Dry"}; the ground is{" "}
            {Math.round(now.wet * 100)} % wet
          </span>
          <span className="storm__rate" role="status">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
        </div>
      </div>
      <ul className="storm__about">
        {LOOKS.map((each) => (
          <li key={each.id}>
            <strong>{title(each)}:</strong> {each.about}
          </li>
        ))}
        <li>
          <strong>Ground:</strong> each of the six dirt colours of the original and the three scanned mountains, to see
          how each look reads on light and dark dirt.
        </li>
      </ul>
      {full && (
        <>
          {/* The chosen look over the whole window, as a game draws it, to see it large and measure its frame rate */}
          <Field field={field} players={PLAYERS} action={actions[0]} wind={wind} storm={trial(look)} />
          <button type="button" className="storm__button storm__back" onClick={() => setFull(false)}>
            Back
          </button>
          <span className="storm__rate storm__rate--full">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
        </>
      )}
      {view === "zoom" ? (
        <div className="storm__strips">
          {panes.map((pane, i) => (
            <ZoomStrip
              key={pane.title}
              field={field}
              storm={pane.storm}
              action={actions[i]}
              spot={spot / 100}
              caption={pane.title}
            />
          ))}
        </div>
      ) : (
        <div className={`storm__panes storm__panes--${panes.length}`}>
          {panes.map((pane, i) => (
            <figure key={pane.title} className="storm__pane">
              <figcaption>{pane.title}</figcaption>
              <Field field={field} players={PLAYERS} action={actions[i]} wind={wind} boxed storm={pane.storm} />
            </figure>
          ))}
        </div>
      )}
    </section>
  );
}
