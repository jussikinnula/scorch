import React, { useEffect, useMemo, useRef, useState } from "react";

import { FieldState, PlayerInfo, Sky, TANK_TYPES, TankState, TankType } from "../../shared/protocol";
import { createField, TANK_WIDTHS } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import { PLAYER_COLORS, playerColor } from "../colors";
import Field, { noAction } from "../components/Field";
import TankPicker from "../components/TankPicker";
import { TankLook } from "../tankPaint";
import { drawBarrels, drawTankBody, TANK_NAMES, TankTrial } from "../tanks";
import "./tanksPreview.css";

type LookId = TankLook | "none";

/** The looks to choose from (issue 303). */
const LOOKS: { id: LookId; letter: string; name: string; about: string }[] = [
  { id: "none", letter: "0", name: "Now", about: "Flat colour with a light edge on top and a darker one under." },
  {
    id: "metal",
    letter: "A",
    name: "Clean metal",
    about:
      "Only light and shadow: round forms, real wheels in their tracks and a gleam on fresh paint. No small detail."
  },
  {
    id: "plates",
    letter: "B",
    name: "Plates and rivets",
    about: "The same, built of plates: seams, rivets, hatches, louvres, slits and the links of the tracks."
  },
  {
    id: "worn",
    letter: "C",
    name: "Worn paint",
    about: "As B, used: duller paint with streaks and dust, chipped on the edges down to the metal."
  },
  {
    id: "battle",
    letter: "D",
    name: "Battle-worn",
    about: "As C, but more of it: matte, dusty and chipped all over, with deeper shadows."
  }
];

const SKIES: { id: Sky; name: string }[] = [
  { id: "plain", name: "Plain" },
  { id: "shaded", name: "Shaded" },
  { id: "sunset", name: "Sunset" },
  { id: "storm", name: "Storm" },
  { id: "stars", name: "Night" }
];

const FACINGS = [
  { id: "both", name: "In turns" },
  { id: "right", name: "Right" },
  { id: "left", name: "Left" }
] as const;
type Facing = (typeof FACINGS)[number]["id"];

/** A tank of a strip: its type, its colour by the number of the player, and what else it has. */
interface Shown extends Partial<Pick<TankState, "energy" | "shield" | "shieldMax" | "deflects" | "repels">> {
  type: TankType;
  id: number;
  left: boolean;
  name?: string;
  team?: number;
}

/** How much room each tank of a strip has, and how high a strip is, in pixels of the field. */
const SLOT = 52;
const STRIP_HEIGHT = 82;

