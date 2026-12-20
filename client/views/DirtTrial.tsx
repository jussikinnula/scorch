import React, { useCallback, useEffect, useState } from "react";

import { LAND_FORMS, LandForm, Sky, SKIES } from "../../shared/protocol";
import { DIG_MEASURED, DIG_TIME, DIG_TIMES } from "../../shared/sim/shots";
import { findWeapon } from "../../shared/weapons";
import { Demo, playScene, Scene, Step } from "../arsenal/demo";
import Field from "../components/Field";
import { BALL_LOOKS, DIGGER_LOOKS, DIRT_LOOK, DirtLook, DISRUPTER_LOOKS } from "../components/dirtWeapons";
import { useFieldView } from "../hooks/useFieldView";
import "./dirtTrial.css";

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

/** How long a digger digs: the times to choose from, and that of the fast machine that SCORCH had, to compare. */
const DIGGING = [DIG_MEASURED, ...DIG_TIMES].map((time) => ({
  id: String(time),
  name: `${time} s${time === DIG_MEASURED ? ", as before" : ""}${time === DIG_TIME ? " · in the game" : ""}`
}));

type Group = keyof DirtLook;
const GROUPS: { id: Group; name: string; looks: readonly { name: string }[] }[] = [
  { id: "digger", name: "Diggers (456)", looks: DIGGER_LOOKS },
  { id: "disrupter", name: "Earth Disrupter (457)", looks: DISRUPTER_LOOKS },
  { id: "ball", name: "Dirt balls (458)", looks: BALL_LOOKS }
];

