import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

import { ServerMessage } from "../../shared/protocol";
import { Demo, playScene } from "../arsenal/demo";
import { SceneField } from "../components/ItemDemo";
import { screenSceneOf } from "./scenes";

/**
 * How the screen shows its item: its scene again and again, a still of the scene, or nothing new, for when the screen
 * is not seen. What was last on the screen stays there.
 */
export type ScreenMode = "moving" | "still" | "off";

interface Props {
  id: string;
  mode: ScreenMode;
}

/** What goes off is taken for a still, this long after it did, in milliseconds. */
const STILL = 300;
/** A still of the two tanks is shown this long after the start, until something goes off. */
const FIRST_STILL = 450;
const GOES_OFF: readonly ServerMessage["type"][] = ["explode", "burn", "beam"];

/**
 * The field of the screen beside the list of the weapons on the site (issue 562): the scene of one item, played by the
 * rules of the game and drawn by its field. Only one scene runs at a time. A still is the scene played once out of
 * sight, behind the picture that was taken of it.
 */
export function ItemScreen({ id, mode }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const kept = useRef<HTMLCanvasElement>(null);
  /** The item that the picture on `kept` is a still of. */
  const stillOf = useRef<string | null>(null);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState<Demo | null>(null);

  /** Takes a picture of what the field shows now. Tells whether there was a field. */
  const keep = () => {
    const field = box.current?.querySelector<HTMLCanvasElement>(".demo__frame canvas");
    const [to, frame] = [kept.current, box.current?.getBoundingClientRect()];
    if (!field?.width || !to || !frame?.width) return false;
    // The field is larger than the box: only the part of it that is seen
    const all = field.getBoundingClientRect();
    const [across, down] = [field.width / all.width, field.height / all.height];
    [to.width, to.height] = [Math.round(frame.width * across), Math.round(frame.height * down)];
    to.getContext("2d")?.drawImage(
      field,
      (frame.left - all.left) * across,
      (frame.top - all.top) * down,
      to.width,
      to.height,
      0,
      0,
      to.width,
      to.height
    );
    return true;
  };

  useEffect(() => {
    const scene = mode === "off" || (mode === "still" && stillOf.current === id) ? null : screenSceneOf(id);
    if (!scene) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let taken = false;
    const take = () => {
      if (taken) return;
      taken = true;
      if (keep()) stillOf.current = id;
      setRun((value) => value + 1);
    };
    const started = playScene(scene, mode === "still" ? take : () => setRun((value) => value + 1));
    if (mode === "still") {
      const { step, wait } = scene.still ?? { wait: STILL };
      const later = () => timers.push(setTimeout(take, wait));
      const afterStep = () => {
        if (started.acted() >= step!) later();
        else timers.push(setTimeout(afterStep, 50));
      };
      const watch = () => {
        keep();
        if (step !== undefined) return afterStep();
        started.api.subscribe((message) => {
          if (started.acted() >= scene.steps.length && GOES_OFF.includes(message.type)) later();
        });
      };
      // Only once the field listens: what the scene has told until then is kept for the first that does
      timers.push(setTimeout(watch, FIRST_STILL));
    }
    setDemo(started);
    return () => {
      timers.forEach(clearTimeout);
      // What is on the screen stays there until the next field is drawn, and as the still of a scene that is stopped
      if (mode === "moving" && keep()) stillOf.current = id;
      started.close();
      setDemo(null);
    };
  }, [id, run, mode]);

  return (
    <div className={`demo__field${mode === "still" ? " demo__field--still" : ""}`} ref={box}>
      <canvas className="demo__kept" ref={kept} />
      {demo && <SceneField key={`${id}${run}`} demo={demo} waiting={null} windShown={false} />}
    </div>
  );
}

/** Puts the screen in a place of the page. What it gives is told what to show. */
export function openScreen(place: HTMLElement) {
  const root = createRoot(place);
  return (id: string, mode: ScreenMode) => root.render(<ItemScreen id={id} mode={mode} />);
}
