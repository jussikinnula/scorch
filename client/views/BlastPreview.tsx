import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { ExplosionScale, FieldState, PlayerInfo, Sky, TANK_TYPES } from "../../shared/protocol";
import { createField, TANK_HEIGHT } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import {
  blastRadius,
  EXPLOSION_GROWTH,
  explosionTime,
  FUNKY_LAST,
  FUNKY_PACE,
  funkyAside,
  funkyUp,
  gravityOf,
  isFunkyLast,
  SCALE_FACTORS
} from "../../shared/sim/shots";
import { DEFAULT_LAND, groundAt } from "../../shared/sim/terrain";
import { findWeapon } from "../../shared/weapons";
import { BlastLook, FunkyLook, NukeLook, PlainLook } from "../components/blasts";
import Field, { Action, noAction } from "../components/Field";
import { Theme } from "../theme";
import "./blastPreview.css";

type Look<T> = { id: T; letter: string; name: string; about: string };

/** The looks of a plain explosion to choose from (issue 257), with what each is. */
const PLAINS: Look<PlainLook>[] = [
  { id: "now", letter: "0", name: "Now", about: "The present ball: white, yellow and orange, fading as it grows." },
  {
    id: "bands",
    letter: "A",
    name: "Original bands",
    about:
      "The original's ball: rings of twenty reds from black to red that run outwards, solid until it is gone. Smooth instead of stepped, with a faint red light around it."
  },
  {
    id: "hot",
    letter: "B",
    name: "Hot bands",
    about:
      "The same running rings in the colours of fire, from dark red to yellow, with a white-hot heart that cools, its light on the field and a few sparks."
  },
  {
    id: "fireball",
    letter: "C",
    name: "Fireball",
    about:
      "A billowing ball of fire that rolls, white-hot at first, cooling through orange and red to smoke that rises and thins after the ball is gone."
  },
  {
    id: "debris",
    letter: "D",
    name: "Fireball, shock and debris",
    about:
      "C with a ring of the shock in the first moment, clods of dirt thrown up that fall and lie where they land, and dust along the ground that settles."
  }
];

const NUKES: Look<NukeLook>[] = [
  {
    id: "now",
    letter: "0",
    name: "Now",
    about: "The present plasma: the original's red clouds in large pixels; at Medium and Large stepped rings of red."
  },
  {
    id: "plasma",
    letter: "A",
    name: "Smooth plasma",
    about:
      "The original's red and black plasma whose colours run, no white core, drawn finer and smooth with a soft edge and a faint red light. At its end it breaks into shreds, as measured. At Medium and Large its rings are smooth."
  },
  {
    id: "glow",
    letter: "B",
    name: "Lit plasma",
    about:
      "A, hotter: the brightest veins run to orange, a ring of the shock goes out first, a strong red light falls on the field, and dark smoke drifts up after."
  },
  {
    id: "fireball",
    letter: "C",
    name: "Fireball and cloud",
    about:
      "More real: a white-hot fireball that rolls and rises as it cools, a shock ring, dust that races along the ground, and a dark cloud that climbs and stays a while."
  }
];

const FUNKIES: Look<FunkyLook>[] = [
  {
    id: "now",
    letter: "0",
    name: "Now",
    about: "The present balls: stepped rings through which the measured waves of orange, magenta, red and pink run."
  },
  {
    id: "waves",
    letter: "A",
    name: "Smooth waves",
    about:
      "The original's waves of the four hues, blended smoothly, each ball at its own place in them, with a soft light in its colour. The last ball is the smooth plasma (nukes A)."
  },
  {
    id: "neon",
    letter: "B",
    name: "Neon rings",
    about:
      "A dark, see-through ball with glowing rings of the hues born in its middle that run out to a bright rim. The last ball is the lit plasma (nukes B)."
  },
  {
    id: "fireworks",
    letter: "C",
    name: "Fireworks",
    about:
      "Each bomb bursts as a firework in its hue, the first ball in all four: a flash, and sparks that fly out to the edge, fall and twinkle out. The last ball is the smooth plasma (nukes A)."
  }
];

const VIEWS = [
  { id: "plain", name: "Plain" },
  { id: "nuke", name: "Nukes" },
  { id: "funky", name: "Funky Bomb" },
  { id: "together", name: "Together" }
] as const;
type View = (typeof VIEWS)[number]["id"];

const SHOTS = [
  { id: "baby-missile", name: "Baby Missile" },
  { id: "missile", name: "Missile" },
  { id: "baby-nuke", name: "Baby Nuke" },
  { id: "nuke", name: "Nuke" },
  { id: "funky-bomb", name: "Funky Bomb" },
  { id: "mirv", name: "MIRV" },
  { id: "deaths-head", name: "Death's Head" },
  { id: "chain", name: "Tanks in a chain" }
] as const;
type Shot = (typeof SHOTS)[number]["id"];

