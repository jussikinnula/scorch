import React, { useCallback, useEffect, useMemo, useState } from "react";

import { Sky, SKIES } from "../../shared/protocol";
import { Demo, playScene, Scene, Step } from "../arsenal/demo";
import Field from "../components/Field";
import { CHARGE_LOOK, CHARGE_LOOKS } from "../components/chargeJets";
import { useFieldView } from "../hooks/useFieldView";
import "./chargeTrial.css";

const SKY_NAMES: Record<Sky, string> = {
  plain: "Day",
  storm: "Stormy",
  stars: "Night",
  shaded: "Shaded",
  sunset: "Sunset",
  cavern: "Cavern",
  black: "Black"
};

/** How near the panes look: the whole field, or close to the tank that fires, in pixels of the page to one of the field. */
const ZOOMS = [
  { id: "near", name: "Close to the tank", scale: 3 },
  { id: "half", name: "Nearer", scale: 1.6 },
  { id: "whole", name: "Whole field", scale: 0 }
] as const;
type ZoomId = (typeof ZOOMS)[number]["id"];

/** A Dirt Ball on our own tank first buries it, as a charge is often fired. */
const BURY: Step = { by: "them", fire: "dirt-ball" };

/** What can be fired, by its key: each a little scene of the real game. */
const SHOTS: { key: string; name: string; steps: Step[]; extraDirt?: boolean }[] = [
  { key: "1", name: "Riot Charge, buried", steps: [BURY, { by: "you", fire: "riot-charge", angle: 35 }] },
  { key: "2", name: "Riot Blast, buried", steps: [BURY, { by: "you", fire: "riot-blast", angle: 35 }] },
  { key: "3", name: "Riot Charge into the hill", steps: [{ by: "you", fire: "riot-charge", angle: 5 }] },
  { key: "4", name: "Riot Blast into the hill", steps: [{ by: "you", fire: "riot-blast", angle: 5 }] },
  { key: "5", name: "Dirt Charge", steps: [{ by: "you", fire: "dirt-charge", angle: 25 }] },
  {
    key: "6",
    name: "Dirt Charge, Extra Dirt",
    steps: [{ by: "you", fire: "dirt-charge", angle: 25 }],
    extraDirt: true
  },
  {
    key: "7",
    name: "Riot Blast, then Dirt Charge",
    steps: [BURY, { by: "you", fire: "riot-blast", angle: 40 }, { by: "you", fire: "dirt-charge", angle: 40 }]
  }
];
type Shot = (typeof SHOTS)[number];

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
    <div className="charge-trial__choice" role="group" aria-label={label}>
      <span className="charge-trial__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className="charge-trial__button"
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.name}
        </button>
      ))}
    </div>
  );
}

/** The scene of a shot under a sky. */
function sceneOf(shot: Shot, sky: Sky, seed: number): Scene {
  return {
    steps: shot.steps,
    seed,
    settings: { sky, fieldSize: "small", ...(shot.extraDirt ? { extraDirt: true } : {}) }
  };
}

/**
 * A trial of the look of the Riot Charge, the Riot Blast and the Dirt Charge (issue 454): the same little round of the
 * real game drawn with each look side by side, "0 · Now" as it was. Not linked from anywhere.
 */