/** A narrow field with a row of tanks on gently rolling ground, seen close, each on a level spot. */
function strip(row: readonly Shown[], sky: Sky, seed: number, height = STRIP_HEIGHT, deep = 16): FieldState {
  const width = SLOT * row.length;
  const ground = (x: number) => Math.round(height - deep + 3 * Math.sin(x / 31 + seed) + 2 * Math.sin(x / 13));
  const tops = Array.from({ length: width }, (_, x) => ground(x));
  const tanks = row.map(({ type, id, left, energy = 100, shield = 0, shieldMax = 0, deflects, repels }, i) => {
    const x = SLOT * (i + 0.5);
    const half = TANK_WIDTHS[type] / 2 + 2;
    const level = ground(x);
    for (let at = Math.max(0, Math.floor(x - half)); at <= Math.ceil(x + half); at++) tops[at] = level;
    // The barrels at different heights, so that their light is seen to turn with them
    const up = [35, 55, 75][i % 3];
    const angle = left ? 180 - up : up;
    const width = TANK_WIDTHS[type];
    return { id, x, y: level, angle, power: 500, energy, shield, shieldMax, deflects, repels, width };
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
  row.map(({ type, id, name = "", team = id }) => ({
    id,
    name,
    connected: true,
    wins: 0,
    money: 0,
    score: 0,
    interest: 0,
    tank: type,
    team
  }));

/** A strip with its own field, kept as it is while nothing of it changes. */
function Strip({
  title,
  row,
  sky,
  seed,
  trial,
  teams,
  height,
  deep
}: {
  title: string;
  row: readonly Shown[];
  sky: Sky;
  seed: number;
  trial?: TankTrial;
  teams?: boolean;
  height?: number;
  deep?: number;
}) {
  const field = useMemo(() => strip(row, sky, seed, height, deep), [row, sky, seed, height, deep]);
  const players = useMemo(() => playersOf(row), [row]);
  const action = useMemo(() => noAction(), [field]);
  return (
    <figure className="tanks__pane" style={{ "--shape": `${field.width} / ${field.height}` } as React.CSSProperties}>
      <figcaption>{title}</figcaption>
      <Field field={field} players={players} action={action} wind={30} boxed teams={teams} tankTrial={trial} />
    </figure>
  );
}

/** Tanks that come down under their parachutes again and again, to see the parachute on the look. */
function Drop({ row, sky, seed, trial }: { row: readonly Shown[]; sky: Sky; seed: number; trial?: TankTrial }) {
  const HEIGHT = 130;
  const [down, setDown] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => setDown((was) => !was), 3500);
    return () => clearInterval(timer);
  }, []);
  const ground = useMemo(() => strip(row, sky, seed, HEIGHT), [row, sky, seed]);
  const players = useMemo(() => playersOf(row), [row]);
  const action = useMemo(() => noAction(), [ground]);
  const field = useMemo(
    () => ({ ...ground, tanks: ground.tanks.map((tank) => (down ? tank : { ...tank, y: 62 })) }),
    [ground, down]
  );
  if (down) for (const tank of ground.tanks) action.parachutes.set(tank.id, tank.y);
  return (
    <figure className="tanks__pane" style={{ "--shape": `${field.width} / ${field.height}` } as React.CSSProperties}>
      <figcaption>Coming down under a parachute</figcaption>
      <Field field={field} players={players} action={action} wind={0} boxed tankTrial={trial} />
    </figure>
  );
}

/** How large a pixel of the large field is on each screen, in pixels of the screen. */
const SCREENS = [
  { name: "Phone (844 × 390, 3 pixels to a point)", scale: 1.625 },
  { name: "Desktop (1920 × 1080)", scale: 1.5 },
  { name: "4K (3840 × 2160)", scale: 3 }
];

/** The tanks in the very pixels of a screen, and under it the same enlarged so that each pixel is seen. */
function TrueSize({
  name,
  scale,
  row,
  night,
  trial
}: {
  name: string;
  scale: number;
  row: readonly Shown[];
  night: boolean;
  trial?: TankTrial;
}) {
  const small = useRef<HTMLCanvasElement>(null);
  const large = useRef<HTMLCanvasElement>(null);
  const width = Math.round(SLOT * row.length * scale);
  const height = Math.round(38 * scale);
  useEffect(() => {
    for (const canvas of [small.current, large.current]) {
      const context = canvas?.getContext("2d");
      if (!context) continue;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.fillStyle = night ? "#05060f" : "#7d9fd4";
      context.fillRect(0, 0, width, height);
      row.forEach(({ type, id, left }, i) => {
        const x = SLOT * (i + 0.5);
        drawBarrels(context, type, x, 36, left ? 125 : 55, playerColor(id), trial);
        drawTankBody(context, type, x, 36, playerColor(id), left ? 125 : 55, undefined, trial);
      });
    }
  }, [row, scale, night, trial, width, height]);
  return (
    <figure className="tanks__pane">
      <figcaption>{name}</figcaption>
      <canvas
        ref={small}
        className="tanks__true"
        width={width}
        height={height}
        style={{ width: width / (window.devicePixelRatio || 1) }}
        aria-hidden="true"
      />
      <canvas ref={large} className="tanks__true tanks__true--large" width={width} height={height} aria-hidden="true" />
    </figure>
  );
}

