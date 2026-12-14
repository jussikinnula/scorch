import React, { useEffect, useMemo, useState } from "react";

import { FieldState, PlayerInfo, Sky, TANK_TYPES } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import Field, { noAction } from "../components/Field";
import {
  AuroraLook,
  MeteorLook,
  MOON_PHASES,
  MoonLook,
  moonPhase,
  MoonPhase,
  SkyTrial,
  SunLook
} from "../components/skyBodies";
import "./skiesPreview.css";

type Look<T> = { id: T; letter: string; name: string; about: string };

/** The looks of the sun to choose from (issue 276). */
const SUNS: Look<SunLook>[] = [
  { id: "flat", letter: "0", name: "Now", about: "The flat yellow disc of the original." },
  {
    id: "limb",
    letter: "A",
    name: "Limb",
    about: "A bright white-gold core that darkens and reddens towards its edge, as a star does, with a thin warm rim."
  },
  {
    id: "glow",
    letter: "B",
    name: "Glow",
    about: "As A, with a warm glow that blooms out into the bands of the sky, wide and faint, near and bright."
  },
  {
    id: "haze",
    letter: "C",
    name: "Haze",
    about: "As B, and redder low down where it sinks into thicker air, with thin streaks of haze across it."
  },
  {
    id: "rays",
    letter: "D",
    name: "Rays",
    about: "As C, with faint rays of light fanning out of it into the sky."
  }
];

/** The looks of the moon to choose from (issue 277). */
const MOONS: Look<MoonLook | "none">[] = [
  { id: "none", letter: "0", name: "Now", about: "No moon, as the original." },
  {
    id: "clear",
    letter: "A",
    name: "Clear",
    about: "A smaller moon in a clear sky: a tight halo, the stars dim only close to it."
  },
  {
    id: "glow",
    letter: "B",
    name: "Glow",
    about: "A little larger, with a wide soft halo that lights the sky and dims the stars further around it."
  },
  { id: "large", letter: "C", name: "Large", about: "As B, half again as large, so its seas and craters show." },
  {
    id: "ring",
    letter: "D",
    name: "Ring",
    about: "As B, with the faint ring of 22 degrees that ice in high cloud makes around the moon, red on its inside."
  }
];

/** The looks of a shooting star to choose from (issue 281). */
const METEORS: Look<MeteorLook | "none">[] = [
  { id: "none", letter: "0", name: "Now", about: "No shooting stars, as the original." },
  { id: "thin", letter: "A", name: "Thin", about: "A thin white streak with a tail that fades behind it." },
  {
    id: "glow",
    letter: "B",
    name: "Glow",
    about: "As A, with a glowing blue-white head and a faint warm glow along its tail."
  },
  {
    id: "train",
    letter: "C",
    name: "Train",
    about: "As B, and its path keeps a faint green glow for a moment after it, as bright meteors leave."
  }
];

/** The looks of the aurora to choose from (issue 281). */
const AURORAS: Look<AuroraLook | "none">[] = [
  { id: "none", letter: "0", name: "Now", about: "No aurora, as the original." },
  {
    id: "green",
    letter: "A",
    name: "Green",
    about: "Green curtains with a bright lower edge, folding and waving slowly, with rays that brighten and fade."
  },
  {
    id: "red",
    letter: "B",
    name: "Red top",
    about: "As A, with the red of the high aurora at the top of its curtains."
  },
  {
    id: "violet",
    letter: "C",
    name: "Violet edge",
    about: "As A, with a violet-pink lower fringe and a violet top, and its rays a little livelier."
  }
];

const SUBJECTS = [
  { id: "sun", name: "Sun" },
  { id: "moon", name: "Moon" },
  { id: "meteors", name: "Shooting stars" },
  { id: "aurora", name: "Aurora" }
] as const;
type Subject = (typeof SUBJECTS)[number]["id"];

const PHASES = [
  { id: "seed", name: "From the round" },
  { id: "full", name: "Full" },
  { id: "gibbous", name: "Gibbous" },
  { id: "half", name: "Half" },
  { id: "crescent", name: "Crescent" }
] as const;
type PhaseChoice = (typeof PHASES)[number]["id"];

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

const named = <T extends string>(looks: Look<T>[]) =>
  looks.map((each) => ({ id: each.id, name: `${each.letter} ${each.name}` }));
const title = <T extends string>(look: Look<T>) => `${look.letter} · ${look.name}`;
const orNull = <T extends string>(id: T | "none") => (id === "none" ? null : id);

/**
 * A trial of the bodies of the sky (issues 276, 277 and 281): looks of a sun on the Sunset sky, and of a moon,
 * shooting stars and an aurora on the Stars sky, on the game's own field side by side beside the sky of now, and the
 * chosen ones together over the whole window. Not linked from anywhere.
 */