/** The shot each view starts with. */
const FIRST_SHOT: Record<View, Shot> = { plain: "missile", nuke: "nuke", funky: "funky-bomb", together: "chain" };

const THEMES: { id: Theme; name: string }[] = [
  { id: "day", name: "Day" },
  { id: "night", name: "Night" }
];
const SCALES: { id: ExplosionScale; name: string }[] = [
  { id: "normal", name: "Normal" },
  { id: "medium", name: "Medium" },
  { id: "large", name: "Large" }
];
const SKY_CHOICES: { id: Sky; name: string }[] = [
  { id: "plain", name: "Plain" },
  { id: "shaded", name: "Shaded" },
  { id: "sunset", name: "Sunset" },
  { id: "stars", name: "Stars" },
  { id: "black", name: "Black" }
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

/** A field of four tanks, the game's own large field: the same land for a seed. */
function makeField(seed: number, sky: Sky, scale: ExplosionScale): FieldState {
  const field = createField([0, 1, 2, 3], createRandom(seed), 0, "none", {}, "large", DEFAULT_LAND, {
    sky,
    ground: "earth",
    seed
  });
  return { ...field, scale };
}

type Planned = {
  x: number;
  y: number;
  radius: number;
  weapon: string;
  part?: number;
  after: number;
  /** Of a bomb that a Funky Bomb threw: the way it flew, and how long that took as shown, in milliseconds. */
  arc?: { x: number; y: number }[];
  flight?: number;
};

/** The radius of a weapon's explosion at a Scale, in pixels of the field, as the game has it. */
const radiusOf = (weapon: string, scale: ExplosionScale) => blastRadius(findWeapon(weapon)!) * SCALE_FACTORS[scale];

/** When a ball has grown to its largest, in milliseconds after it went off. */
const grown = (radius: number, weapon: string) => explosionTime(radius, weapon) * EXPLOSION_GROWTH;

/**
 * The explosions of a Funky Bomb that hits a place, as the game sets them off: the first ball, then the bombs one
 * at a time, each when the ball of the one before has grown, and the last large ball when the balls of the bombs are
 * gone. Where the bombs come down is by chance, the same for the same place.
 */
function funky(field: FieldState, x: number, y: number, scale: ExplosionScale, after: number): Planned[] {
  const random = createRandom(Math.round(x) * 31 + Math.round(y));
  const factor = SCALE_FACTORS[scale];
  const first = radiusOf("funky-bomb", scale);
  const planned: Planned[] = [{ x, y, radius: first, weapon: "funky-bomb", after }];
  let at = after + grown(first, "funky-bomb");
  let over = after + explosionTime(first, "funky-bomb");
  const count = 5 + Math.floor(random() * 6);
  for (let part = 0; part < count; part++) {
    // Thrown up as the game throws it, by how high it went off, and aside at a speed of its own
    const arc = [{ x, y }];
    const step = 1 / 60;
    const [vx, up] = [(random() * 2 - 1) * funkyAside(field), funkyUp(field, y)];
    for (let vy = -up, [bx, by] = [x, y]; arc.length < 2000;) {
      vy += gravityOf(field) * step;
      [bx, by] = [Math.max(2, Math.min(field.width - 2, bx + vx * step)), by + vy * step];
      if (vy > 0 && by >= groundAt(field.terrain, bx, field.height)) {
        arc.push({ x: bx, y: groundAt(field.terrain, bx, field.height) });
        break;
      }
      arc.push({ x: bx, y: by });
    }
    const end = arc[arc.length - 1];
    const radius = Math.round((12 + random() * 12) * 2 * factor);
    // It flies FUNKY_PACE times as fast as a shot: a tenth of a second or so
    const flight = ((arc.length - 1) * step * 1000) / FUNKY_PACE;
    at += flight;
    planned.push({ x: end.x, y: end.y, radius, weapon: "funky-bomb", part, after: at, arc, flight });
    over = Math.max(over, at + explosionTime(radius, "funky-bomb"));
    at += grown(radius, "funky-bomb");
  }
  const last = { x, y, radius: first * FUNKY_LAST, weapon: "funky-bomb" };
  planned.push({ ...last, after: over + 150 });
  return planned;
}

/** What a shot sets off, and when, in milliseconds after it is fired. */
function plan(field: FieldState, shot: Shot, scale: ExplosionScale): Planned[] {
  const x = Math.round(field.width * 0.52);
  const y = groundAt(field.terrain, x, field.height);
  if (shot === "funky-bomb") return funky(field, x, y, scale, 0);
  if (shot === "mirv" || shot === "deaths-head") {
    const count = shot === "mirv" ? 5 : 9;
    const spread = shot === "mirv" ? 70 : 55;
    return Array.from({ length: count }, (_, i) => {
      const wx = x + (i - (count - 1) / 2) * spread;
      return {
        x: wx,
        y: groundAt(field.terrain, wx, field.height),
        radius: radiusOf(shot, scale),
        weapon: shot,
        after: Math.abs(i - (count - 1) / 2) * 70
      };
    });
  }
  if (shot === "chain") {
    // Each tank blows up in one of the ways of the original, one after another, as a chain of deaths does
    const ways = ["missile", "baby-nuke", "funky-bomb", "nuke"];
    return field.tanks.flatMap((tank, i) => {
      const [tx, ty] = [tank.x, tank.y - TANK_HEIGHT / 2];
      const weapon = ways[i % ways.length];
      const after = i * 1300;
      if (weapon === "funky-bomb") return funky(field, tx, ty, scale, after);
      return [{ x: tx, y: ty, radius: radiusOf(weapon, scale), weapon, after }];
    });
  }
  return [{ x, y, radius: radiusOf(shot, scale), weapon: shot, after: 0 }];
}

/** How long a plan takes until its last ball is gone and its smoke has cleared. */
const planTime = (planned: Planned[], scale: ExplosionScale) =>
  Math.max(
    ...planned.map((each) => each.after + explosionTime(each.radius, each.weapon, isFunkyLast(each, scale)) + 1500)
  );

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
    <div className="blasts__choice" role="group" aria-label={label}>
      <span className="blasts__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === value ? "blasts__button blasts__button--on" : "blasts__button"}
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
  looks.map((look) => ({ id: look.id, name: `${look.letter} ${look.name}` }));

/**
 * A trial of the looks of the explosions (issue 257): the plain ones, the nukes and the Funky Bomb on the game's own
 * field, side by side with the look of now, by day and by night, and calmer as with prefers-reduced-motion. Not
 * linked from anywhere.
 */
export default function BlastPreview() {
  const [view, setView] = useState<View>("plain");
  const [plain, setPlain] = useState<PlainLook>("fireball");
  const [nuke, setNuke] = useState<NukeLook>("plasma");
  const [funkyLook, setFunky] = useState<FunkyLook>("waves");
  const [shot, setShot] = useState<Shot>("missile");
  const [scale, setScale] = useState<ExplosionScale>("normal");
  const [sky, setSky] = useState<Sky>("shaded");
  const [soft, setSoft] = useState(false);
  const [repeat, setRepeat] = useState(true);
  const [full, setFull] = useState(false);
  const [seed, setSeed] = useState(257);
  const [fired, setFired] = useState(0);
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.dataset.theme === "night" ? "night" : "day"
  );
  const rate = useFrameRate();

  // The page is shown in the look chosen here, without changing the player's own choice; it is put back on leaving
  useLayoutEffect(() => {
    const before = document.documentElement.dataset.theme;
    document.documentElement.dataset.theme = theme;
    return () => {
      if (before) document.documentElement.dataset.theme = before;
    };
  }, [theme]);

  const field = useMemo(() => makeField(seed, sky, scale), [seed, sky, scale]);

  const choose = (next: View) => {
    setView(next);
    setShot(FIRST_SHOT[next]);
  };

  // The fields that are shown, and how the explosions are drawn on each
  const panes = useMemo(() => {
    const chosen: BlastLook = { plain, nuke, funky: funkyLook, soft };
    const title = <T extends string>(looks: Look<T>[], id: T) => {
      const look = looks.find((each) => each.id === id)!;
      return `${look.letter} · ${look.name}`;
    };
    if (view === "plain")
      return PLAINS.map((each) => ({ title: title(PLAINS, each.id), blasts: { ...chosen, plain: each.id } }));
    if (view === "nuke")
      return NUKES.map((each) => ({ title: title(NUKES, each.id), blasts: { ...chosen, nuke: each.id } }));
    if (view === "funky")
      return FUNKIES.map((each) => ({ title: title(FUNKIES, each.id), blasts: { ...chosen, funky: each.id } }));
    return [
      { title: "0 · Now", blasts: { plain: "now", nuke: "now", funky: "now", soft } as BlastLook },
      {
        title: `${title(PLAINS, plain)}, ${title(NUKES, nuke)}, ${title(FUNKIES, funkyLook)}`,
        blasts: chosen
      }
    ];
  }, [view, plain, nuke, funkyLook, soft]);

  const actions = useRef<Action[]>([]);
  if (actions.current.length !== panes.length + 1) actions.current = [...panes, null].map(() => noAction());

  // A shot sets off the same explosions on every field at once; Repeat fires it again when it is over
  const fire = useCallback(() => setFired((n) => n + 1), []);
  useEffect(() => {
    const planned = plan(field, shot, scale);
    const timers: number[] = [];
    const start = () => {
      for (const action of actions.current) Object.assign(action, noAction());
      // The bombs of a Funky Bomb fly, and leave their pale traces as the game draws them
      planned.forEach((each, id) => {
        const { arc, flight, part } = each;
        if (!arc || !flight) return;
        const frames = Math.max(1, Math.round(flight / 16));
        for (let frame = 0; frame <= frames; frame++) {
          timers.push(
            window.setTimeout(
              () => {
                const points = arc.slice(0, Math.max(1, Math.round((arc.length * frame) / frames)));
                for (const action of actions.current) action.traces.set(-1 - id, { owner: 0, part, points });
              },
              each.after - flight + (flight * frame) / frames
            )
          );
        }
      });
      for (const each of planned) {
        timers.push(
          window.setTimeout(() => {
            const { x, y, radius, weapon, part } = each;
            const at = performance.now();
            for (const action of actions.current) action.explosions.push({ x, y, radius, weapon, part, at });
          }, each.after)
        );
      }
    };
    start();
    const again = repeat ? window.setInterval(start, planTime(planned, scale)) : undefined;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      window.clearInterval(again);
    };
  }, [field, shot, scale, repeat, fired, panes.length]);

  const about = view === "plain" ? PLAINS : view === "nuke" ? NUKES : view === "funky" ? FUNKIES : null;

  return (
    <section className="blasts">
      <h2>The explosions</h2>
      <p className="blasts__note">
        Issue 257: the explosions in the style of the original, updated for 2026. Only the look: the radius of each
        ball, how long it is seen and when it is at its largest stay as they are, so the craters, the damage and the
        turns do not change. Everything comes from the explosion as the server tells it and the time since, so every
        screen sees the same. The nuke flash is as it is in the game. The dirt is not dug here.
      </p>
      <div className="blasts__controls">
        <Choice label="View" options={VIEWS} value={view} onChange={choose} />
        <Choice label="Plain" options={named(PLAINS)} value={plain} onChange={setPlain} />
        <Choice label="Nukes" options={named(NUKES)} value={nuke} onChange={setNuke} />
        <Choice label="Funky" options={named(FUNKIES)} value={funkyLook} onChange={setFunky} />
        <Choice
          label="Shot"
          options={SHOTS}
          value={shot}
          onChange={(next) => {
            setShot(next);
            fire();
          }}
        />
        <Choice label="Scale" options={SCALES} value={scale} onChange={setScale} />
        <Choice label="Sky" options={SKY_CHOICES} value={sky} onChange={setSky} />
        <Choice label="Page" options={THEMES} value={theme} onChange={setTheme} />
        <div className="blasts__choice">
          <button type="button" className="blasts__button" onClick={fire}>
            Replay
          </button>
          <button
            type="button"
            className="blasts__button"
            onClick={() => {
              setShot("chain");
              fire();
            }}
          >
            Chain
          </button>
          <label className="blasts__check">
            <input type="checkbox" checked={soft} onChange={(event) => setSoft(event.target.checked)} /> Reduced motion
          </label>
          <label className="blasts__check">
            <input type="checkbox" checked={repeat} onChange={(event) => setRepeat(event.target.checked)} /> Repeat
          </label>
          <button type="button" className="blasts__button" onClick={() => setFull(true)}>
            Whole window
          </button>
          <button type="button" className="blasts__button" onClick={() => setSeed((n) => n + 1)}>
            Another round
          </button>
          <span className="blasts__rate" role="status">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
        </div>
      </div>
      {about && (
        <ul className="blasts__about">
          {about.map((each) => (
            <li key={each.id}>
              <strong>
                {each.letter} · {each.name}:
              </strong>{" "}
              {each.about}
            </li>
          ))}
        </ul>
      )}
      {full && (
        <>
          {/* The last pane over the whole window, as a game draws it, to see it large and measure its frame rate */}
          <Field
            field={field}
            players={PLAYERS}
            action={actions.current[panes.length]}
            blasts={panes[panes.length - 1].blasts}
          />
          <button type="button" className="blasts__button blasts__back" onClick={() => setFull(false)}>
            Back
          </button>
          <span className="blasts__rate blasts__rate--full">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
        </>
      )}
      {/* Not drawn behind the whole window, so that its frame rate is its own */}
      {!full && (
        <div className={`blasts__panes blasts__panes--${panes.length}`}>
          {panes.map((pane, i) => (
            <figure key={pane.title} className="blasts__pane">
              <figcaption>{pane.title}</figcaption>
              <Field field={field} players={PLAYERS} action={actions.current[i]} boxed blasts={pane.blasts} />
            </figure>
          ))}
        </div>
      )}
    </section>
  );
}