/** Ten tanks on the game's own large field, to see them at their size and measure the frame rate. */
const TEN_ENERGIES = [100, 80, 60, 45, 40, 30, 22, 15, 10, 100];
const TEN: Shown[] = TEN_ENERGIES.map((energy, id) => ({
  type: TANK_TYPES[id % TANK_TYPES.length],
  id,
  left: id % 2 === 1,
  energy,
  name: TANK_NAMES[TANK_TYPES[id % TANK_TYPES.length]]
}));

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
    <div className="tanks__choice" role="group" aria-label={label}>
      <span className="tanks__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === chosen ? "tanks__button tanks__button--on" : "tanks__button"}
          aria-pressed={option.id === chosen}
          onClick={() => onChoose(option.id)}
        >
          {option.text}
        </button>
      ))}
    </div>
  );
}

/**
 * A trial of tanks a step more photorealistic (issue 303), in the outlines they have now: every look under each other
 * with all seven types, and the chosen look close up, in every colour, in the pixels of each screen, hurt, shielded, in
 * teams, under a parachute and in the picker; and ten tanks over the whole window. Not linked from anywhere.
 */
export default function TanksPreview() {
  const [look, setLook] = useState<LookId>("worn");
  const [gaps, setGaps] = useState<"open" | "shadow">("open");
  const [sky, setSky] = useState<Sky>("plain");
  const [facing, setFacing] = useState<Facing>("both");
  const [shift, setShift] = useState(0);
  const [seed, setSeed] = useState(303);
  const [close, setClose] = useState<TankType>("tank");
  const [full, setFull] = useState(false);
  const rate = useFrameRate();

  const trials = useMemo(
    () =>
      Object.fromEntries(
        LOOKS.map(({ id }) => [id, id === "none" ? undefined : { look: id, open: gaps === "open" }])
      ) as Record<LookId, TankTrial | undefined>,
    [gaps]
  );
  const trial = trials[look];
  const chosen = LOOKS.find(({ id }) => id === look)!;

  const rows = useMemo(() => {
    const left = (i: number) => (facing === "both" ? i % 2 === 1 : facing === "left");
    const every = TANK_TYPES.map((type, i): Shown => ({ type, id: (i + shift) % PLAYER_COLORS.length, left: left(i) }));
    const hurt = [85, 60, 45, 35, 24, 15, 5];
    const shields = [
      { shield: 100, shieldMax: 100 },
      { shield: 40, shieldMax: 100 },
      { shield: 200, shieldMax: 200 },
      { shield: 100, shieldMax: 100, deflects: true },
      { shield: 100, shieldMax: 100, repels: 10 },
      { shield: 60, shieldMax: 200 },
      { shield: 30, shieldMax: 100, deflects: true }
    ];
    return {
      every,
      turned: every.map((tank) => ({ ...tank, left: !tank.left })),
      close: [false, true].map((left, i): Shown => ({ type: close, id: (i + shift) % PLAYER_COLORS.length, left })),
      colours: TANK_TYPES.map((type) =>
        PLAYER_COLORS.map((_, id): Shown => ({ type, id, left: facing === "both" ? id % 2 === 1 : left(id) }))
      ),
      hurt: every.map((tank, i) => ({ ...tank, energy: hurt[i], name: String(hurt[i]) })),
      shields: every.map((tank, i) => ({ ...tank, ...shields[i] })),
      teams: every.map((tank, i) => ({ ...tank, name: "Ada", team: i % 5 }))
    };
  }, [facing, shift, close]);
  const ten = useMemo(() => tenField(sky, seed), [sky, seed]);
  const tenPlayers = useMemo(() => playersOf(TEN), []);
  const tenAction = useMemo(() => noAction(), [ten]);

  const lookChoice = (
    <Choice
      label="Look"
      options={LOOKS.map(({ id, letter, name }) => ({ id, text: `${letter} · ${name}` }))}
      chosen={look}
      onChoose={setLook}
    />
  );

  if (full)
    return (
      <section className="tanks">
        {/* Only the whole window draws while it is shown, so that its frame rate is its own */}
        <Field field={ten} players={tenPlayers} action={tenAction} wind={30} tankTrial={trial} />
        <div className="tanks__over">
          <button type="button" className="tanks__button" onClick={() => setFull(false)}>
            Back
          </button>
          {lookChoice}
          <span className="tanks__rate" role="status">
            {rate.fps} frames a second, longest {rate.worst} ms
          </span>
        </div>
      </section>
    );

  return (
    <section className="tanks">
      <h2>Tanks</h2>
      <p className="tanks__note">
        Issue 303: tanks a step more photorealistic. The outline, the place where a tank is hit and the barrel are those
        of now, and every part stays in the hue of the player. Each tank is lit from above by the same light, whichever
        way it faces.
      </p>
      <div className="tanks__controls">
        {lookChoice}
        <Choice
          label="Wheels"
          options={[
            { id: "open", text: "Sky between them, as now" },
            { id: "shadow", text: "In shadow (not in 0)" }
          ]}
          chosen={gaps}
          onChoose={setGaps}
        />
        <Choice
          label="Sky"
          options={SKIES.map(({ id, name }) => ({ id, text: name }))}
          chosen={sky}
          onChoose={setSky}
        />
        <Choice
          label="Facing"
          options={FACINGS.map(({ id, name }) => ({ id, text: name }))}
          chosen={facing}
          onChoose={setFacing}
        />
        <div className="tanks__choice">
          <button type="button" className="tanks__button" onClick={() => setShift((n) => n + 1)}>
            Other colours
          </button>
          <button type="button" className="tanks__button" onClick={() => setSeed((n) => n + 1)}>
            Another round
          </button>
          <button type="button" className="tanks__button" onClick={() => setFull(true)}>
            Ten tanks, whole window
          </button>
        </div>
      </div>
      <ul className="tanks__about">
        {LOOKS.map(({ id, letter, name, about }) => (
          <li key={id}>
            <strong>{`${letter} · ${name}:`}</strong> {about}
          </li>
        ))}
      </ul>

      <h3>Every look</h3>
      <div className="tanks__panes">
        {LOOKS.map(({ id, letter, name }) => (
          <Strip key={id} title={`${letter} · ${name}`} row={rows.every} sky={sky} seed={seed} trial={trials[id]} />
        ))}
      </div>

      <h3>{`${chosen.letter} · ${chosen.name}, close up`}</h3>
      <Choice
        label="Tank"
        options={TANK_TYPES.map((type) => ({ id: type, text: TANK_NAMES[type] }))}
        chosen={close}
        onChoose={setClose}
      />
      <div className="tanks__panes tanks__panes--close">
        <Strip title={TANK_NAMES[close]} row={rows.close} sky={sky} seed={seed} trial={trial} height={62} />
      </div>

      <h3>{`${chosen.letter} · ${chosen.name}, in the pixels of each screen`}</h3>
      <p className="tanks__note">
        On the large field. First as many pixels of this screen as the tanks have there, then the same enlarged, so that
        what is left of the detail can be judged.
      </p>
      <div className="tanks__panes">
        {SCREENS.map(({ name, scale }) => (
          <TrueSize key={name} name={name} scale={scale} row={rows.every} night={sky === "stars"} trial={trial} />
        ))}
      </div>

      <h3>{`${chosen.letter} · ${chosen.name}, with what a tank can have on it`}</h3>
      <div className="tanks__panes">
        <Strip title="Facing the other way" row={rows.turned} sky={sky} seed={seed} trial={trial} />
        <Strip title="Hurt: dents and smoke" row={rows.hurt} sky={sky} seed={seed} trial={trial} />
        <Strip title="Shields" row={rows.shields} sky={sky} seed={seed} trial={trial} />
        <Strip
          title="In teams, with the emblems"
          row={rows.teams}
          sky={sky}
          seed={seed}
          trial={trial}
          teams
          height={104}
          deep={38}
        />
        <Drop row={rows.every} sky={sky} seed={seed} trial={trial} />
      </div>
      <h3>{`${chosen.letter} · ${chosen.name}, in the picker`}</h3>
      <div className="tanks__picker">
        <TankPicker value={close} onChange={setClose} trial={trial} />
      </div>

      <h3>{`${chosen.letter} · ${chosen.name}, in every colour`}</h3>
      <div className="tanks__panes">
        {rows.colours.map((row, i) => (
          <Strip key={i} title={TANK_NAMES[TANK_TYPES[i]]} row={row} sky={sky} seed={seed} trial={trial} />
        ))}
      </div>
    </section>
  );
}
