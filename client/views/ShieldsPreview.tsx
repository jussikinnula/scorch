import React, { useEffect, useMemo, useRef, useState } from "react";

import { FieldState, PlayerInfo, Sky, TankState, TANK_TYPES } from "../../shared/protocol";
import { findAccessory } from "../../shared/accessories";
import { createField, TANK_WIDTHS } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_LAND, standBelow } from "../../shared/sim/terrain";
import Field, { noAction, ShieldTrial } from "../components/Field";
import {
  BounceLook,
  BubbleLook,
  drawShieldDraft,
  HitLook,
  LifeLook,
  ShieldLooks,
  ShieldMoment
} from "../components/shieldTrial";
import { hash } from "../components/stormCloud";
import "./shieldsPreview.css";

type Look<T extends string> = { id: T; letter: string; name: string; about: string };

/** The looks of the bubble to choose from (issue 475). */
const BUBBLES: Look<BubbleLook>[] = [
  {
    id: "glass",
    letter: "A",
    name: "Glass",
    about:
      "A clear sphere of glass in the colour of the shield: clear in the middle and denser to its rim, a glint of the sky at its upper left and a faint crescent of light inside its far side. A thick shield has a second rim. The Mag Deflector keeps its two bars as the poles of a magnet, with field lines between them under a low dome."
  },
  {
    id: "energy",
    letter: "B",
    name: "Energy",
    about:
      "A field of force: a glowing rim, bands of light that drift down over it, and a net of six-sided cells on the thick ones (Heavy Shield, Super Mag). At night it glows. The field lines of the Mag Deflector flow from pole to pole."
  },
  {
    id: "globe",
    letter: "C",
    name: "Globe",
    about:
      "The sphere is drawn as a globe tipped towards the one who looks: lines of latitude and longitude that turn slowly, the far halves fainter, a shadow on its lower side and the glint. The most clearly 3D. The field lines of the Mag Deflector turn round the axis between its poles."
  },
  {
    id: "soap",
    letter: "D",
    name: "Soap bubble",
    about:
      "A thin film: the colours of a soap bubble turning slowly round its rim, mixed with the colour of the shield, and the bright window that a bubble reflects. The lightest of the four."
  }
];
const HITS: Look<HitLook>[] = [
  {
    id: "ripple",
    letter: "A",
    name: "Ripple",
    about: "Rings run out over the bubble from where it was struck, and the rim lights up as they pass."
  },
  {
    id: "crackle",
    letter: "B",
    name: "Crackle",
    about: "Sparks of electricity run round the rim both ways from the hit, and a few jump into the bubble."
  },
  {
    id: "cells",
    letter: "C",
    name: "Cells",
    about: "Six-sided cells light up round the hit and a wave of them runs out over the bubble and fades."
  },
  {
    id: "shock",
    letter: "D",
    name: "Shock",
    about: "The whole bubble shakes, a bright wave runs round the rim to the far side, and sparks fly off."
  }
];
const BOUNCES: Look<BounceLook>[] = [
  {
    id: "membrane",
    letter: "A",
    name: "Membrane",
    about: "The bubble dents under the projectile, springs out past round and back a few times, and flings it back."
  },
  {
    id: "trampoline",
    letter: "B",
    name: "Trampoline",
    about:
      "A deep, wide dent that squashes the whole bubble and bulges it out at the sides, a slow boing, and the projectile thrown back faster than it came."
  },
  {
    id: "jelly",
    letter: "C",
    name: "Jelly",
    about: "A dent, and after it the bubble wobbles as jelly, in two and three waves round it, for a second."
  }
];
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

const COMPARE = [
  { id: "bubbles", name: "Bubbles" },
  { id: "hits", name: "A hit" },
  { id: "bounce", name: "Force Shield bounce" },
  { id: "life", name: "Weak, up and down" },
  { id: "all", name: "The chosen ones beside now" }
] as const;
type Compare = (typeof COMPARE)[number]["id"];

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
const CYCLES: Record<Compare, number> = { bubbles: 6000, hits: 5000, bounce: 4000, life: 7000, all: 10000 };

/** An angle from which a projectile comes in, from above: clockwise from the right, so upwards is -π/2. */
const fromAbove = (id: number, n: number) => -Math.PI / 2 + (hash(id, n, 4750) - 0.5) * 1.8;

