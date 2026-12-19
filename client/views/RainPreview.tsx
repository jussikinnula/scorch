import React, { useEffect, useMemo, useRef, useState } from "react";

import { FieldState, PlayerInfo, Sky, TANK_TYPES } from "../../shared/protocol";
import { createField, TANK_WIDTHS } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import Field, { noAction } from "../components/Field";
import { BowLook, BowPlace, bowGeometry } from "../components/rainbow";
import { passAt, passOf, PASS_SLOT, RainTrial, RainWeather, RAIN_SKIES } from "../components/rainCloud";
import { hasSun } from "../components/Scenery";
import { driftSpeed } from "../components/storm";
import { hash } from "../components/stormCloud";
import "./rainPreview.css";

type Look<T extends string> = { id: T; letter: string; name: string; about: string };

/** The looks of the rainbow to choose from (issue 388). */
const BOWS: Look<BowLook>[] = [
  {
    id: "pale",
    letter: "A",
    name: "Pale",
    about: "Wide, soft colours that add little light: a faint bow in a bright sky."
  },
  {
    id: "natural",
    letter: "B",
    name: "Natural",
    about: "As in most photographs: clear colours melting into each other, a faint second bow and a darker band."
  },
  {
    id: "vivid",
    letter: "C",
    name: "Vivid",
    about: "Narrower and brighter, as a bow in front of a very dark cloud with the sun low behind."
  },
  {
    id: "broad",
    letter: "D",
    name: "Broad",
    about:
      "The colours spread further apart than water spreads them, so that the bow is easier to see on a small screen."
  }
];
const PLACES: Look<BowPlace>[] = [
  {
    id: "rain",
    letter: "A",
    name: "In the rain",
    about:
      "Only where the veil of rain is: a piece of the bow that the cloud carries across it, as in a passing shower."
  },
  {
    id: "arc",
    letter: "B",
    name: "Whole arc",
    about: "The whole arc is seen, faintly, and it is strongest where the rain is: as if rain fell further away too."
  }
];
const COMPARE = [
  { id: "bows", name: "Looks of the bow" },
  { id: "places", name: "Where it is seen" },
  { id: "all", name: "The chosen one beside now" }
] as const;
type Compare = (typeof COMPARE)[number]["id"];

const SKIES: { id: Sky; name: string }[] = [
  { id: "plain", name: "Plain" },
  { id: "shaded", name: "Shaded" },
  { id: "sunset", name: "Sunset without the sun" }
];
const WINDS = [
  { id: "4", name: "Calm (4)" },
  { id: "25", name: "Usual (25)" },
  { id: "-80", name: "Strong (80)" }
] as const;
type Wind = (typeof WINDS)[number]["id"];
const SHOWN = [
  { id: "whole", name: "A whole cloud in 30 s" },
  { id: "game", name: "At the pace of the game" },
  { id: "on", name: "The bow all the time" }
] as const;
type Shown = (typeof SHOWN)[number]["id"];
const SIZES = [
  { id: "wide", name: "Wide" },
  { id: "phone", name: "Phone, 390 px" }
] as const;
type Size = (typeof SIZES)[number]["id"];
const CLOUD_SHARES = [
  { id: "0.2", name: "One round in five" },
  { id: "0.33", name: "One in three" },
  { id: "0.5", name: "Half of the rounds" }
] as const;
type CloudShare = (typeof CLOUD_SHARES)[number]["id"];
const BOW_SHARES = [
  { id: "0.33", name: "A third of the clouds" },
  { id: "0.5", name: "Half of them" },
  { id: "0.67", name: "Two in three" }
] as const;
type BowShare = (typeof BOW_SHARES)[number]["id"];

const PLAYERS: PlayerInfo[] = ["Ann", "Bo", "Cy", "Di", "Ed", "Flo", "Gus"].map((name, id) => ({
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

/** The game's own large field with seven tanks on it, on a sky, from a seed: a Sunset from one without its sun. */
function makeField(sky: Sky, from: number): FieldState {
  let seed = from;
  while (sky === "sunset" && hasSun(seed)) seed++;
  const widths = Object.fromEntries(PLAYERS.map(({ id, tank }) => [id, TANK_WIDTHS[tank]]));
  const scenery = { sky, ground: "grass" as const, seed };
  const ids = PLAYERS.map(({ id }) => id);
  return createField(ids, createRandom(seed), 0, "none", widths, "large", DEFAULT_LAND, scenery);
}

/** A cloud of the page: how long it is in the game, and how many seconds pass between it and the next. */
const LONG = 105;
const BETWEEN = 8;
const PACES: Record<Shown, number> = { whole: LONG / 30, game: 1, on: 1 };

/** The frames a second and the longest frame of the last second. */
function FrameRate() {
  const [rate, setRate] = useState({ fps: 0, worst: 0 });
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let shown = last;
    let times: number[] = [];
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
  return (
    <span className="rain__rate">
      {rate.fps} frames a second, longest frame {rate.worst} ms
    </span>
  );
}

function Choice<T extends string>({
  label,
  options,
  value,
  onChange
}: {
  label: string;
  options: readonly { id: T; name: string; letter?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="rain__choice" role="group" aria-label={label}>
      <span className="rain__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === value ? "rain__button rain__button--on" : "rain__button"}
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.letter ? `${option.letter} · ${option.name}` : option.name}
        </button>
      ))}
    </div>
  );
}

