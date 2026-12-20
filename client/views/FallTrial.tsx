import React, { useCallback, useEffect, useState } from "react";

import { LAND_FORMS, LandForm, Sky, SKIES } from "../../shared/protocol";
import { Demo, playScene, Scene, Step } from "../arsenal/demo";
import Field from "../components/Field";
import { FALL_LOOK, FALL_LOOKS } from "../components/fallDust";
import { useFieldView } from "../hooks/useFieldView";
import "./fallTrial.css";

const SKY_NAMES: Record<Sky, string> = {
  plain: "Day",
  storm: "Stormy",
  stars: "Night",
  shaded: "Shaded",
  sunset: "Sunset",
  cavern: "Cavern",
  black: "Black"
};
const SIZES = [
  { id: "upright", name: "Phone upright" },
  { id: "sideways", name: "Phone sideways" },
  { id: "big", name: "Big screen" }
] as const;
type SizeId = (typeof SIZES)[number]["id"];
/** A land form of the game, or a scanned mountain of the round's seed. */
type Land = LandForm | "mountain";
const LANDS: { id: Land; name: string }[] = [
  ...LAND_FORMS.map((form) => ({ id: form, name: form[0].toUpperCase() + form.slice(1) })),
  { id: "mountain", name: "A mountain" }
];

/** What can be fired, by its key: each a little scene of the real game. */
const SHOTS: { key: string; name: string; steps: Step[]; suspend?: number }[] = [
  // Short, into the slope of the hill between, where it leaves dirt over its hole
  { key: "1", name: "Missile into a slope", steps: [{ by: "you", fire: "missile", off: 0.8 }] },
  { key: "2", name: "Baby Nuke", steps: [{ by: "you", fire: "baby-nuke", off: 0.7 }] },
  { key: "3", name: "Nuke", steps: [{ by: "you", fire: "nuke", off: 0.65 }] },
  { key: "4", name: "MIRV", steps: [{ by: "you", fire: "mirv", angle: 70 }] },
  // With Suspend Dirt at half some dirt stays up, and comes down with a later explosion that lets it fall
  {
    key: "5",
    name: "Suspend Dirt: hanging dirt comes down later",
    steps: [
      { by: "you", fire: "missile", off: 0.8 },
      { by: "them", fire: "missile", off: 0.8 },
      { by: "you", fire: "missile", off: 0.9 },
      { by: "them", fire: "missile", off: 0.9 }
    ],
    suspend: 50
  },
  // The Earth Disrupter raises its own dust everywhere as its pulse runs: no more is added where the dirt lands
  {
    key: "6",
    name: "Hanging dirt, then a Disrupter",
    steps: [
      { by: "you", fire: "missile", off: 0.8 },
      { by: "them", fire: "heavy-riot-bomb", off: 0.6 },
      { by: "you", fire: "earth-disrupter", angle: 90, power: 300 }
    ],
    suspend: 100
  },
  // The dirt over the tunnels of a digger raises its own dust (issue 489), and only that which falls further away this
  { key: "7", name: "Digger", steps: [{ by: "you", fire: "digger", off: 0.8 }] },
  { key: "8", name: "Heavy Riot Bomb", steps: [{ by: "you", fire: "heavy-riot-bomb", off: 0.85 }] }
];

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
    <div className="fall-trial__choice" role="group" aria-label={label}>
      <span className="fall-trial__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className="fall-trial__button"
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.name}
        </button>
      ))}
    </div>
  );
}

/** The scene of a shot on a land and sky. */
function sceneOf(shot: (typeof SHOTS)[number], land: Land, sky: Sky, seed: number): Scene {
  return {
    steps: shot.steps,
    seed,
    ...(land === "mountain" ? {} : { form: land }),
    settings: {
      sky,
      fieldSize: "medium",
      scannedMountains: land === "mountain" ? 100 : 0,
      ...(shot.suspend ? { suspendDirt: shot.suspend } : {})
    }
  };
}

