import React, { useEffect, useRef, useState } from "react";

import picture from "../assets/front.jpg";
import { usePicturesLost } from "../hooks/usePicturesLost";

/**
 * The longest side of the canvas, in its own pixels: that of the picture, which has no more to show however
 * large the window is. Drawing costs by the pixel.
 */
const LONGEST = 1672;
/** How often the picture is drawn, in milliseconds: fire flickers well enough at 30 pictures a second. */
const FRAME = 1000 / 30;
/**
 * How many pictures a second a device must keep up in its first seconds, and over how long that is measured,
 * in milliseconds. A device that cannot is left with the still picture: a picture that stutters is worse.
 */
const LEAST_RATE = 20;
const TRIAL = 3000;

/** Whether the picture should stay still: less motion is asked for, or data is to be saved. */
export function staysStill() {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return true;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return connection?.saveData === true;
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

/**
 * The picture behind the front page, alive (issue 219): its fires burn, the tanks fire, shells explode, napalm
 * burns and now and then a nuke flashes (client/front). The still picture is the background of the page at
 * once, and the canvas is shown over it when its first picture is drawn. The code that draws is loaded only
 * then, so that the first paint of the page does not wait for it. It makes no sound.
 *
 * It stays still when less motion is asked for, when data is to be saved, and on a device that cannot keep up.
 * It draws nothing while its tab is hidden, and stops when the page is left.
 */
export default function FrontPicture() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [still, setStill] = useState(staysStill);
  const visible = useVisible();
  // The pictures of the flames and the smoke are made anew when the browser has lost them
  const lost = usePicturesLost();
  // The time of the scene, which stands still while nothing is drawn
  const now = useRef(0);

  useEffect(() => {
    const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!query?.addEventListener) return;
    const onChange = () => setStill(staysStill());
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const element = canvas.current;
    if (still || !visible || !element) return;
    let frame = 0;
    let stopped = false;
    const image = new Image();
    const loaded = new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
    });
    image.src = picture;
    Promise.all([import("../front/effects"), import("../front/scene"), loaded])
      .then(([effects, scene]) => {
        const context = element.getContext("2d", { alpha: false });
        const sprites = context && effects.makeSprites(image);
        if (stopped || !context || !sprites) return;
        let last = performance.now();
        const started = last;
        let drawn = 0;
        let measured = false;
        const draw = (time: number) => {
          frame = requestAnimationFrame(draw);
          const passed = time - last;
          // A little under the time of a picture, so that every other frame of a 60 Hz screen is taken
          if (passed < FRAME - 4) return;
          last = time;
          now.current += Math.min(passed, 100);
          const width = element.clientWidth;
          const height = element.clientHeight;
          if (width === 0 || height === 0) return;
          const dots = Math.min(window.devicePixelRatio || 1, LONGEST / Math.max(width, height));
          if (element.width !== Math.round(width * dots) || element.height !== Math.round(height * dots)) {
            element.width = Math.round(width * dots);
            element.height = Math.round(height * dots);
          }
          const cover = scene.coverOf(width, height);
          context.setTransform(cover.scale * dots, 0, 0, cover.scale * dots, cover.left * dots, cover.top * dots);
          effects.drawScene(context, sprites, now.current, scene.visibleOf(width, height));
          drawn++;
          if (drawn === 1) element.classList.add("front-picture__scene--shown");
          // Measured once: a later stutter, e.g. while the page is busy, does not stop it
          if (!measured && time - started > TRIAL) {
            measured = true;
            if ((drawn * 1000) / (time - started) < LEAST_RATE) {
              cancelAnimationFrame(frame);
              setStill(true);
            }
          }
        };
        frame = requestAnimationFrame(draw);
      })
      // Without a picture or the code to draw it, the still picture stays
      .catch(() => undefined);
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
    };
  }, [still, visible, lost]);

  return (
    <div className="front-picture" aria-hidden="true">
      {!still && <canvas ref={canvas} className="front-picture__scene" />}
      <div className="front-picture__shade" />
    </div>
  );
}
