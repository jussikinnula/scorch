import React, { useEffect, useMemo, useRef, useState } from "react";

import { FieldState, PlayerInfo, Sky, TANK_TYPES, TankState, TankType } from "../../shared/protocol";
import { createField, TANK_HEIGHT, TANK_WIDTHS } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { fallSeconds } from "../../shared/sim/shots";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import { PLAYER_COLORS, playerColor } from "../colors";
import Field, { drawFlatParachute, noAction } from "../components/Field";
import { CanopyColour, CanopyLook, drawParachute, Landing, ParachuteTrial } from "../components/parachute";
import { drawTankBody } from "../tankPaint";
import { TANK_NAMES } from "../tanks";
import "./parachutesPreview.css";

type LookId = CanopyLook | "now";

/** The looks to choose from (issue 312). */
const LOOKS: { id: LookId; letter: string; name: string; about: string }[] = [
  {
    id: "now",
    letter: "0",
    name: "Now",
    about: "A flat white canopy with three lines, there at once and gone at once."
  },
  {
    id: "panels",
    letter: "A",
    name: "Two panels",
    about: "The shape of the original in cloth: two wide panels whose hem rises between the three lines."
  },
  {
    id: "round",
    letter: "B",
    name: "Round, from the side",
    about: "A round canopy of many gores that billow a little between their seams, with a scalloped hem."
  },
  {
    id: "below",
    letter: "C",
    name: "Round, from below",
    about: "The same seen a little from below: the far side of the hem hangs lower, and the shadow inside is seen."
  },
  {
    id: "billowed",
    letter: "D",
    name: "Billowed",
    about: "Fewer gores that billow far out, with deep folds between them, as a cargo parachute."
  }
];

const COLOURS: { id: CanopyColour; text: string }[] = [
  { id: "white", text: "White, as the original" },
  { id: "canvas", text: "Unbleached" },
  { id: "gores", text: "Every other gore in the player's colour" },
  { id: "band", text: "A band in the player's colour" },
  { id: "whole", text: "All in the player's colour" }
];

const LANDINGS: { id: Landing; text: string }[] = [
  { id: "gone", text: "Gone at once, as now" },
  { id: "pulled", text: "The tank pulls it in" },
  { id: "sinks", text: "Sinks together to a side" }
];

const SKIES: { id: Sky; name: string }[] = [
  { id: "plain", name: "Plain" },
  { id: "shaded", name: "Shaded" },
  { id: "sunset", name: "Sunset" },
  { id: "storm", name: "Storm" },
  { id: "stars", name: "Night" }
];

const WINDS = [
  { id: "0", text: "Calm" },
  { id: "30", text: "30" },
  { id: "100", text: "100 →" },
  { id: "-100", text: "← 100" },
  { id: "300", text: "300 →" }
] as const;

/** A tank of a strip: its type, its colour by the number of the player, and what else it has. */
interface Shown extends Partial<Pick<TankState, "energy" | "shield" | "shieldMax" | "deflects" | "repels">> {
  type: TankType;
  id: number;
  left: boolean;
  name?: string;
}

/** How much room each tank of a strip has, in pixels of the field. */
const SLOT = 56;

/**
 * A narrow field with a row of tanks over gently rolling ground, seen close.
 *
 * @param air How high over the ground each tank is: none stands on it.
 */
function strip(row: readonly Shown[], sky: Sky, seed: number, height: number, air: (i: number) => number): FieldState {
  const width = SLOT * row.length;
  const ground = (x: number) => Math.round(height - 14 + 3 * Math.sin(x / 31 + seed) + 2 * Math.sin(x / 13));
  const tops = Array.from({ length: width }, (_, x) => ground(x));
  const tanks = row.map(({ type, id, left, energy = 100, shield = 0, shieldMax = 0, deflects, repels }, i) => {
    const x = SLOT * (i + 0.5);
    const half = TANK_WIDTHS[type] / 2 + 2;
    const level = ground(x);
    for (let at = Math.max(0, Math.floor(x - half)); at <= Math.ceil(x + half); at++) tops[at] = level;
    const angle = left ? 125 : 55;
    const width = TANK_WIDTHS[type];
    return { id, x, y: level - air(i), angle, power: 500, energy, shield, shieldMax, deflects, repels, width };
  });
  return {
    width,
    height,
    terrain: tops.map((top) => [top, height]),
    tanks,
    wind: 0,
    walls: "none",
    scenery: { sky, ground: "earth", seed }
  };
}

