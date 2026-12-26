import React, { ReactNode, useEffect, useState } from "react";

import { FieldState } from "../../shared/protocol";
import { Demo, playScene, sceneOf } from "../arsenal/demo";
import { useFieldView } from "../hooks/useFieldView";
import Field from "./Field";

interface Props {
  /** The id of the weapon or the accessory. */
  id: string;
  /** Whether the scene plays at once. Without it, and where less motion is asked for, it waits for the button. */
  autoPlay?: boolean;
}

const stillWanted = () => window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;

/**
 * A little scene of the real game where a tank uses the item (`arsenal/demo.ts`), drawn by the field of the game.
 * It plays again and again while it is shown, and stops when it is left or stopped.
 */
export default function ItemDemo({ id, autoPlay = true }: Props) {
  const scene = sceneOf(id);
  const [playing, setPlaying] = useState(() => autoPlay && !stillWanted());
  // Each time the scene starts again it is another round of its own
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState<Demo | null>(null);

  useEffect(() => {
    if (!scene || !playing) return;
    const started = playScene(scene, () => setRun((value) => value + 1));
    setDemo(started);
    return () => {
      started.close();
      setDemo(null);
    };
    // The scene of an item is always the same: a new id or a new run starts it again
  }, [id, run, playing]);

  if (!scene) return null;
  return (
    <figure className="demo">
      <div className="demo__field">
        {playing && demo ? <SceneField key={`${id}${run}`} demo={demo} /> : <div className="demo__still" />}
      </div>
      <figcaption className="demo__caption">
        <span>
          {scene.buy?.them?.includes(id) ? "The Target has it, and You fire." : "You have it."} Played by the game.
        </span>
        <button
          type="button"
          className="button button--small"
          aria-pressed={playing}
          onClick={() => setPlaying((value) => !value)}
        >
          {playing ? "Stop" : "Watch it"}
        </button>
      </figcaption>
    </figure>
  );
}

/** How much room is left around the tanks in a scene, in pixels of the field: to each side, and under the lowest. */
const ASIDE = 90;
const BELOW = 70;
/** The most a scene is enlarged: more, and the arc of a high shot would leave it. */
const MOST_ZOOM = 1.8;

/**
 * The part of the field that a scene shows: the tanks and what is between them, as large as the box allows, with the
 * sky above them. As a part of the field: how much larger than the box the field is drawn, and where its corner is.
 */
export function frameOf(field: Pick<FieldState, "width" | "height" | "tanks">) {
  const xs = field.tanks.map((tank) => tank.x);
  const span = Math.min(field.width, Math.max(Math.max(...xs) - Math.min(...xs) + 2 * ASIDE, field.width / MOST_ZOOM));
  const zoom = field.width / span;
  const high = field.height / zoom;
  const within = (value: number, most: number) => Math.min(Math.max(0, value), most);
  const left = within((Math.max(...xs) + Math.min(...xs)) / 2 - span / 2, field.width - span);
  const top = within(Math.max(...field.tanks.map((tank) => tank.y)) + BELOW - high, field.height - high);
  return { zoom, left: left / field.width, top: top / field.height };
}

interface SceneFieldProps {
  demo: Demo;
  /** What is shown until there is a field to draw. */
  waiting?: ReactNode;
  windShown?: boolean;
}

/** The field of a scene that plays. */
export function SceneField({ demo, waiting = <div className="demo__still" />, windShown }: SceneFieldProps) {
  const { state, field, action } = useFieldView(demo.api, demo.room);
  // The field listens now: what happened before it did is told to it
  useEffect(() => demo.start(), [demo]);
  // The part shown is chosen once, where the tanks are at the start, so that it does not jump about
  const [frame, setFrame] = useState<ReturnType<typeof frameOf> | null>(null);
  useEffect(() => {
    if (field && !frame && field.tanks.length > 0) setFrame(frameOf(field));
  }, [field, frame]);
  if (!state || state.phase !== "playing" || !field || !frame) return waiting;
  return (
    <div
      className="demo__frame"
      style={{
        width: `${frame.zoom * 100}%`,
        height: `${frame.zoom * 100}%`,
        transform: `translate(${-frame.left * 100}%, ${-frame.top * 100}%)`
      }}
    >
      <Field
        boxed
        field={field}
        players={state.players}
        action={action}
        wind={state.wind}
        windShown={windShown}
        walls={state.walls}
      />
    </div>
  );
}
