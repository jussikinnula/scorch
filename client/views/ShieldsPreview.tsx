import React, { useEffect, useMemo, useRef, useState } from "react";

import { FieldState, PlayerInfo, Sky, TankState, TANK_TYPES } from "../../shared/protocol";
import { findAccessory } from "../../shared/accessories";
import { createField, TANK_WIDTHS } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_LAND, standBelow } from "../../shared/sim/terrain";
import Field, { noAction, ShieldTrial } from "../components/Field";
import {
  BOUNCE_PRESS,
  drawShieldDraft,
  GAME_LOOKS,
  LifeLook,
  ShieldLooks,
  ShieldMoment
} from "../components/shieldBubble";
import { hash } from "../components/stormCloud";
import "./shieldsPreview.css";

type Look<T extends string> = { id: T; letter: string; name: string; about: string };

const LIVES: Look<LifeLook>[] = [
  {
    id: "flicker",
    letter: "A",
    name: "Flicker and burst",
    about:
      "Goes up by growing out of the tank, a little past its size and back. A weak one flickers, more the less is left. It comes down by bursting into pieces."
  },
  {
    id: "scan",
    letter: "B",
    name: "Scan and gaps",
    about:
      "Goes up drawn from the ground up, a bright line where it has got to. A weak one has gaps that wander round its rim. It comes down by shrinking into the tank."
  },
  {
    id: "static",
    letter: "C",
    name: "Static and collapse",
    about:
      "Goes up as a bright ring that runs out of the tank. A weak one has static over it and a rim that jitters. It comes down by falling in to a spark."
  }
];

const SKIES = [
  { id: "plain", name: "Day" },
  { id: "sunset", name: "Sunset" },
  { id: "stars", name: "Night" }
] as const satisfies readonly { id: Sky; name: string }[];
type ShownSky = (typeof SKIES)[number]["id"];
const SIZES = [
  { id: "close", name: "Close-up ×3" },
  { id: "closer", name: "Close-up ×6" },
  { id: "big", name: "Big screen" },
  { id: "phone", name: "Phone, 390 px" }
] as const;
type Size = (typeof SIZES)[number]["id"];

const SPEEDS = [
  { id: "1", name: "As in the game" },
  { id: "0.25", name: "Slow, ×¼" },
  { id: "0", name: "Still" }
] as const;
type Speed = (typeof SPEEDS)[number]["id"];

/** The five shields, in the order of the shop, and the tanks that have them in the middle of the field. */
const SHIELDS = ["mag-deflector", "shield", "force-shield", "heavy-shield", "super-mag"] as const;
const FOCUS = [
  { id: "0", name: "Mag Deflector" },
  { id: "1", name: "Shield" },
  { id: "2", name: "Force Shield" },
  { id: "3", name: "Heavy Shield" },
  { id: "4", name: "Super Mag" }
] as const;
type Focus = (typeof FOCUS)[number]["id"];