const playersOf = (row: readonly Shown[]): PlayerInfo[] =>
  row.map(({ type, id, name = "" }) => ({
    id,
    name,
    connected: true,
    wins: 0,
    money: 0,
    score: 0,
    interest: 0,
    tank: type,
    team: id
  }));

interface StripProps {
  title: string;
  row: readonly Shown[];
  sky: Sky;
  seed: number;
  wind: number;
  trial: ParachuteTrial;
}

/** Tanks that hang in the air under their parachutes, so that the parachute can be looked at. */
function Hanging({ title, row, sky, seed, wind, trial }: StripProps) {
  const field = useMemo(() => strip(row, sky, seed, 92, () => 16), [row, sky, seed]);
  const players = useMemo(() => playersOf(row), [row]);
  const action = useMemo(() => noAction(), [field]);
  const held = useMemo(() => ({ ...trial, hang: new Set(row.map(({ id }) => id)) }), [trial, row]);
  return (
    <figure className="chutes__pane" style={{ "--shape": `${field.width} / ${field.height}` } as React.CSSProperties}>
      <figcaption>{title}</figcaption>
      <Field field={field} players={players} action={action} wind={wind} boxed parachuteTrial={held} />
    </figure>
  );
}

/** How long the tanks are held before they come down again, and stand after the landing, in seconds. */
const HELD = 0.9;
const STOOD = 1.6;

/**
 * Whether the tanks are down: they are lifted and let fall again and again, with time to see the landing.
 *
 * @param fall The longest fall, in pixels of the field.
 */
function useDrops(fall: number, speed: number) {
  const [down, setDown] = useState(false);
  useEffect(() => {
    const wait = down ? (fallSeconds(fall, true) + STOOD) / speed : HELD;
    const timer = setTimeout(() => setDown(!down), wait * 1000);
    return () => clearTimeout(timer);
  }, [down, fall, speed]);
  return down;
}

/** Tanks that come down under their parachutes again and again, each from a height of its own. */
function Drop({ title, row, sky, seed, wind, trial, falls }: StripProps & { falls: readonly number[] }) {
  const HEIGHT = 190;
  const down = useDrops(Math.max(...falls), trial.speed ?? 1);
  const ground = useMemo(() => strip(row, sky, seed, HEIGHT, () => 0), [row, sky, seed]);
  const players = useMemo(() => playersOf(row), [row]);
  const action = useMemo(() => noAction(), [ground]);
  const field = useMemo(
    () => ({
      ...ground,
      tanks: ground.tanks.map((tank, i) => (down ? tank : { ...tank, y: tank.y - falls[i % falls.length] }))
    }),
    [ground, down, falls]
  );
  if (down) for (const tank of ground.tanks) action.parachutes.set(tank.id, tank.y);
  return (
    <figure className="chutes__pane" style={{ "--shape": `${field.width} / ${field.height}` } as React.CSSProperties}>
      <figcaption>{title}</figcaption>
      <Field field={field} players={players} action={action} wind={wind} boxed parachuteTrial={trial} />
    </figure>
  );
}

/** How large a pixel of the large field is on each screen, in pixels of the screen. */
const SCREENS = [
  { name: "Phone (844 × 390, 3 pixels to a point)", scale: 1.625 },
  { name: "Desktop (1920 × 1080)", scale: 1.5 },
  { name: "4K (3840 × 2160)", scale: 3 }
];

/** The colour of each sky behind the tanks that are drawn in the pixels of a screen: about that of its middle. */
const BEHIND: Record<string, string> = {
  plain: "#7d9fd4",
  shaded: "#9db8de",
  sunset: "#d98a5a",
  storm: "#3a4150",
  stars: "#05060f"
};