/** How often: ten rounds of five minutes on a day sky, each from a seed of its own, as the game would draw them. */
function Rounds({ clouds, bows }: { clouds: CloudShare; bows: BowShare }) {
  const minutes = 5;
  const rounds = Array.from({ length: 10 }, (_, round) => {
    const seed = Math.floor(hash(round, 388) * 2 ** 32);
    if (hash(seed, 0, 3880) >= Number(clouds)) return [];
    const from = Math.floor(hash(seed, 1, 3880) * 1000) * 60;
    const first = Math.floor(from / PASS_SLOT) - 1;
    return Array.from({ length: Math.ceil((minutes * 60) / PASS_SLOT) + 2 }, (_, n) =>
      passOf(seed, first + n, Number(bows))
    )
      .flatMap((pass) => (pass ? [{ ...pass, begins: pass.begins - from }] : []))
      .filter(({ begins, long }) => begins + long > 0 && begins < minutes * 60);
  });
  return (
    <div className="rain__rounds" aria-label="When the rain cloud comes in ten rounds of five minutes">
      {rounds.map((passes, round) => (
        <React.Fragment key={round}>
          <span>Round {round + 1}</span>
          <div className="rain__round">
            {passes.map(({ begins, long, bow }) => {
              const [from, to] = [Math.max(0, begins), Math.min(minutes * 60, begins + long)];
              return (
                <span
                  key={begins}
                  className={bow ? "rain__pass rain__pass--bow" : "rain__pass"}
                  title={bow ? "A cloud with a rainbow" : "A cloud"}
                  style={{ left: `${from / minutes / 0.6}%`, width: `${(to - from) / minutes / 0.6}%` }}
                />
              );
            })}
          </div>
        </React.Fragment>
      ))}
    </div>
  );
}

const titleOf = (looks: readonly Look<string>[], id: string) => {
  const look = looks.find((each) => each.id === id)!;
  return `${look.letter} · ${look.name}`;
};

/**
 * A trial of the small rain cloud and its rainbow on a day sky (issue 388): the looks of the bow and where it is seen,
 * each beside the others and beside how the sky is now, and how often the cloud would come. Not linked from anywhere.
 */