export default function ChargeTrial() {
  const [sky, setSky] = useState<Sky>("plain");
  const [zoom, setZoom] = useState<ZoomId>("near");
  const [seed, setSeed] = useState(454);
  const [shot, setShot] = useState(SHOTS[0]);
  const [run, setRun] = useState(0);
  // The scene that plays, and its number: each is drawn by fields of its own
  const [demo, setDemo] = useState<{ demo: Demo; id: number } | null>(null);

  const fire = useCallback((next: Shot) => {
    setShot(next);
    setRun((value) => value + 1);
  }, []);

  useEffect(() => {
    const started = playScene(sceneOf(shot, sky, seed), () => {});
    setDemo((last) => ({ demo: started, id: (last?.id ?? 0) + 1 }));
    return () => {
      started.close();
      setDemo(null);
    };
  }, [shot, sky, seed, run]);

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

  const scale = ZOOMS.find(({ id }) => id === zoom)!.scale;
  return (
    <section className="view charge-trial">
      <h2>The charges</h2>
      <p className="charge-trial__note">
        A trial page: how should the Riot Charge, the Riot Blast and the Dirt Charge look? Each pane plays the same
        little round of the real game, drawn with another look; &ldquo;0 · Now&rdquo; is as it is now. Press 1 to 7 to
        fire, R or the space bar to fire the same again. With less motion asked for, only a little dust is left.
      </p>
      <dl className="charge-trial__looks">
        <div>
          <dt>1 · Blast</dt>
          <dd>A flash and a shock at the muzzle, a jet of crumbs along the wedge, dust that soon thins.</dd>
        </div>
        <div>
          <dt>2 · Cloud</dt>
          <dd>No fire: a thick billow of dust rolls out along the wedge and hangs, few crumbs.</dd>
        </div>
        <div>
          <dt>3 · Streaks</dt>
          <dd>A bright flash and lines of dirt that shoot out along the wedge, hardly any dust.</dd>
        </div>
        <div>
          <dt>Dirt Charge</dt>
          <dd>
            In 1 and 2 clods fly from the turret into the wedge as from a hose (2 with more dust); in 3 streaks of dirt.
          </dd>
        </div>
      </dl>
      <div className="charge-trial__controls">
        <div className="charge-trial__choice" role="group" aria-label="Fire">
          <span className="charge-trial__label">Fire</span>
          {SHOTS.map((one) => (
            <button
              key={one.key}
              type="button"
              className="charge-trial__button"
              aria-pressed={one === shot}
              onClick={() => fire(one)}
            >
              {one.key} · {one.name}
            </button>
          ))}
        </div>
        <Choice label="Sky" options={SKIES.map((id) => ({ id, name: SKY_NAMES[id] }))} value={sky} onChange={setSky} />
        <Choice label="Zoom" options={ZOOMS} value={zoom} onChange={setZoom} />
        <div className="charge-trial__choice">
          <button type="button" className="charge-trial__button" onClick={() => setSeed((n) => n + 1)}>
            Another land
          </button>
        </div>
      </div>
      <div className="charge-trial__panes">
        {CHARGE_LOOKS.map(({ name }, index) => (
          <figure key={name} className="charge-trial__pane">
            <figcaption>
              {name}
              {index === CHARGE_LOOK && <span className="charge-trial__about"> · in the game</span>}
            </figcaption>
            <div className="charge-trial__window">
              {demo && <PaneField key={`${demo.id}-${zoom}`} demo={demo.demo} look={index} scale={scale} />}
            </div>
          </figure>
        ))}
      </div>
    </section>
  );
}

/** The field of a pane, as the scene plays it: the whole field, or close to the tank that fires. */
function PaneField({ demo, look, scale }: { demo: Demo; look: number; scale: number }) {
  const { state, field, action } = useFieldView(demo.api, demo.room);
  const you = state?.players.find((player) => player.name === "You")?.id;
  const latest = React.useRef(field);
  latest.current = field;
  const closeUp = useMemo(
    () =>
      scale > 0
        ? {
            scale,
            at: () => {
              const tanks = latest.current?.tanks ?? [];
              const tank = tanks.find((each) => each.id === you);
              const other = tanks.find((each) => each.id !== you);
              // A little ahead of the tank, the way it fires
              const ahead = other && other.x < (tank?.x ?? 0) ? -30 : 30;
              return tank ? { x: tank.x + ahead, y: tank.y - 15 } : null;
            }
          }
        : undefined,
    [scale, you]
  );
  if (!state || state.phase !== "playing" || !field) return <div className="charge-trial__still" />;
  return (
    <Field
      boxed
      field={field}
      players={state.players}
      action={action}
      wind={state.wind}
      walls={state.walls}
      chargeLook={look}
      closeUp={closeUp}
    />
  );
}