/** The parachutes in the very pixels of a screen, and under it the same enlarged so that each pixel is seen. */
function TrueSize({
  name,
  scale,
  row,
  sky,
  trial
}: {
  name: string;
  scale: number;
  row: readonly Shown[];
  sky: Sky;
  trial: ParachuteTrial;
}) {
  const small = useRef<HTMLCanvasElement>(null);
  const large = useRef<HTMLCanvasElement>(null);
  const width = Math.round(SLOT * row.length * scale);
  const height = Math.round(44 * scale);
  useEffect(() => {
    for (const canvas of [small.current, large.current]) {
      const context = canvas?.getContext("2d");
      if (!context) continue;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.fillStyle = BEHIND[sky] ?? "#7d9fd4";
      context.fillRect(0, 0, width, height);
      row.forEach(({ type, id, left }, i) => {
        const x = SLOT * (i + 0.5);
        drawTankBody(context, type, x, 40, playerColor(id), left ? 125 : 55);
        if (trial.look === "now") drawFlatParachute(context, { x, y: 40 });
        else
          drawParachute(context, x, 40 - TANK_HEIGHT, playerColor(id), { ...trial, look: trial.look }, undefined, sky);
      });
    }
  }, [row, scale, sky, trial, width, height]);
  return (
    <figure className="chutes__pane">
      <figcaption>{name}</figcaption>
      <canvas
        ref={small}
        className="chutes__true"
        width={width}
        height={height}
        style={{ width: width / (window.devicePixelRatio || 1) }}
        aria-hidden="true"
      />
      <canvas
        ref={large}
        className="chutes__true chutes__true--large"
        width={width}
        height={height}
        aria-hidden="true"
      />
    </figure>
  );
}

/** Ten tanks on the game's own large field, to see the parachutes at their size and measure the frame rate. */
const TEN_ENERGIES = [100, 80, 60, 45, 40, 30, 22, 15, 10, 100];
const TEN: Shown[] = TEN_ENERGIES.map((energy, id) => ({
  type: TANK_TYPES[id % TANK_TYPES.length],
  id,
  left: id % 2 === 1,
  energy,
  name: TANK_NAMES[TANK_TYPES[id % TANK_TYPES.length]]
}));
/** How far each of the ten comes down, in pixels of the field. */
const TEN_FALLS = [150, 90, 200, 60, 120, 180, 40, 140, 100, 170];

function tenField(sky: Sky, seed: number): FieldState {
  const widths = Object.fromEntries(TEN.map(({ id, type }) => [id, TANK_WIDTHS[type]]));
  const ids = TEN.map(({ id }) => id);
  const field = createField(ids, createRandom(seed), 0, "none", widths, "large", DEFAULT_LAND, {
    sky,
    ground: "earth",
    seed
  });
  return { ...field, tanks: field.tanks.map((tank) => ({ ...tank, energy: TEN[tank.id].energy ?? 100 })) };
}

/** The ten over the whole window, coming down again and again. */
function Ten({ sky, seed, wind, trial }: { sky: Sky; seed: number; wind: number; trial: ParachuteTrial }) {
  const down = useDrops(Math.max(...TEN_FALLS), trial.speed ?? 1);
  const ground = useMemo(() => tenField(sky, seed), [sky, seed]);
  const players = useMemo(() => playersOf(TEN), []);
  const action = useMemo(() => noAction(), [ground]);
  const field = useMemo(
    () => ({
      ...ground,
      tanks: ground.tanks.map((tank) => (down ? tank : { ...tank, y: Math.max(40, tank.y - TEN_FALLS[tank.id]) }))
    }),
    [ground, down]
  );
  if (down) for (const tank of ground.tanks) action.parachutes.set(tank.id, tank.y);
  return <Field field={field} players={players} action={action} wind={wind} parachuteTrial={trial} />;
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
  chosen,
  onChoose
}: {
  label: string;
  options: readonly { id: T; text: string }[];
  chosen: T;
  onChoose: (id: T) => void;
}) {
  return (
    <div className="chutes__choice" role="group" aria-label={label}>
      <span className="chutes__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === chosen ? "chutes__button chutes__button--on" : "chutes__button"}
          aria-pressed={option.id === chosen}
          onClick={() => onChoose(option.id)}
        >
          {option.text}
        </button>
      ))}
    </div>
  );
}

