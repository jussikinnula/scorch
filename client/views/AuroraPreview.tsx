import React, { useEffect, useMemo, useState } from "react";

import { FieldState, PlayerInfo, TANK_TYPES } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import { AuroraLook } from "../components/aurora";
import Field, { noAction } from "../components/Field";
import { hasMoon } from "../components/skyBodies";
import "./auroraPreview.css";

type Look = { id: AuroraLook | "none"; letter: string; name: string; about: string };

/** The looks of the aurora to choose from (issue 281), after photographs of it. */
const LOOKS: Look[] = [
  { id: "none", letter: "0", name: "Now", about: "No aurora, as the original." },
  {
    id: "arc",
    letter: "A",
    name: "Arc",
    about: "A broad soft arc across the sky, whitish green at its base, with faint blue rays rising from it."
  },
  {
    id: "pink",
    letter: "B",
    name: "Pink",
    about: "Green curtains with pink and red between and over them, their rays fading up into the dark."
  },
  {
    id: "ribbons",
    letter: "C",
    name: "Ribbons",
    about: "Broad turquoise ribbons that lean across the sky and swirl slowly, in a teal glow."
  },
  {
    id: "mixed",
    letter: "D",
    name: "Arc and ribbon",
    about: "A green arc with pink tops, and a leaning turquoise ribbon beside it."
  },
  {
    id: "curtains",
    letter: "E",
    name: "Curtains",
    about: "Bright, deeply folded green curtains dense with rays, their tops red."
  },
  {
    id: "double",
    letter: "F",
    name: "Double arc",
    about: "Two arcs across the whole sky, one over the other, the lower brighter with a violet fringe under it."
  },
  {
    id: "veil",
    letter: "G",
    name: "Veil",
    about: "A faint, wide veil of green that breathes slowly, with hardly any rays: a quiet night."
  },
  {
    id: "dance",
    letter: "H",
    name: "Dance",
    about: "Lively curtains with pink tops that fold faster and flare, with light racing along them."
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

/** A field of four tanks under the Stars sky, the game's own large field: the same land for a seed. */
function makeField(seed: number): FieldState {
  return createField([0, 1, 2, 3], createRandom(seed), 0, "none", {}, "large", DEFAULT_LAND, {
    sky: "stars",
    ground: "earth",
    seed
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

/** The next round from a seed on that has a moon, or that has none. */
function nextRound(seed: number, moon: boolean) {
  let next = seed;
  while (hasMoon(next) !== moon) next++;
  return next;
}

const title = (look: Look) => `${look.letter} · ${look.name}`;
const lookOf = (id: Look["id"]) => (id === "none" ? undefined : id);

/**
 * A trial of the aurora (issue 281): looks of it on the Stars sky of the game's own field, side by side beside the
 * sky of now, and the chosen one over the whole window. Not linked from anywhere.
 */
export default function AuroraPreview() {
  const [chosen, setChosen] = useState<AuroraLook>("pink");
  const [full, setFull] = useState(false);
  const [moon, setMoon] = useState(true);
  const [seed, setSeed] = useState(() => nextRound(281, true));
  const rate = useFrameRate();
  const field = useMemo(() => makeField(seed), [seed]);
  const actions = useMemo(() => LOOKS.map(() => noAction()), [seed]);

  return (
    <section className="aurora">
      <h2>The aurora</h2>
      <p className="aurora__note">
        Issue 281: an aurora in some Stars rounds, our own. Soft bands with no hard edge, the stars showing through
        them, rays that fade up into the dark, light that pulses along them and flares up, and a faint glow over the
        sky. The land is in front of it. It moves from the seed and the clock, so every screen sees the same. With less
        motion asked for, it moves eight times slower. The moon (in the phase of the day) and the shooting stars (about
        one every half a minute) are as in the game.
      </p>
      <div className="aurora__controls">
        <div className="aurora__choice" role="group" aria-label="Aurora">
          <span className="aurora__label">Aurora</span>
          {LOOKS.filter((look) => look.id !== "none").map((look) => (
            <button
              key={look.id}
              type="button"
              className={look.id === chosen ? "aurora__button aurora__button--on" : "aurora__button"}
              aria-pressed={look.id === chosen}
              onClick={() => setChosen(look.id as AuroraLook)}
            >
              {`${look.letter} ${look.name}`}
            </button>
          ))}
        </div>
        <div className="aurora__choice">
          <label className="aurora__check">
            <input
              type="checkbox"
              checked={moon}
              onChange={(event) => {
                setMoon(event.target.checked);
                setSeed((n) => nextRound(n, event.target.checked));
              }}
            />{" "}
            With the moon
          </label>
          <button type="button" className="aurora__button" onClick={() => setSeed((n) => nextRound(n + 1, moon))}>
            Another round
          </button>
          <button type="button" className="aurora__button" onClick={() => setFull(true)}>
            Whole window
          </button>
          <span className="aurora__rate" role="status">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
        </div>
      </div>
      <ul className="aurora__about">
        {LOOKS.map((look) => (
          <li key={look.id}>
            <strong>{title(look)}:</strong> {look.about}
          </li>
        ))}
      </ul>
      {full && (
        <>
          {/* The chosen look over the whole window, as a game draws it, to see it large and measure the frame rate */}
          <Field field={field} players={PLAYERS} action={actions[0]} wind={20} aurora={chosen} />
          <button type="button" className="aurora__button aurora__back" onClick={() => setFull(false)}>
            Back
          </button>
          <span className="aurora__rate aurora__rate--full">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
        </>
      )}
      {/* Only the whole window draws while it is shown, so that its frame rate is its own */}
      <div className="aurora__panes" hidden={full}>
        {!full &&
          LOOKS.map((look, i) => (
            <figure key={look.id} className="aurora__pane">
              <figcaption>{title(look)}</figcaption>
              <Field field={field} players={PLAYERS} action={actions[i]} wind={20} boxed aurora={lookOf(look.id)} />
            </figure>
          ))}
      </div>
    </section>
  );
}
