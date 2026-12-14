import React, { useEffect, useMemo, useState } from "react";

import { FieldState, PlayerInfo, TANK_TYPES } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import { auroraOf } from "../components/aurora";
import Field, { noAction } from "../components/Field";
import { drawScenery } from "../components/Scenery";
import { hasMoon } from "../components/skyBodies";
import { StarLook, TrialScenery } from "../components/stars";
import "./starsPreview.css";

type Look = { id: StarLook; letter: string; name: string; about: string };

/** The looks of the stars to choose from (issue 292). */
const LOOKS: Look[] = [
  {
    id: "now",
    letter: "0",
    name: "Now",
    about: "Grey squares as large as a pixel of the original: blocks of several pixels on a large screen."
  },
  {
    id: "soft",
    letter: "A",
    name: "Soft points",
    about:
      "The same stars in the same places, as small soft white points: the faint ones fine dust, the bright ones a little larger. Their size follows the pixels of the screen, not the field."
  },
  {
    id: "colour",
    letter: "B",
    name: "Soft points in colour",
    about: "As A, with a faint colour: most white, some bluish, some warm."
  },
  {
    id: "glow",
    letter: "C",
    name: "With a glow",
    about: "As B, and the brightest few stars (one in forty) have a tiny soft glow around them."
  },
  {
    id: "twinkle",
    letter: "D",
    name: "Twinkle",
    about:
      "As C, and a few bright stars flare softly now and then, none near the moon. Not with less motion asked for. A handful of tiny pictures a frame."
  },
  {
    id: "tv",
    letter: "E",
    name: "For a TV",
    about:
      "As D, and on a large screen the points grow a little (at most half again, seen from afar) and fine faint dust fills the sky between them, so that it does not look sparse. A phone looks as D."
  }
];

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

/** A field of four tanks under the Stars sky, the game's own large field, with its stars in a look. */
function makeField(seed: number, look: StarLook): FieldState {
  const scenery: TrialScenery = { sky: "stars", ground: "earth", seed, stars: look };
  return createField([0, 1, 2, 3], createRandom(seed), 0, "none", {}, "large", DEFAULT_LAND, scenery);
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

/** The next round from a seed on that has a moon and an aurora, or not, as asked. */
function nextRound(seed: number, moon: boolean, aurora: boolean) {
  let next = seed;
  while (hasMoon(next) !== moon || !!auroraOf(next) !== aurora) next++;
  return next;
}

/** How long the sky of the whole window takes to draw in a look, in milliseconds: it is drawn once for a round. */
function skyTime(seed: number, look: StarLook) {
  const ratio = window.devicePixelRatio || 1;
  const [width, height] = [Math.round(window.innerWidth * ratio), Math.round(window.innerHeight * ratio)];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return 0;
  const start = performance.now();
  drawScenery(context, 0, 0, width, height, { sky: "stars", ground: "earth", seed, stars: look } as TrialScenery);
  // Reading a pixel waits for the drawing to be done
  context.getImageData(0, 0, 1, 1);
  return Math.round(performance.now() - start);
}

const title = (look: Look) => `${look.letter} · ${look.name}`;

/**
 * A trial of the stars (issue 292): looks of them on the Stars sky of the game's own field, side by side, and the
 * chosen one over the whole window. Not linked from anywhere.
 */
export default function StarsPreview() {
  const [chosen, setChosen] = useState<StarLook>("glow");
  const [full, setFull] = useState(false);
  const [moon, setMoon] = useState(true);
  const [aurora, setAurora] = useState(false);
  const [seed, setSeed] = useState(() => nextRound(292, true, false));
  const rate = useFrameRate();
  const fields = useMemo(() => Object.fromEntries(LOOKS.map((look) => [look.id, makeField(seed, look.id)])), [seed]);
  const actions = useMemo(() => LOOKS.map(() => noAction()), [seed]);
  const [time, setTime] = useState<number | null>(null);
  useEffect(() => {
    // Once to warm up, then measured
    skyTime(seed, chosen);
    setTime(skyTime(seed, chosen));
  }, [seed, chosen, full]);

  const choose = (nextMoon: boolean, nextAurora: boolean) => {
    setMoon(nextMoon);
    setAurora(nextAurora);
    setSeed((n) => nextRound(n, nextMoon, nextAurora));
  };
  const measured = `${rate.fps} frames a second, longest frame ${rate.worst} ms; the sky of the window drawn in ${time ?? "…"} ms (${window.devicePixelRatio || 1}x)`;

  return (
    <section className="stars">
      <h2>The stars</h2>
      <p className="stars__note">
        Issue 292: the stars of the Stars sky as small soft points of light that do not grow with the screen. The places
        and the density of the original are kept (35 in a thousand pixels of it at the top, a quarter of that at the
        bottom), from the seed, so every screen sees the same sky. The moon dims the stars near it; the shooting stars
        and the aurora are as in the game. Use Whole window to see a look large, e.g. on a TV.
      </p>
      <div className="stars__controls">
        <div className="stars__choice" role="group" aria-label="Stars">
          <span className="stars__label">Stars</span>
          {LOOKS.map((look) => (
            <button
              key={look.id}
              type="button"
              className={look.id === chosen ? "stars__button stars__button--on" : "stars__button"}
              aria-pressed={look.id === chosen}
              onClick={() => setChosen(look.id)}
            >
              {`${look.letter} ${look.name}`}
            </button>
          ))}
        </div>
        <div className="stars__choice">
          <label className="stars__check">
            <input type="checkbox" checked={moon} onChange={(event) => choose(event.target.checked, aurora)} /> With the
            moon
          </label>
          <label className="stars__check">
            <input type="checkbox" checked={aurora} onChange={(event) => choose(moon, event.target.checked)} /> With the
            aurora
          </label>
          <button
            type="button"
            className="stars__button"
            onClick={() => setSeed((n) => nextRound(n + 1, moon, aurora))}
          >
            Another round
          </button>
          <button type="button" className="stars__button" onClick={() => setFull(true)}>
            Whole window
          </button>
          <span className="stars__rate" role="status">
            {measured}
          </span>
        </div>
      </div>
      <ul className="stars__about">
        {LOOKS.map((look) => (
          <li key={look.id}>
            <strong>{title(look)}:</strong> {look.about}
          </li>
        ))}
      </ul>
      {full && (
        <>
          {/* The chosen look over the whole window, as a game draws it, to see it large and measure the frame rate */}
          <div className="stars__backdrop" />
          <Field field={fields[chosen]} players={PLAYERS} action={actions[0]} wind={20} />
          <button type="button" className="stars__button stars__back" onClick={() => setFull(false)}>
            Back
          </button>
          <span className="stars__rate stars__rate--full">{`${title(LOOKS.find((look) => look.id === chosen)!)}: ${measured}`}</span>
        </>
      )}
      {/* Only the whole window draws while it is shown, so that its frame rate is its own */}
      <div className="stars__panes" hidden={full}>
        {!full &&
          LOOKS.map((look, i) => (
            <figure key={look.id} className="stars__pane">
              <figcaption>{title(look)}</figcaption>
              <Field field={fields[look.id]} players={PLAYERS} action={actions[i]} wind={20} boxed />
            </figure>
          ))}
      </div>
    </section>
  );
}