const YES_NO = [
  { id: "yes", text: "Yes" },
  { id: "no", text: "No, as now" }
] as const;

const SHIELDS = [
  { shield: 100, shieldMax: 100 },
  { shield: 40, shieldMax: 100 },
  { shield: 200, shieldMax: 200 },
  { shield: 100, shieldMax: 100, deflects: true },
  { shield: 100, shieldMax: 100, repels: 10 },
  { shield: 60, shieldMax: 200 },
  { shield: 30, shieldMax: 100, deflects: true }
];
const HURT = [85, 60, 45, 35, 24, 15, 5];
const FALLS = [150, 110, 70, 40, 20, 8, 130];

/**
 * A trial of parachutes of cloth (issue 312): every look under each other over all seven types of tank, and the
 * chosen one coming down, in the pixels of each screen, with a shield, on a hurt tank and in every colour; and ten
 * tanks coming down over the whole window. The look, the colour and each part of the motion are chosen apart. Not
 * linked from anywhere.
 */
export default function ParachutesPreview() {
  const [look, setLook] = useState<LookId>("below");
  const [colour, setColour] = useState<CanopyColour>("white");
  const [lines, setLines] = useState<"three" | "seams">("seams");
  const [opens, setOpens] = useState(true);
  const [sway, setSway] = useState<0 | 1 | 2>(1);
  const [leans, setLeans] = useState(true);
  const [landing, setLanding] = useState<Landing>("pulled");
  const [sky, setSky] = useState<Sky>("plain");
  const [wind, setWind] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [shift, setShift] = useState(0);
  const [seed, setSeed] = useState(312);
  const [full, setFull] = useState(false);
  const rate = useFrameRate();

  const trials = useMemo(
    () =>
      Object.fromEntries(
        LOOKS.map(({ id }) => [id, { look: id, colour, lines, opens, sway, leans, landing, speed }])
      ) as Record<LookId, ParachuteTrial>,
    [colour, lines, opens, sway, leans, landing, speed]
  );
  const trial = trials[look];
  const chosen = LOOKS.find(({ id }) => id === look)!;

  const rows = useMemo(() => {
    const every = TANK_TYPES.map((type, i): Shown => ({
      type,
      id: (i + shift) % PLAYER_COLORS.length,
      left: i % 2 === 1
    }));
    return {
      every,
      colours: PLAYER_COLORS.map((_, id): Shown => ({
        type: TANK_TYPES[(id + shift) % TANK_TYPES.length],
        id,
        left: id % 2 === 1
      })),
      hurt: every.map((tank, i) => ({ ...tank, energy: HURT[i], name: String(HURT[i]) })),
      shields: every.map((tank, i) => ({ ...tank, ...SHIELDS[i] })),
      named: every.map((tank, i) => ({ ...tank, name: `P${i + 1}` }))
    };
  }, [shift]);

  const lookChoice = (
    <Choice
      label="Look"
      options={LOOKS.map(({ id, letter, name }) => ({ id, text: `${letter} · ${name}` }))}
      chosen={look}
      onChoose={setLook}
    />
  );
  const speedChoice = (
    <Choice
      label="Speed"
      options={[
        { id: "1", text: "As in the game" },
        { id: "0.25", text: "Slow motion" }
      ]}
      chosen={String(speed)}
      onChoose={(id) => setSpeed(Number(id))}
    />
  );

  if (full)
    return (
      <section className="chutes">
        {/* Only the whole window draws while it is shown, so that its frame rate is its own */}
        <Ten sky={sky} seed={seed} wind={wind} trial={trial} />
        <div className="chutes__over">
          <button type="button" className="chutes__button" onClick={() => setFull(false)}>
            Back
          </button>
          {lookChoice}
          {speedChoice}
          <span className="chutes__rate" role="status">
            {rate.fps} frames a second, longest {rate.worst} ms
          </span>
        </div>
      </section>
    );

  const common = { sky, seed, wind };
  return (
    <section className="chutes">
      <h2>Parachutes</h2>
      <p className="chutes__note">
        Issue 312: a parachute of cloth. It is as wide and as high as the one of now, the tank comes down as fast as
        now, and the name and the energy bar stay over it. The look, the colour, the lines and each part of the motion
        are chosen apart. With less motion asked for from the device it does not sway: it only fades in and out.
      </p>
      <div className="chutes__controls">
        {lookChoice}
        <Choice label="Colour" options={COLOURS} chosen={colour} onChoose={setColour} />
        <Choice
          label="Lines"
          options={[
            { id: "three", text: "Three, as the original" },
            { id: "seams", text: "One from each seam" }
          ]}
          chosen={lines}
          onChoose={setLines}
        />
        <Choice
          label="Opens"
          options={YES_NO}
          chosen={opens ? "yes" : "no"}
          onChoose={(id) => setOpens(id === "yes")}
        />
        <Choice
          label="Sways"
          options={[
            { id: "0", text: "Not at all, as now" },
            { id: "1", text: "A little" },
            { id: "2", text: "More" }
          ]}
          chosen={String(sway)}
          onChoose={(id) => setSway(Number(id) as 0 | 1 | 2)}
        />
        <Choice
          label="Leans with the wind"
          options={YES_NO}
          chosen={leans ? "yes" : "no"}
          onChoose={(id) => setLeans(id === "yes")}
        />
        <Choice label="After the landing" options={LANDINGS} chosen={landing} onChoose={setLanding} />
        <Choice
          label="Sky"
          options={SKIES.map(({ id, name }) => ({ id, text: name }))}
          chosen={sky}
          onChoose={setSky}
        />
        <Choice label="Wind" options={WINDS} chosen={String(wind)} onChoose={(id) => setWind(Number(id))} />
        {speedChoice}
        <div className="chutes__choice">
          <button type="button" className="chutes__button" onClick={() => setShift((n) => n + 1)}>
            Other colours
          </button>
          <button type="button" className="chutes__button" onClick={() => setSeed((n) => n + 1)}>
            Another round
          </button>
          <button type="button" className="chutes__button" onClick={() => setFull(true)}>
            Ten tanks, whole window
          </button>
        </div>
      </div>
      <ul className="chutes__about">
        {LOOKS.map(({ id, letter, name, about }) => (
          <li key={id}>
            <strong>{`${letter} · ${name}:`}</strong> {about}
          </li>
        ))}
      </ul>

      <h3>{`${chosen.letter} · ${chosen.name}, coming down`}</h3>
      <p className="chutes__note">
        From high and from low: the lowest are falls as short as the ones that open a parachute in a game.
      </p>
      <div className="chutes__panes">
        <Drop
          title="Every type of tank, each from a height of its own"
          row={rows.named}
          falls={FALLS}
          trial={trial}
          {...common}
        />
      </div>

      <h3>Every look</h3>
      <div className="chutes__panes">
        {LOOKS.map(({ id, letter, name }) => (
          <Hanging key={id} title={`${letter} · ${name}`} row={rows.every} trial={trials[id]} {...common} />
        ))}
      </div>

      <h3>{`${chosen.letter} · ${chosen.name}, in the pixels of each screen`}</h3>
      <p className="chutes__note">
        On the large field. First as many pixels of this screen as the parachutes have there, then the same enlarged, so
        that what is left of the detail can be judged.
      </p>
      <div className="chutes__panes">
        {SCREENS.map(({ name, scale }) => (
          <TrueSize key={name} name={name} scale={scale} row={rows.every} sky={sky} trial={trial} />
        ))}
      </div>

      <h3>{`${chosen.letter} · ${chosen.name}, with what a tank can have on it`}</h3>
      <div className="chutes__panes">
        <Hanging title="Shields" row={rows.shields} trial={trial} {...common} />
        <Hanging title="Hurt: dents and smoke" row={rows.hurt} trial={trial} {...common} />
        <Hanging title="Every colour" row={rows.colours} trial={trial} {...common} />
      </div>
    </section>
  );
}