const NAMES = ["Mag", "Shield", "Force", "Heavy", "Super Mag", "Ann", "Bo", "Cy", "Di", "Ed"];
const PLAYERS: PlayerInfo[] = NAMES.map((name, id) => ({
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

/** Where the five tanks in the middle stand, and the others. */
const MIDDLE = [440, 520, 600, 680, 770];
const OTHERS = [110, 230, 960, 1070, 1180];
const ANGLES = [70, 115, 60, 100, 80, 45, 135, 60, 120, 90];

/**
 * The game's own large field, with ten tanks that have shields up: the five kinds side by side in the middle, the
 * Shield on a slope so that its bubble goes into the dirt, and the Heavy Shield beside a knoll.
 */
function makeField(sky: Sky): FieldState {
  const seed = 475;
  const widths = Object.fromEntries(PLAYERS.map(({ id, tank }) => [id, TANK_WIDTHS[tank]]));
  const scenery = { sky, ground: "grass" as const, seed };
  const ids = PLAYERS.map(({ id }) => id);
  const field = createField(ids, createRandom(seed), 0, "none", widths, "large", DEFAULT_LAND, scenery);
  const smooth = (x: number, from: number, to: number) => {
    const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
    return t * t * (3 - 2 * t);
  };
  // The middle of the field is shaped by hand: a slope down through the Shield, and a knoll beside the Heavy Shield
  const [from, to] = [field.terrain[360][0], field.terrain[850][0]];
  for (let x = 360; x <= 850; x++) {
    // From the ground on the left to that on the right, and the slope and the knoll on it
    let ground = from + ((to - from) * (x - 360)) / 490 + 20;
    ground -= 45 * (1 - smooth(x, 470, 570));
    ground -= 34 * smooth(x, 697, 712) * (1 - smooth(x, 735, 760));
    const blend = smooth(x, 360, 420) * (1 - smooth(x, 790, 850));
    const was = field.terrain[x][0];
    field.terrain[x] = [Math.round(was + (ground - was) * blend), field.height];
  }
  field.tanks = PLAYERS.map(({ id }) => {
    const kind = SHIELDS[id % SHIELDS.length];
    const shield = findAccessory(kind)!;
    const x = id < 5 ? MIDDLE[id] : OTHERS[id - 5];
    const width = widths[id];
    const tank: TankState = {
      id,
      x,
      y: standBelow(field.terrain, x, width / 2, 0, field.height),
      angle: ANGLES[id],
      power: 500,
      energy: 100,
      width,
      shield: shield.strength,
      shieldMax: shield.strength,
      ...(shield.deflects ? { deflects: true } : {}),
      ...(shield.repels ? { repels: shield.repels } : {}),
      ...(shield.laserproof ? { laserproof: true } : {})
    } as TankState;
    return tank;
  });
  return field;
}

/** How long one round of what the page shows is, in milliseconds: then it begins again. */
const CYCLE = 10000;

/** An angle from which a projectile comes in, from above: clockwise from the right, so upwards is -π/2. */
const fromAbove = (id: number, n: number) => -Math.PI / 2 + (hash(id, n, 4750) - 0.5) * 1.8;

/**
 * What happens to the shield of a tank at a time of the round of the page: it goes up, is hit, throws a projectile
 * back (a Force Shield; the others are hit once more), weakens, is hit again and comes down.
 */
function momentOf(id: number, time: number, at: number): ShieldMoment {
  const moment: ShieldMoment = { time, left: 1, grow: 1, fall: 0, hits: [], bounce: null };
  // The tanks do not all do it at once
  const t = at - (id % 5) * 90;
  const hitAt = (when: number, n: number) => ({ angle: fromAbove(id, n), age: t - when, key: id * 31 + n });
  const [up, full, weak, falls] = [900, 5600, 7600, 8600];
  if (t < up) moment.grow = Math.max(0, t / up);
  else if (t < full) moment.left = 1 - (0.6 * (t - up)) / (full - up);
  else if (t < weak) moment.left = 0.12;
  else {
    moment.left = 0.12;
    moment.fall = Math.min(1, (t - weak) / (falls - weak));
  }
  moment.hits = [hitAt(1700, 0), hitAt(6400, 2)];
  if (id % 5 === 2) {
    // As the game draws it: the projectile turns at once where it meets the shield, and the dent springs out from there
    const contact = 3600;
    moment.bounce = {
      angle: fromAbove(id, 7),
      age: t < contact ? t - contact : t - contact + BOUNCE_PRESS[GAME_LOOKS.bounce],
      key: id
    };
  } else moment.hits.push(hitAt(3600, 1));
  return moment;
}

/** The frames a second and the longest frame of the last second. */
function FrameRate() {
  const [rate, setRate] = useState({ fps: 0, worst: 0 });
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let shown = last;
    let times: number[] = [];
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
  return (
    <span className="shields__rate" data-fps={rate.fps}>
      {rate.fps} frames a second, longest frame {rate.worst} ms
    </span>
  );
}

function Choice<T extends string>({
  label,
  options,
  value,
  onChange
}: {
  label: string;
  options: readonly { id: T; name: string; letter?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="shields__choice" role="group" aria-label={label}>
      <span className="shields__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === value ? "shields__button shields__button--on" : "shields__button"}
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.letter ? `${option.letter} · ${option.name}` : option.name}
        </button>
      ))}
    </div>
  );
}