export default function RainPreview() {
  const [compare, setCompare] = useState<Compare>("bows");
  const [bow, setBow] = useState<BowLook>("natural");
  const [place, setPlace] = useState<BowPlace>("rain");
  const [sky, setSky] = useState<Sky>("plain");
  const [wind, setWind] = useState<Wind>("25");
  const [shown, setShown] = useState<Shown>("whole");
  const [size, setSize] = useState<Size>("wide");
  const [clouds, setClouds] = useState<CloudShare>("0.2");
  const [bows, setBows] = useState<BowShare>("0.5");
  const [soft, setSoft] = useState(false);
  const [full, setFull] = useState(false);
  const [seed, setSeed] = useState(388);
  const [again, setAgain] = useState(0);
  const blowing = Number(wind);
  const field = useMemo(() => makeField(sky, seed), [sky, seed]);
  const action = useMemo(noAction, []);
  const began = useRef(performance.now());
  useEffect(() => {
    began.current = performance.now();
  }, [shown, again, seed, sky]);

  const panes = useMemo(() => {
    // The cloud comes over the bow, a little to the side of its middle, where the drifting clouds are when it begins
    const { width } = field;
    const at = Date.now();
    const drifted = hash(field.scenery!.seed, 0, 41) * width + (driftSpeed(field, blowing, soft) * at) / 1000;
    const middle = bowGeometry(field.scenery!.seed, sky, field).x + width * 0.12;
    const x = ((((middle - drifted) / width) % 1) + 1) % 1;
    const pace = PACES[shown];
    const weather = (): RainWeather => {
      if (shown === "on") return { cloud: 1, rain: 1, bow: 1, x, shape: seed };
      const into = (((performance.now() - began.current) / 1000) * pace) % (LONG + BETWEEN);
      return { ...passAt(into, LONG, true), x, shape: seed };
    };
    const trialOf = (look: BowLook, where: BowPlace): RainTrial => ({ look, place: where, weather });
    const before = { title: "0 · Now", rain: { look: bow, place, weather: () => ({ ...weather(), cloud: 0 }) } };
    if (compare === "bows")
      return BOWS.map(({ id }) => ({ title: `Bow ${titleOf(BOWS, id)}`, rain: trialOf(id, place) }));
    if (compare === "places")
      return PLACES.map(({ id }) => ({ title: `Seen ${titleOf(PLACES, id)}`, rain: trialOf(bow, id) }));
    return [before, { title: `Bow ${titleOf(BOWS, bow)}, seen ${titleOf(PLACES, place)}`, rain: trialOf(bow, place) }];
    // A new page of panes when what they show changes; the weather reads the clock itself
  }, [compare, bow, place, shown, field, sky, blowing, soft, seed]);

  const chosen = panes.find((pane) => !pane.title.startsWith("0")) ?? panes[0];
  const looks = (
    <>
      <Choice label="Bow" options={BOWS} value={bow} onChange={setBow} />
      <Choice label="Seen" options={PLACES} value={place} onChange={setPlace} />
    </>
  );
  const playing = (
    <>
      <Choice label="Sky" options={SKIES} value={sky} onChange={setSky} />
      <Choice label="Wind" options={WINDS} value={wind} onChange={setWind} />
      <Choice label="Weather" options={SHOWN} value={shown} onChange={setShown} />
    </>
  );
  const restart = (
    <>
      <button type="button" className="rain__button" onClick={() => setAgain((n) => n + 1)}>
        Again
      </button>
      <button type="button" className="rain__button" onClick={() => setSeed((n) => n + 1)}>
        Another round
      </button>
    </>
  );
  const calmer = (
    <label className="rain__check">
      <input type="checkbox" checked={soft} onChange={(event) => setSoft(event.target.checked)} /> Reduced motion
    </label>
  );
  return (
    <section className="rain">
      <h2>A rain cloud and a rainbow</h2>
      <p className="rain__note">
        Issue 388. A trial page: nothing of this is in the game yet. On a day sky, in some rounds, a small dark cloud
        forms, drifts with the wind, rains and goes; some of the clouds bring a rainbow. The bow is worked out from how
        drops of water bend each colour of the sunlight, and stands opposite the sun, behind the land. Compare it with
        photographs, for example those on{" "}
        <a href="https://commons.wikimedia.org/wiki/Category:Rainbows" target="_blank" rel="noreferrer">
          Wikimedia Commons
        </a>
        .
      </p>
      <div className="rain__controls">
        <Choice label="Compare" options={COMPARE} value={compare} onChange={setCompare} />
        {looks}
        {playing}
        <Choice label="Size" options={SIZES} value={size} onChange={setSize} />
        <div className="rain__choice">
          {restart}
          <button type="button" className="rain__button" onClick={() => setFull(true)}>
            The whole window
          </button>
          {calmer}
          <FrameRate />
        </div>
      </div>
      {full && (
        <>
          <Field
            key={`${seed} ${sky}`}
            field={field}
            players={PLAYERS}
            action={action}
            wind={blowing}
            trial={{ rain: chosen.rain, soft }}
          />
          <div className="rain__over">
            <details>
              <summary>Choices</summary>
              {looks}
              {playing}
            </details>
            <div className="rain__choice">
              <button type="button" className="rain__button" onClick={() => setFull(false)}>
                Back
              </button>
              <span className="rain__label">{chosen.title}</span>
              {restart}
              {calmer}
              <FrameRate />
            </div>
          </div>
        </>
      )}
      {!full && (
        <div className={size === "phone" ? "rain__panes rain__panes--phone" : "rain__panes"}>
          {panes.map((pane) => (
            <figure
              key={pane.title}
              className="rain__pane"
              style={{ "--shape": `${field.width} / ${field.height}` } as React.CSSProperties}
            >
              <figcaption>{pane.title}</figcaption>
              <Field
                key={`${seed} ${sky}`}
                field={field}
                players={PLAYERS}
                action={action}
                wind={blowing}
                boxed
                trial={{ rain: pane.rain, soft }}
              />
            </figure>
          ))}
        </div>
      )}
      <ul className="rain__about">
        {[
          { name: "Bow", looks: BOWS },
          { name: "Seen", looks: PLACES }
        ].flatMap(({ name, looks }) =>
          (looks as readonly Look<string>[]).map((look) => (
            <li key={name + look.id}>
              <strong>{`${name} ${look.letter} · ${look.name}:`}</strong> {look.about}
            </li>
          ))
        )}
        <li>
          <strong>Skies:</strong> {RAIN_SKIES.length} skies, chosen with &quot;Sky&quot;: Plain, Shaded, and a Sunset
          only when its sun is not seen, as the bow is opposite the sun. At sunset the bow is red and orange, and nearly
          half a circle.
        </li>
        <li>
          <strong>The ground</strong> stays dry where the cloud passes: the wet dirt of the storm could be added later.
        </li>
      </ul>
      <h3>How often</h3>
      <p className="rain__note">
        Ten rounds of five minutes on a day sky. Grey is a rain cloud, coloured one that brings a rainbow. A cloud is
        seen for one and a half to two minutes, the bow for about a minute of it.
      </p>
      <Choice label="A cloud in" options={CLOUD_SHARES} value={clouds} onChange={setClouds} />
      <Choice label="A bow in" options={BOW_SHARES} value={bows} onChange={setBows} />
      <Rounds clouds={clouds} bows={bows} />
    </section>
  );
}
