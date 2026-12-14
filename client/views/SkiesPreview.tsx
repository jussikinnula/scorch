import React, { useEffect, useMemo, useState } from "react";

import { FieldState, PlayerInfo, Sky, TANK_TYPES } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import Field, { noAction } from "../components/Field";
import { AuroraLook, SkyTrial } from "../components/skyBodies";
import "./skiesPreview.css";

type Look<T> = { id: T; letter: string; name: string; about: string };

/** The looks of the aurora to choose from (issue 281), after photographs of it. */
const AURORAS: Look<AuroraLook | "none">[] = [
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

/** A field of four tanks under a sky, the game's own large field: the same land for a seed. */
function makeField(seed: number, sky: Sky): FieldState {
  return createField([0, 1, 2, 3], createRandom(seed), 0, "none", {}, "large", DEFAULT_LAND, {
    sky,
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
    <div className="skies__choice" role="group" aria-label={label}>
      <span className="skies__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === value ? "skies__button skies__button--on" : "skies__button"}
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.name}
        </button>
      ))}
    </div>
  );
}

const title = <T extends string>(look: Look<T>) => `${look.letter} · ${look.name}`;

/**
 * A trial of the aurora (issue 281): looks of it on the Stars sky of the game's own field side by side beside the sky
 * of now, with the moon and the shooting stars of the game, and the chosen one over the whole window. Not linked from
 * anywhere.
 */
export default function SkiesPreview() {
  const [aurora, setAurora] = useState<AuroraLook>("pink");
  const [moon, setMoon] = useState(true);
  const [fired, setFired] = useState<number[]>([]);
  const [full, setFull] = useState(false);
  const [seed, setSeed] = useState(281);
  const rate = useFrameRate();

  const stars = useMemo(() => makeField(seed, "stars"), [seed]);
  const fire = () => setFired((times) => [...times.slice(-6), Date.now()]);
  const trial = (look: AuroraLook | "none"): SkyTrial => ({ aurora: look === "none" ? null : look, moon, fired });
  const actions = useMemo(() => AURORAS.map(() => noAction()), [seed]);

  return (
    <section className="skies">
      <h2>The aurora</h2>
      <p className="skies__note">
        Issue 281: an aurora in some Stars rounds, our own. Soft bands with no hard edge, the stars showing through
        them, rays that brighten and fade and light that pulses along them, and a faint glow over the sky. It moves from
        the seed and the clock, so every screen sees the same. The sun, the moon and the shooting stars are already as
        chosen. With less motion asked for, the aurora moves eight times slower and no shooting stars fly.
      </p>
      <div className="skies__controls">
        <Choice
          label="Aurora"
          options={AURORAS.filter((each) => each.id !== "none").map((each) => ({
            id: each.id as AuroraLook,
            name: `${each.letter} ${each.name}`
          }))}
          value={aurora}
          onChange={setAurora}
        />
        <div className="skies__choice">
          <label className="skies__check">
            <input type="checkbox" checked={moon} onChange={(event) => setMoon(event.target.checked)} /> With the moon
          </label>
          <button type="button" className="skies__button" onClick={fire}>
            Fire shooting stars
          </button>
          <button type="button" className="skies__button" onClick={() => setSeed((n) => n + 1)}>
            Another round
          </button>
          <button type="button" className="skies__button" onClick={() => setFull(true)}>
            Whole window
          </button>
          <span className="skies__rate" role="status">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
        </div>
      </div>
      <ul className="skies__about">
        {AURORAS.map((each) => (
          <li key={each.id}>
            <strong>{title(each)}:</strong> {each.about}
          </li>
        ))}
      </ul>
      {full && (
        <>
          {/* The chosen look over the whole window, as a game draws it, to see it large and measure the frame rate */}
          <Field field={stars} players={PLAYERS} action={actions[0]} wind={20} skies={trial(aurora)} />
          <button type="button" className="skies__button skies__back" onClick={() => setFull(false)}>
            Back
          </button>
          <span className="skies__rate skies__rate--full">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
          <button type="button" className="skies__button skies__fire" onClick={fire}>
            Fire shooting stars
          </button>
        </>
      )}
      {/* Only the whole window draws while it is shown, so that its frame rate is its own */}
      <div className="skies__panes" hidden={full}>
        {!full &&
          AURORAS.map((each, i) => (
            <figure key={each.id} className="skies__pane">
              <figcaption>{title(each)}</figcaption>
              <Field field={stars} players={PLAYERS} action={actions[i]} wind={20} boxed skies={trial(each.id)} />
            </figure>
          ))}
      </div>
    </section>
  );
}