/** What happens to the shield of a tank at a time of the round of the page. */
function momentOf(compare: Compare, id: number, time: number, at: number): ShieldMoment {
  const moment: ShieldMoment = { time, left: 1, grow: 1, fall: 0, hits: [], bounce: null };
  // The tanks do not all do it at once
  const t = at - (id % 5) * 90;
  const hitAt = (when: number, n: number) => ({ angle: fromAbove(id, n), age: t - when, key: id * 31 + n });
  if (compare === "hits") moment.hits = [hitAt(900, 0), hitAt(3000, 1)];
  // Only the Force Shield throws a projectile back: the others are seen beside it as they are
  if (compare === "bounce" && id % 5 === 2) moment.bounce = { angle: fromAbove(id, 7), age: t - 1300, key: id };
  if (compare === "life" || compare === "all") {
    const [up, full, weak, falls, down] =
      compare === "life" ? [900, 2200, 4400, 5400, 6100] : [900, 5600, 7600, 8600, 9300];
    if (t < up) moment.grow = Math.max(0, t / up);
    else if (t < full)
      moment.left = compare === "life" ? 1 - (0.88 * (t - up)) / (full - up) : 1 - (0.6 * (t - up)) / (full - up);
    else if (t < weak) moment.left = 0.12;
    else if (t < falls) {
      moment.left = 0.12;
      moment.fall = (t - weak) / (falls - weak);
    } else moment.fall = 1;
    if (t >= falls && t < down) moment.fall = Math.min(1, (t - weak) / (falls - weak));
  }
  if (compare === "all") {
    moment.hits = [hitAt(1700, 0), hitAt(6400, 2)];
    if (id % 5 === 2) moment.bounce = { angle: fromAbove(id, 7), age: t - 3600, key: id };
    else moment.hits.push(hitAt(3600, 1));
  }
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

const NOW: ShieldLooks = { bubble: "now", hit: "now", bounce: "now", life: "now" };

/** Whether the page asks for little motion. */
const calm = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * A trial of the shields as bubbles (issue 475): the looks of the bubble, of a hit, of the Force Shield throwing a
 * projectile back and of a shield that is weak, goes up and comes down, each beside the others and beside how the
 * game draws them now. Not linked from anywhere.
 */
export default function ShieldsPreview() {
  const [compare, setCompare] = useState<Compare>("bubbles");
  const [bubble, setBubble] = useState<BubbleLook>("glass");
  const [hit, setHit] = useState<HitLook>("ripple");
  const [bounce, setBounce] = useState<BounceLook>("membrane");
  const [life, setLife] = useState<LifeLook>("flicker");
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
        const at = time % CYCLES[compare];
        const moment = momentOf(compare, stage.tank.id, time, at);
        drawShieldDraft(context, { ...stage, soft: still.current }, looks, moment);
      }
    });
    const chosen: ShieldLooks = { bubble, hit, bounce, life };
    const before = { title: "0 · Now", shields: trialOf(NOW) };
    const each = <T extends string>(looks: Look<T>[], name: string, part: keyof ShieldLooks) =>
      looks.map(({ id }) => ({
        title: `${name} ${titleOf(looks, id)}`,
        shields: trialOf({ ...chosen, [part]: id })
      }));
    if (compare === "bubbles") return [before, ...each(BUBBLES, "Bubble", "bubble")];
    if (compare === "hits") return [before, ...each(HITS, "Hit", "hit")];
    if (compare === "bounce") return [before, ...each(BOUNCES, "Bounce", "bounce")];
    if (compare === "life") return [before, ...each(LIVES, "Weak, up and down", "life")];
    return [
      before,
      {
        title: `${titleOf(BUBBLES, bubble)}, hit ${titleOf(HITS, hit)}, bounce ${titleOf(BOUNCES, bounce)}, ${titleOf(LIVES, life)}`,
        shields: trialOf(chosen)
      }
    ];
  }, [compare, bubble, hit, bounce, life]);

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
  const looks = (
    <>
      <Choice label="Bubble" options={BUBBLES} value={bubble} onChange={setBubble} />
      <Choice label="Hit" options={HITS} value={hit} onChange={setHit} />
      <Choice label="Bounce" options={BOUNCES} value={bounce} onChange={setBounce} />
      <Choice label="Weak, up, down" options={LIVES} value={life} onChange={setLife} />
    </>
  );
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
        Issue 475. A trial page: nothing of this is in the game yet. Ten tanks have their shields up: the five kinds
        side by side in the middle of the field (named after their shields), the Shield on a slope so that its bubble
        meets the dirt, and five more. Where a shield is and what it does stay as in the game; only how it looks
        changes, in the colours of the original. The drafts can be mixed: the choices below are used for all but what is
        compared.
      </p>
      <div className="shields__controls">
        <Choice label="Compare" options={COMPARE} value={compare} onChange={setCompare} />
        {looks}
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
              <Choice label="Compare" options={COMPARE} value={compare} onChange={setCompare} />
              {looks}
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
        {[
          { name: "Bubble", looks: BUBBLES },
          { name: "Hit", looks: HITS },
          { name: "Bounce", looks: BOUNCES },
          { name: "Weak, up and down", looks: LIVES }
        ].flatMap(({ name, looks }) =>
          (looks as readonly Look<string>[]).map((look) => (
            <li key={name + look.id}>
              <strong>{`${name} ${look.letter} · ${look.name}:`}</strong> {look.about}
            </li>
          ))
        )}
        <li>
          <strong>0 · Now:</strong> the ring of the original, smooth, darker the less is left; a hit and a bounce show
          only the projectile, and a shield is there or not at once.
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
  "Measured on 20 December 2026 in Chrome 159 (headless, on Windows), the page as a phone of 390 × 844 with 3 pixels to a point, the processor slowed 4 times (the throttling of the DevTools), in the whole window with the ten shielded tanks and the chosen ones beside now running, 8 seconds each, twice. 0 · Now: 99 to 104 frames a second. With the hit Ripple, the bounce Membrane and the flicker: Glass 90 to 110, Energy 64 to 105, Globe 78 to 107, Soap bubble 86 to 121. Energy with the hit Crackle 81 to 92, Cells 76 to 99, Shock 66 to 103. The longest frame was 30 to 85 ms. A headless browser is not held to 60 by a screen, and the numbers vary with what else the computer does; not measured on a real phone.";