export default function SkiesPreview() {
  const [subject, setSubject] = useState<Subject>("sun");
  const [sun, setSun] = useState<SunLook>("haze");
  const [moon, setMoon] = useState<MoonLook | "none">("glow");
  const [meteors, setMeteors] = useState<MeteorLook | "none">("glow");
  const [aurora, setAurora] = useState<AuroraLook | "none">("red");
  const [phase, setPhase] = useState<PhaseChoice>("gibbous");
  const [moonWithAurora, setMoonWithAurora] = useState(true);
  const [often, setOften] = useState(true);
  const [fired, setFired] = useState<number[]>([]);
  const [full, setFull] = useState<"day" | "night" | null>(null);
  const [seed, setSeed] = useState(276);
  const rate = useFrameRate();

  const sunset = useMemo(() => makeField(seed, "sunset"), [seed]);
  const stars = useMemo(() => makeField(seed, "stars"), [seed]);

  // Shooting stars are rare in a round: here one can be fired, or one comes every second and a half
  const fire = () => setFired((times) => [...times.slice(-6), Date.now()]);
  useEffect(() => {
    if (!often || subject !== "meteors") return;
    const timer = window.setInterval(fire, 1500);
    return () => window.clearInterval(timer);
  }, [often, subject]);

  const phaseOf = (): MoonPhase =>
    phase === "seed" ? moonPhase(seed) : MOON_PHASES[phase as Exclude<PhaseChoice, "seed">];
  const night = (overrides: Partial<SkyTrial>): SkyTrial => ({
    sun: "flat",
    moon: null,
    phase: phaseOf(),
    meteors: null,
    aurora: null,
    fired,
    ...overrides
  });
  const chosen: SkyTrial = night({
    sun,
    moon: orNull(moon),
    meteors: orNull(meteors),
    aurora: orNull(aurora)
  });

  const panes: { title: string; field: FieldState; skies: SkyTrial }[] =
    subject === "sun"
      ? SUNS.map((each) => ({ title: title(each), field: sunset, skies: night({ sun: each.id }) }))
      : subject === "moon"
        ? MOONS.map((each) => ({ title: title(each), field: stars, skies: night({ moon: orNull(each.id) }) }))
        : subject === "meteors"
          ? METEORS.map((each) => ({ title: title(each), field: stars, skies: night({ meteors: orNull(each.id) }) }))
          : AURORAS.map((each) => ({
              title: title(each),
              field: stars,
              skies: night({ aurora: orNull(each.id), moon: moonWithAurora ? orNull(moon) : null })
            }));
  const actions = useMemo(() => panes.map(() => noAction()), [panes.length, seed]);
  const about = { sun: SUNS, moon: MOONS, meteors: METEORS, aurora: AURORAS }[subject] as Look<string>[];

  return (
    <section className="skies">
      <h2>The sun, the moon and the night sky</h2>
      <p className="skies__note">
        Issues 276, 277 and 281: a sun of the Sunset sky that looks real, in the place and size of the original; and on
        the Stars sky a moon in some rounds, shooting stars now and then, and an aurora in some rounds, which are our
        own. The sun and the moon are drawn once for a round, as the sky is; the shooting stars and the aurora move,
        from the seed and the clock, so every screen sees the same. Only the look: nothing in the game changes. With
        less motion asked for, no shooting stars fly and the aurora moves eight times slower.
      </p>
      <div className="skies__controls">
        <Choice label="Compare" options={SUBJECTS} value={subject} onChange={setSubject} />
        <Choice label="Sun" options={named(SUNS)} value={sun} onChange={setSun} />
        <Choice label="Moon" options={named(MOONS)} value={moon} onChange={setMoon} />
        <Choice label="Phase" options={PHASES} value={phase} onChange={setPhase} />
        <Choice label="Shooting stars" options={named(METEORS)} value={meteors} onChange={setMeteors} />
        <Choice label="Aurora" options={named(AURORAS)} value={aurora} onChange={setAurora} />
        <div className="skies__choice">
          <button type="button" className="skies__button" onClick={fire}>
            Fire a shooting star
          </button>
          <label className="skies__check">
            <input type="checkbox" checked={often} onChange={(event) => setOften(event.target.checked)} /> One every 1.5
            s while comparing them
          </label>
          <label className="skies__check">
            <input
              type="checkbox"
              checked={moonWithAurora}
              onChange={(event) => setMoonWithAurora(event.target.checked)}
            />{" "}
            The chosen moon with the aurora
          </label>
          <button type="button" className="skies__button" onClick={() => setSeed((n) => n + 1)}>
            Another round
          </button>
          <button type="button" className="skies__button" onClick={() => setFull("day")}>
            Whole window, day
          </button>
          <button type="button" className="skies__button" onClick={() => setFull("night")}>
            Whole window, night
          </button>
          <span className="skies__rate" role="status">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
        </div>
      </div>
      <ul className="skies__about">
        {about.map((each) => (
          <li key={each.id}>
            <strong>{title(each)}:</strong> {each.about}
          </li>
        ))}
      </ul>
      {full && (
        <>
          {/* The chosen looks over the whole window, as a game draws them, to see them large and measure the frame rate */}
          <Field
            field={full === "day" ? sunset : stars}
            players={PLAYERS}
            action={actions[0]}
            wind={20}
            skies={chosen}
          />
          <button type="button" className="skies__button skies__back" onClick={() => setFull(null)}>
            Back
          </button>
          <span className="skies__rate skies__rate--full">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
          {full === "night" && (
            <button type="button" className="skies__button skies__fire" onClick={fire}>
              Fire a shooting star
            </button>
          )}
        </>
      )}
      {/* Only the whole window draws while it is shown, so that its frame rate is its own */}
      <div className="skies__panes" hidden={!!full}>
        {!full &&
          panes.map((pane, i) => (
            <figure key={pane.title} className="skies__pane">
              <figcaption>{pane.title}</figcaption>
              <Field field={pane.field} players={PLAYERS} action={actions[i]} wind={20} boxed skies={pane.skies} />
            </figure>
          ))}
      </div>
    </section>
  );
}
