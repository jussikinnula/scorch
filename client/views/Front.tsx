import React, { useEffect, useMemo, useRef, useState } from "react";

import picture from "../assets/front.jpg";
import loopMp4 from "../assets/front-loop.mp4";
import loopWebm from "../assets/front-loop.webm";
import { drawScene, makeSprites, SWAY_ZOOM } from "../front/effects";
import { makeLayers } from "../front/layers";
import { coverOf, visibleOf } from "../front/scene";
import { Api } from "../hooks/useApiConnection";
import Home from "./Home";

/** The backgrounds that are tried: the picture as it is, and the three ways to make it live. */
const MODES = [
  { id: "still", letter: "Still", name: "", told: "The picture as it is now." },
  {
    id: "canvas",
    letter: "A",
    name: " · Effects",
    told: "The picture on a canvas, with fire, smoke, shots and explosions drawn over it."
  },
  {
    id: "layers",
    letter: "B",
    name: " · Layers",
    told: "The picture in three layers that sway against each other, with the effects of A between them."
  },
  { id: "video", letter: "C", name: " · Video", told: "A recording of A as a video that loops, 15 s long." }
] as const;
type Mode = (typeof MODES)[number]["id"];

/**
 * The longest side of the canvas, in its own pixels: that of the picture, which has no more to show however
 * large the window is. Drawing costs by the pixel.
 */
const LONGEST = 1672;
/** How often the effects are drawn, in milliseconds: fire flickers well enough at 30 pictures a second. */
const FRAME = 1000 / 30;

/** Whether the user has asked for less motion: then the picture stays still. */
function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () => window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false
  );
  useEffect(() => {
    const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!query?.addEventListener) return;
    const onChange = () => setReduced(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

/** Whether the page is in sight: not while its tab is hidden. */
function useVisible() {
  const [visible, setVisible] = useState(() => !document.hidden);
  useEffect(() => {
    const onChange = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);
  return visible;
}

/** The picture of the front page, when it has loaded. */
function usePicture() {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    const loading = new Image();
    loading.onload = () => setImage(loading);
    loading.src = picture;
    return () => {
      loading.onload = null;
    };
  }, []);
  return image;
}

interface SceneProps {
  image: HTMLImageElement | null;
  running: boolean;
  /** Whether the picture is drawn in layers that sway against each other. */
  layered: boolean;
  /** Counts the nukes that were asked for by hand: a new number sets one off. */
  nukes: number;
  /** Where the cost of drawing is told. */
  told: React.RefObject<HTMLElement | null>;
}

/**
 * The canvas of the living picture: it draws while it is running, and stops when it is not. Until its first
 * picture is drawn it is clear, and the still picture behind it is seen.
 */
function Scene({ image, running, layered, nukes, told }: SceneProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // The time of the scene, which stands still while nothing is drawn, and when a nuke was set off by hand
  const scene = useRef({ now: 0, nuke: undefined as number | undefined });
  useEffect(() => {
    if (nukes > 0) scene.current.nuke = scene.current.now;
  }, [nukes]);
  const sprites = useMemo(() => image && makeSprites(image), [image]);
  const layers = useMemo(() => (layered && image ? makeLayers(image) : null), [image, layered]);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d", { alpha: false });
    if (!element || !context || !sprites || !running || (layered && !layers)) return;
    const zoom = layered ? SWAY_ZOOM : 1;
    let frame = 0;
    let last = performance.now();
    let drawn = 0;
    let spent = 0;
    let since = last;
    const draw = (time: number) => {
      frame = requestAnimationFrame(draw);
      const passed = time - last;
      // A little under the time of a picture, so that every other frame of a 60 Hz screen is taken
      if (passed < FRAME - 4) return;
      last = time;
      scene.current.now += Math.min(passed, 100);
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (width === 0 || height === 0) return;
      const dots = Math.min(window.devicePixelRatio || 1, LONGEST / Math.max(width, height));
      if (element.width !== Math.round(width * dots) || element.height !== Math.round(height * dots)) {
        element.width = Math.round(width * dots);
        element.height = Math.round(height * dots);
      }
      const started = performance.now();
      const cover = coverOf(width, height, zoom);
      context.setTransform(cover.scale * dots, 0, 0, cover.scale * dots, cover.left * dots, cover.top * dots);
      drawScene(context, sprites, scene.current.now, visibleOf(width, height, zoom), {
        nuke: scene.current.nuke,
        layers
      });
      spent += performance.now() - started;
      drawn++;
      if (time - since >= 1000) {
        if (told.current) {
          told.current.textContent = `${Math.round((drawn * 1000) / (time - since))} fps · ${(spent / drawn).toFixed(1)} ms of script a frame · canvas ${element.width}×${element.height}`;
        }
        drawn = 0;
        spent = 0;
        since = time;
      }
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      if (told.current) told.current.textContent = "";
    };
  }, [sprites, layers, layered, running, told]);

  return <canvas ref={canvas} className="front__scene" />;
}

/** A video of the living picture that loops, without sound. The still picture is its poster until it plays. */
function Loop({ running }: { running: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    // A browser may refuse to play, e.g. while it saves power: then the poster stays
    if (running) element.play()?.catch(() => undefined);
    else element.pause();
  }, [running]);
  return (
    <video ref={video} className="front__scene" poster={picture} muted loop playsInline preload="auto">
      <source src={loopWebm} type="video/webm" />
      <source src={loopMp4} type="video/mp4" />
    </video>
  );
}

interface Props {
  api: Api;
}

/**
 * A trial of a front page that lives (issue 219): the front page as it is, over a background that can be
 * switched between the still picture and the ways to make it move. Not linked from anywhere: it is for choosing
 * the way. Nothing here makes a sound.
 */
export default function Front({ api }: Props) {
  const [mode, setMode] = useState<Mode>("canvas");
  const [nukes, setNukes] = useState(0);
  const reduced = useReducedMotion();
  const visible = useVisible();
  const image = usePicture();
  const told = useRef<HTMLSpanElement>(null);
  // With less motion asked for, the picture is still whatever is chosen
  const shown: Mode = reduced ? "still" : mode;
  const drawn = shown === "canvas" || shown === "layers";

  return (
    <>
      <div className="front__back" aria-hidden="true">
        {drawn && <Scene image={image} running={visible} layered={shown === "layers"} nukes={nukes} told={told} />}
        {shown === "video" && <Loop running={visible} />}
        <div className="front__shade" />
      </div>
      <div className="front__switch" role="group" aria-label="The background of the front page">
        <div className="front__modes">
          {MODES.map((item) => (
            <button
              key={item.id}
              type="button"
              className="button button--small"
              // The whole name, also where a narrow window shows only the letter
              aria-label={item.letter + item.name}
              aria-pressed={mode === item.id}
              onClick={() => setMode(item.id)}
            >
              {item.letter}
              <span className="front__name">{item.name}</span>
            </button>
          ))}
          {drawn && (
            <button
              type="button"
              className="button button--small"
              aria-label="Nuke now"
              onClick={() => setNukes(nukes + 1)}
            >
              Nuke<span className="front__name"> now</span>
            </button>
          )}
        </div>
        <p className="front__told">
          <span className="front__what">
            {reduced
              ? "Less motion is asked for on this device, so the picture stays still."
              : MODES.find((item) => item.id === mode)?.told}{" "}
          </span>
          <span ref={told} />
        </p>
      </div>
      <Home api={api} />
    </>
  );
}