const titleOf = (looks: readonly Look<string>[], id: string) => {
  const look = looks.find((each) => each.id === id)!;
  return `${look.letter} · ${look.name}`;
};

/** Whether the page asks for little motion. */
const calm = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * A trial of the shields as bubbles (issue 475): the looks of a shield that is weak, goes up and comes down, each beside
 * the others and beside how the game draws the shields now. Not linked from anywhere.
 */
export default function ShieldsPreview() {
  const [sky, setSky] = useState<ShownSky>("plain");
  const [size, setSize] = useState<Size>("close");
  const [focus, setFocus] = useState<Focus>("2");
  const [soft, setSoft] = useState(calm);
  // The drawing of each frame reads it here
  const still = useRef(soft);
  still.current = soft;
  // The pane shown in the whole window, by its place, or null for none
  const [full, setFull] = useState<number | null>(null);
  // The clock of the page: the time of day, so that every screen shows the same; "Again" starts its round anew. Slower,
  // it goes on from where it was at the pace chosen
  const clock = useRef({ zero: 0, from: 0, pace: 1 });
  const timeNow = () => clock.current.from + (Date.now() - clock.current.zero) * clock.current.pace;
  const [speed, setSpeed] = useState<Speed>("1");
  const again = () => {
    clock.current = { zero: Date.now(), from: 0, pace: clock.current.pace };
  };
  const changeSpeed = (to: Speed) => {
    clock.current = { zero: Date.now(), from: timeNow(), pace: Number(to) };
    setSpeed(to);
  };
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key !== "r" && event.key !== "R" && event.key !== " ") return;
      if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLInputElement) return;
      event.preventDefault();
      again();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const field = useMemo(() => makeField(sky), [sky]);
  const action = useMemo(noAction, []);

  const panes = useMemo(() => {
    const trialOf = (looks: ShieldLooks): ShieldTrial => ({
      draw: (context, stage) => {
        const time = timeNow();
        const moment = momentOf(stage.tank.id, time, time % CYCLE);
        drawShieldDraft(context, { ...stage, soft: still.current }, looks, moment);
      }
    });
    return [
      { title: "0 · Now", shields: trialOf(GAME_LOOKS) },
      ...LIVES.map(({ id }) => ({
        title: `Weak, up and down ${titleOf(LIVES, id)}`,
        shields: trialOf({ ...GAME_LOOKS, life: id })
      }))
    ];
  }, []);

  const tank = field.tanks[Number(focus)];
  // A close-up is the field of a big screen, three times as large, around one of the five: names and all as they are
  const zoomed = size === "closer" ? 6 : 3;
  const zoom =
    size === "close" || size === "closer"
      ? {
          left: `calc(50% - ${((zoomed * tank.x) / field.width) * 100}%)`,
          top: `calc(58% - ${((zoomed * (tank.y - 20)) / field.height) * 100}%)`,
          width: `${zoomed * 100}%`
        }
      : undefined;
  const chosen = panes[Math.min(full ?? panes.length - 1, panes.length - 1)];
  const shown = (
    <>
      <Choice label="Sky" options={SKIES} value={sky} onChange={setSky} />
      <Choice label="Size" options={SIZES} value={size} onChange={setSize} />
      {zoom && <Choice label="Look at" options={FOCUS} value={focus} onChange={setFocus} />}
      <Choice label="Speed" options={SPEEDS} value={speed} onChange={changeSpeed} />
    </>
  );
  const replay = (
    <button type="button" className="shields__button" onClick={again} title="Or press R or the space bar">
      Again (R)
    </button>
  );
  const calmer = (
    <label className="shields__check">
      <input type="checkbox" checked={soft} onChange={(event) => setSoft(event.target.checked)} /> Reduced motion
    </label>
  );
  return (
    <section className="shields">
      <h2>Shields as bubbles</h2>
      <p className="shields__note">
        Issue 475. A trial page. Chosen and in the game: the bubble B · Energy (a glowing rim with bands of light
        drifting down over it, and six-sided cells on the thick shields), the hit B · Crackle (sparks of electricity
        round the rim) and the bounce of the Force Shield C · Jelly (a dent, then the bubble wobbles like jelly). What
        is still to be chosen is a shield that is weak, goes up and comes down: its drafts are shown with the rest as
        chosen. Ten tanks have their shields up: the five kinds side by side in the middle of the field (named after
        their shields), on a slope where the bubbles meet the dirt, and five more. Each shield goes up, is hit, weakens,
        is hit again and comes down; the Force Shield throws a projectile back. Where a shield is and what it does stay
        as in the game; only how it looks changes, in the colours of the original.
      </p>
      <div className="shields__controls">
        {shown}
        <div className="shields__choice">
          {replay}
          <button type="button" className="shields__button" onClick={() => setFull(panes.length - 1)}>
            The whole window
          </button>
          {calmer}
          <FrameRate />
        </div>
      </div>
      {full !== null && (
        <>
          <Field key={sky} field={field} players={PLAYERS} action={action} shields={chosen.shields} />
          <div className="shields__over">
            <details>
              <summary>Choices</summary>
              {shown}
            </details>
            <div className="shields__choice">
              <button type="button" className="shields__button" onClick={() => setFull(null)}>
                Back
              </button>
              <span className="shields__label">{chosen.title}</span>
              {replay}
              {calmer}
              <FrameRate />
            </div>
          </div>
        </>
      )}
      {full === null && (
        <div className={`shields__panes shields__panes--${size}`}>
          {panes.map((pane, place) => (
            <figure
              key={pane.title}
              className="shields__pane"
              style={{ "--shape": `${field.width} / ${field.height}` } as React.CSSProperties}
            >
              <figcaption>
                {pane.title}{" "}
                <button type="button" className="shields__button shields__small" onClick={() => setFull(place)}>
                  Whole window
                </button>
              </figcaption>
              <div className={zoom ? "shields__window" : undefined}>
                <div className={zoom ? "shields__zoom" : undefined} style={zoom}>
                  <Field key={sky} field={field} players={PLAYERS} action={action} boxed shields={pane.shields} />
                </div>
              </div>
            </figure>
          ))}
        </div>
      )}
      <ul className="shields__about">
        {LIVES.map((look) => (
          <li key={look.id}>
            <strong>{`Weak, up and down ${look.letter} · ${look.name}:`}</strong> {look.about}
          </li>
        ))}
        <li>
          <strong>0 · Now:</strong> the game as it is now: the bubble of energy, fainter the less is left, as the
          original darkens its ring; a hit crackles round the rim and the Force Shield wobbles like jelly when it throws
          a projectile back; a shield is there or not at once.
        </li>
        <li>
          <strong>Frame rate:</strong> <span className="shields__measured">{MEASURED}</span>
        </li>
      </ul>
    </section>
  );
}

/** What was measured of the frame rate, written here when the page was made. */
const MEASURED =
  "Measured on 20 December 2026 in Chrome 159 (headless, on Windows), the page as a phone of 390 × 844 with 3 pixels to a point, the processor slowed 4 times (the throttling of the DevTools), in the whole window with the ten shielded tanks going through the round of this page (up, hit, the Force Shield throwing a projectile back, weak, hit, down), 8 seconds each, three times. The game as it is now drawn, with Crackle and Jelly: 103 to 132 frames a second, by day and at night alike; once 42, by day, which did not come again and was likely the computer busy with something else. The drafts beside it: A · Flicker and burst 101 to 124, B · Scan and gaps 97 to 132, C · Static and collapse 105 to 129. Before Crackle and Jelly the bubble alone gave 118 to 145, its first draft 64 to 105 and the ring before it 99 to 104. The longest frame was mostly 18 to 49 ms, a few times 115 to 346. A headless browser is not held to 60 by a screen, and the numbers vary with what else the computer does; not measured on a real phone.";