/** What can be fired, by its key: each a little scene of the real game. */
const SHOTS: { key: string; id: string; name: string; group: Group; steps: Step[]; suspend?: boolean }[] = [
  // A digger that hits the tank fizzles: it is aimed a little short
  {
    key: "1",
    id: "baby-digger",
    name: "Baby Digger",
    group: "digger",
    steps: [{ by: "you", fire: "baby-digger", off: 0.8 }]
  },
  { key: "2", id: "digger", name: "Digger", group: "digger", steps: [{ by: "you", fire: "digger", off: 0.8 }] },
  {
    key: "3",
    id: "heavy-digger",
    name: "Heavy Digger",
    group: "digger",
    steps: [{ by: "you", fire: "heavy-digger", off: 0.8 }]
  },
  // A sandhog is aimed short too, so that its charges do not reach the target
  {
    key: "S",
    id: "sandhog",
    name: "Sandhog",
    group: "digger",
    steps: [{ by: "you", fire: "sandhog", off: 0.8 }]
  },
  {
    key: "H",
    id: "heavy-sandhog",
    name: "Heavy Sandhog",
    group: "digger",
    steps: [{ by: "you", fire: "heavy-sandhog", off: 0.8 }]
  },
  // With Suspend Dirt the dirt over the tunnels stays up until the Earth Disrupter brings it down
  {
    key: "D",
    id: "digger",
    name: "Digger, its dirt hanging, then a Disrupter",
    group: "digger",
    steps: [
      { by: "you", fire: "digger", off: 0.8 },
      { by: "you", fire: "earth-disrupter", angle: 90, power: 300 }
    ],
    suspend: true
  },
  {
    key: "4",
    id: "earth-disrupter",
    name: "Disrupter over hanging dirt",
    group: "disrupter",
    // A Missile and a Heavy Riot Bomb leave dirt hanging, which the Earth Disrupter brings down
    steps: [
      { by: "you", fire: "missile" },
      { by: "them", fire: "heavy-riot-bomb", off: 0.6 },
      { by: "you", fire: "earth-disrupter", angle: 90, power: 300 }
    ],
    suspend: true
  },
  {
    key: "5",
    id: "earth-disrupter",
    name: "Disrupter alone",
    group: "disrupter",
    steps: [{ by: "you", fire: "earth-disrupter", angle: 90, power: 300 }]
  },
  // The balls go up steeply, over the hills between, and land on the target, where the splash is in the open
  {
    key: "6",
    id: "dirt-clod",
    name: "Dirt Clod",
    group: "ball",
    steps: [{ by: "you", fire: "dirt-clod", angle: 65, off: 0.97 }]
  },
  {
    key: "7",
    id: "dirt-ball",
    name: "Dirt Ball",
    group: "ball",
    steps: [{ by: "you", fire: "dirt-ball", angle: 65, off: 0.97 }]
  },
  {
    key: "8",
    id: "ton-of-dirt",
    name: "Ton of Dirt",
    group: "ball",
    steps: [{ by: "you", fire: "ton-of-dirt", angle: 65, off: 0.97 }]
  },
  {
    key: "9",
    id: "riot-bomb",
    name: "Riot Bomb, to compare",
    group: "ball",
    steps: [{ by: "you", fire: "riot-bomb", off: 0.85 }]
  }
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
    <div className="dirt-trial__choice" role="group" aria-label={label}>
      <span className="dirt-trial__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className="dirt-trial__button"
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
function sceneOf(shot: (typeof SHOTS)[number], land: Land, sky: Sky, seed: number, digTime: number): Scene {
  return {
    steps: shot.steps,
    seed,
    digTime,
    ...(land === "mountain" ? {} : { form: land }),
    settings: {
      sky,
      fieldSize: "medium",
      scannedMountains: land === "mountain" ? 100 : 0,
      ...(shot.suspend ? { suspendDirt: 100 } : {})
    }
  };
}

/**
 * A trial of the look of the dirt weapons (issues 456, 457 and 458): the same little round of the real game drawn
 * with each look side by side, "0 · Now" as it was, for each group to be chosen. Not linked from anywhere.
 */
export default function DirtTrial() {
  const [sky, setSky] = useState<Sky>("plain");
  const [land, setLand] = useState<Land>("classic");
  const [size, setSize] = useState<SizeId>("sideways");
  const [seed, setSeed] = useState(456);
  const [digging, setDigging] = useState(String(DIG_TIME));
  const [shot, setShot] = useState(SHOTS[2]);
  const [run, setRun] = useState(0);
  // The scene that plays, and its number: each is drawn by fields of its own
  const [demo, setDemo] = useState<{ demo: Demo; id: number } | null>(null);

  const fire = useCallback((next: (typeof SHOTS)[number]) => {
    setShot(next);
    setRun((value) => value + 1);
  }, []);

  useEffect(() => {
    const started = playScene(sceneOf(shot, land, sky, seed, Number(digging)), () => {});
    setDemo((last) => ({ demo: started, id: (last?.id ?? 0) + 1 }));
    return () => {
      started.close();
      setDemo(null);
    };
  }, [shot, land, sky, seed, digging, run]);

  // The fields listen once all of them are there: what happened before is told to all of them at once
  useEffect(() => demo?.demo.start(), [demo]);

  // The number keys fire, R or the space bar fires the same again
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const found = SHOTS.find((one) => one.key === event.key.toUpperCase());
      if (found) fire(found);
      else if (event.key === "r" || event.key === "R" || event.key === " ") {
        event.preventDefault();
        setRun((value) => value + 1);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [fire]);

  const group = GROUPS.find(({ id }) => id === shot.group)!;
  return (
    <section className="view dirt-trial">
      <h2>The dirt weapons</h2>
      <p className="dirt-trial__note">
        A trial page: how should the diggers, the Earth Disrupter and the balls of dirt look? Each pane plays the same
        little round of the real game, drawn with another look; &ldquo;0 · Now&rdquo; is as it was. Press 1 to 9 to
        fire, S and H for the sandhogs, D for a Digger whose dirt stays up until a Disrupter brings it down, R or the
        space bar to fire the same again. A look is chosen for each group, and how long the diggers and the sandhogs
        dig: the dust of a digger or a sandhog comes when the dirt over its tunnels falls. With less motion asked for,
        no dirt flies and nothing shakes or runs.
      </p>
      <div className="dirt-trial__controls">
        <div className="dirt-trial__choice" role="group" aria-label="Fire">
          <span className="dirt-trial__label">Fire</span>
          {SHOTS.map((one) => (
            <button
              key={one.key}
              type="button"
              className="dirt-trial__button"
              aria-pressed={one === shot}
              onClick={() => fire(one)}
            >
              {one.key} · {one.name}
            </button>
          ))}
        </div>
        <Choice label="Digging" options={DIGGING} value={digging} onChange={setDigging} />
        <Choice label="Sky" options={SKIES.map((id) => ({ id, name: SKY_NAMES[id] }))} value={sky} onChange={setSky} />
        <Choice label="Land" options={LANDS} value={land} onChange={setLand} />
        <Choice label="Size" options={SIZES} value={size} onChange={setSize} />
        <div className="dirt-trial__choice">
          <button type="button" className="dirt-trial__button" onClick={() => setSeed((n) => n + 1)}>
            Another land
          </button>
        </div>
      </div>
      <div className={`dirt-trial__panes dirt-trial__panes--${size}`}>
        {group.looks.map(({ name }, index) => (
          <figure key={name} className="dirt-trial__pane">
            <figcaption>
              {name}
              {findWeapon(shot.id) && index === DIRT_LOOK[group.id] && (
                <span className="dirt-trial__about"> · in the game</span>
              )}
            </figcaption>
            <div className="dirt-trial__window">
              {demo && <PaneField key={demo.id} demo={demo.demo} look={{ ...DIRT_LOOK, [group.id]: index }} />}
            </div>
          </figure>
        ))}
      </div>
    </section>
  );
}

/** The field of a pane, as the scene plays it. */
function PaneField({ demo, look }: { demo: Demo; look: DirtLook }) {
  const { state, field, action } = useFieldView(demo.api, demo.room);
  if (!state || state.phase !== "playing" || !field) return <div className="dirt-trial__still" />;
  return (
    <Field
      boxed
      field={field}
      players={state.players}
      action={action}
      wind={state.wind}
      walls={state.walls}
      dirtLook={look}
    />
  );
}