/**
 * A trial of the dust where falling dirt lands (issue 455): the same little round of the real game drawn with each
 * look side by side, "0 · Now" as it is without. Not linked from anywhere.
 */
export default function FallTrial() {
  const [sky, setSky] = useState<Sky>("plain");
  const [land, setLand] = useState<Land>("classic");
  const [size, setSize] = useState<SizeId>("sideways");
  const [seed, setSeed] = useState(455);
  const [shot, setShot] = useState(SHOTS[0]);
  const [run, setRun] = useState(0);
  // The scene that plays, and its number: each is drawn by fields of its own
  const [demo, setDemo] = useState<{ demo: Demo; id: number } | null>(null);

  const fire = useCallback((next: (typeof SHOTS)[number]) => {
    setShot(next);
    setRun((value) => value + 1);
  }, []);

  useEffect(() => {
    const started = playScene(sceneOf(shot, land, sky, seed), () => {});
    setDemo((last) => ({ demo: started, id: (last?.id ?? 0) + 1 }));
    return () => {
      started.close();
      setDemo(null);
    };
  }, [shot, land, sky, seed, run]);

  // The fields listen once all of them are there: what happened before is told to all of them at once
  useEffect(() => demo?.demo.start(), [demo]);

  // The number keys fire, R or the space bar fires the same again
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const found = SHOTS.find((one) => one.key === event.key);
      if (found) fire(found);
      else if (event.key === "r" || event.key === "R" || event.key === " ") {
        event.preventDefault();
        setRun((value) => value + 1);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [fire]);

  return (
    <section className="view fall-trial">
      <h2>Where falling dirt lands</h2>
      <p className="fall-trial__note">
        A trial page: what should be seen where the dirt that hangs after an explosion comes down? Each pane plays the
        same little round of the real game, drawn with another look; &ldquo;0 · Now&rdquo; is as it is, with nothing.
        Press 1 to 8 to fire, R or the space bar to fire the same again. The Earth Disrupter and the diggers raise dust
        of their own where the dirt falls, which is not doubled. With less motion asked for, only a faint haze that
        thins.
      </p>
      <div className="fall-trial__controls">
        <div className="fall-trial__choice" role="group" aria-label="Fire">
          <span className="fall-trial__label">Fire</span>
          {SHOTS.map((one) => (
            <button
              key={one.key}
              type="button"
              className="fall-trial__button"
              aria-pressed={one === shot}
              onClick={() => fire(one)}
            >
              {one.key} · {one.name}
            </button>
          ))}
        </div>
        <Choice label="Sky" options={SKIES.map((id) => ({ id, name: SKY_NAMES[id] }))} value={sky} onChange={setSky} />
        <Choice label="Land" options={LANDS} value={land} onChange={setLand} />
        <Choice label="Size" options={SIZES} value={size} onChange={setSize} />
        <div className="fall-trial__choice">
          <button type="button" className="fall-trial__button" onClick={() => setSeed((n) => n + 1)}>
            Another land
          </button>
        </div>
      </div>
      <div className={`fall-trial__panes fall-trial__panes--${size}`}>
        {FALL_LOOKS.map(({ name }, index) => (
          <figure key={name} className="fall-trial__pane">
            <figcaption>
              {name}
              {index === FALL_LOOK && <span className="fall-trial__about"> · in the game</span>}
            </figcaption>
            <div className="fall-trial__window">
              {demo && <PaneField key={demo.id} demo={demo.demo} look={index} />}
            </div>
          </figure>
        ))}
      </div>
    </section>
  );
}

/** The field of a pane, as the scene plays it. */
function PaneField({ demo, look }: { demo: Demo; look: number }) {
  const { state, field, action } = useFieldView(demo.api, demo.room);
  if (!state || state.phase !== "playing" || !field) return <div className="fall-trial__still" />;
  return (
    <Field
      boxed
      field={field}
      players={state.players}
      action={action}
      wind={state.wind}
      walls={state.walls}
      fallLook={look}
    />
  );
}
