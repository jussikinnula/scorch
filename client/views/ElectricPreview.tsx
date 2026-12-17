import React, { useEffect, useMemo, useRef, useState } from "react";

import { FieldState, Mountain, PlayerInfo, SHOTS_INTERVAL, Sky, TANK_TYPES, TankState } from "../../shared/protocol";
import { createField, TANK_HEIGHT, TANK_WIDTHS } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEATH_KINDS, deathShot, Shot, stepShots, STEPS_PER_SECOND } from "../../shared/sim/shots";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import { LIGHTNING_DAMAGE } from "../../shared/sim/weather";
import { ArcLook, RingLook } from "../components/electric";
import Field, { ElectricTrial, noAction } from "../components/Field";
import { BeamLook, BodyLook, SparkLook, SpiralLook } from "../components/plasmaBeam";
import { dirtColor } from "../components/Scenery";
import { Crackle, CRACKLES } from "../sound/crackle";
import { effects, setSound, useSound } from "../sound/sound";
import "./electricPreview.css";

/**
 * The trial of electric light (issues 377 and 376, the page #/electric): the arcs on a tank that lightning strikes,
 * what is heard of them, and the blue beam that a destroyed tank goes up in. The game's own field draws all of it and
 * its own simulation plays the beam. Not linked from anywhere; it goes once the looks are chosen.
 */

type Look<T extends string> = { id: T; name: string; about: string };

const ARCS: Look<ArcLook | "now">[] = [
  { id: "now", name: "0 · Now", about: "Only the end of the bolt." },
  {
    id: "fine",
    name: "A · Fine arcs",
    about: "A few thin arcs run over the hull and the barrel, and down to the tracks."
  },
  { id: "ground", name: "B · Into the ground", about: "The current leaves the tank: arcs creep out over the ground." },
  { id: "leap", name: "C · Leaping arcs", about: "The strongest: arcs leap off the hull in bows, with sparks." },
  { id: "glow", name: "D · Glowing edges", about: "The edges of the tank glow violet, with brushes of light on them." }
];
const RINGS: Look<RingLook>[] = [
  { id: "ring", name: "A · Along the shield", about: "Most of the arcs run along the ring of the shield." },
  { id: "tank", name: "B · On the tank", about: "The same arcs as without a shield: the strike goes through it." }
];
const BODIES: Look<BodyLook | "now">[] = [
  { id: "now", name: "0 · Now", about: "Three flat stripes that change colour." },
  { id: "soft", name: "A · Soft light", about: "An even white core that melts into blue. The calmest." },
  { id: "plasma", name: "B · Living plasma", about: "Plasma that billows and streams down, never twice the same." },
  { id: "tube", name: "C · Plasma tube", about: "A thin white thread in a tube of blue gas with bright walls." }
];
const SPIRALS: Look<SpiralLook>[] = [
  { id: "none", name: "0 · None", about: "The beam alone." },
  { id: "pair", name: "A · Double spiral", about: "Two even strands wind around each other." },
  { id: "frayed", name: "B · Frayed arcs", about: "Four thin strands of unlike size that shiver as lightning does." },
  { id: "coil", name: "C · Close coil", about: "One thick band, wound closely. The clearest spiral." }
];
const SPARKS: Look<SparkLook>[] = [
  { id: "none", name: "0 · None", about: "As now: the red sparks of the original are missing." },
  { id: "mouth", name: "A · From the mouth", about: "Red-hot sparks are thrown out where the beam enters the dirt." },
  {
    id: "walls",
    name: "B · Along the shaft",
    about: "Short red sparks all the way down the shaft, the nearest to the original."
  },
  { id: "both", name: "C · Both", about: "A fountain at the mouth, and fewer sparks down the shaft." }
];

const TABS = [
  { id: "strike", name: "Lightning on a tank" },
  { id: "beam", name: "The blue beam" },
  { id: "whole", name: "A whole field" }
] as const;
const COMPARE = [
  { id: "body", name: "The beam" },
  { id: "spiral", name: "The spiral" },
  { id: "sparks", name: "The sparks" },
  { id: "chosen", name: "The chosen ones beside now" }
] as const;
const SKIES: { id: Sky; name: string }[] = [
  { id: "plain", name: "Plain" },
  { id: "shaded", name: "Shaded" },
  { id: "sunset", name: "Sunset" },
  { id: "stars", name: "Stars" },
  { id: "storm", name: "Stormy" },
  { id: "cavern", name: "Cavern" },
  { id: "black", name: "Black" }
];

type Ground = { id: string; name: string; color?: string; mountain?: Mountain };
const GROUNDS: Ground[] = [
  { id: "earth", name: "Stony earth", color: "#9a6545" },
  { id: "limestone", name: "Limestone", color: "#d7d7be" },
  { id: "sand", name: "Sand", color: "#db9271" },
  { id: "grass", name: "Grass", color: "#51fb51" },
  { id: "meadow", name: "Pale grass", color: "#92db71" },
  { id: "moss", name: "Moss", color: "#248e24" },
  { id: "rock", name: "Rock", mountain: "rock" },
  { id: "ice", name: "Ice", mountain: "ice" },
  { id: "snow", name: "Snow", mountain: "snow" }
];
const SHIELDS = [
  { id: "none", name: "None" },
  { id: "shield", name: "Shield" },
  { id: "heavy", name: "Heavy Shield" },
  { id: "force", name: "Force Shield" },
  { id: "mag", name: "Mag Deflector" }
] as const;
type ShieldId = (typeof SHIELDS)[number]["id"];
const SPEEDS = [
  { id: "1", name: "As in the game" },
  { id: "0.25", name: "¼" },
  { id: "0.1", name: "1/10" },
  { id: "0", name: "Stopped" }
] as const;
type Speed = (typeof SPEEDS)[number]["id"];
const TURNS = [
  { id: "turns", name: "One after another" },
  { id: "once", name: "All at once" }
] as const;
const STRIKES = [
  { id: "harm", name: "As in the rules" },
  { id: "deadly", name: "It destroys the tank" }
] as const;
const ENERGIES = [
  { id: "100", name: "Whole" },
  { id: "45", name: "Hurt" },
  { id: "12", name: "Nearly destroyed" }
] as const;
const COUNTS = [
  { id: "1", name: "One" },
  { id: "3", name: "Three at once" }
] as const;
const SIZES = [
  { id: "phone", name: "Phone", width: 694 },
  { id: "desktop", name: "Desktop", width: 1280 },
  { id: "tv", name: "TV", width: 1920 },
  { id: "window", name: "The whole window", width: 0 }
] as const;
type Size = (typeof SIZES)[number]["id"];

// The fields

const playersOf = (count: number, named = false): PlayerInfo[] =>
  Array.from({ length: count }, (_, id) => ({
    id,
    name: named ? `Tank ${id + 1}` : "",
    connected: true,
    wins: 0,
    money: 0,
    score: 0,
    interest: 0,
    tank: TANK_TYPES[id % TANK_TYPES.length],
    team: id
  }));
const SEVEN = playersOf(TANK_TYPES.length);
const THREE = playersOf(3);
const TEN = playersOf(10, true);

/** The scenery of a round whose ground is of a kind: its colour comes from its seed, so a seed is looked for. */
function sceneryOf(sky: Sky, { color, mountain }: Ground) {
  let seed = 377;
  while (color && dirtColor({ seed }) !== color) seed++;
  return { sky, ground: "earth" as const, seed, ...(mountain ? { mountain } : {}) };
}

const SHIELDED: Record<ShieldId, Partial<TankState>> = {
  none: {},
  shield: { shield: 100, shieldMax: 100 },
  heavy: { shield: 200, shieldMax: 200 },
  force: { shield: 150, shieldMax: 150, deflects: true },
  mag: { shield: 50, shieldMax: 50, repels: 1.6 }
};

/** A field with tanks in a row on gently rolling ground, seen close. Under a cavern there is a roof over them. */
function row(
  players: PlayerInfo[],
  slot: number,
  [height, land]: [number, number],
  scenery: FieldState["scenery"],
  of: Partial<TankState>
): FieldState {
  const width = slot * players.length;
  const ground = (x: number) => Math.round(land + 5 * Math.sin(x / 37) + 2.5 * Math.sin(x / 13));
  const tops = Array.from({ length: width }, (_, x) => ground(x));
  const tanks = players.map(({ id, tank }): TankState => {
    const x = Math.round(slot * (id + 0.5));
    const half = TANK_WIDTHS[tank] / 2 + 1;
    for (let at = Math.floor(x - half); at <= Math.ceil(x + half); at++) tops[at] = ground(x);
    const angle = id % 2 ? 125 : 50;
    return {
      id,
      x,
      y: ground(x),
      angle,
      power: 500,
      energy: 100,
      shield: 0,
      shieldMax: 0,
      width: TANK_WIDTHS[tank],
      ...of
    };
  });
  const roof = (x: number) => Math.round(height * 0.17 + 14 * Math.sin(x / 41) + 6 * Math.sin(x / 11));
  const terrain = tops.map((top, x) => (scenery?.sky === "cavern" ? [0, roof(x), top, height] : [top, height]));
  return { width, height, terrain, tanks, wind: 20, walls: "none", scenery };
}

/** The game's own large field with ten tanks on it, some of them with a shield. */
function wholeField(scenery: NonNullable<FieldState["scenery"]>): FieldState {
  const widths = Object.fromEntries(TEN.map(({ id, tank }) => [id, TANK_WIDTHS[tank]]));
  const ids = TEN.map(({ id }) => id);
  const field = createField(ids, createRandom(303), 0, "none", widths, "large", DEFAULT_LAND, scenery);
  field.tanks.forEach((tank, i) => i % 4 === 1 && Object.assign(tank, SHIELDED.shield));
  return { ...field, wind: 20 };
}

// What happens on them

/** What happens to a tank, and when, in milliseconds: lightning strikes it, or it goes up in the beam. */
type Happening = { at: number; tank: number } & (
  { kind: "strike"; across: number; deadly?: boolean } | { kind: "beam" }
);
interface Script {
  happens: Happening[];
  /** How long it is shown before it begins again. */
  lasts: number;
}

const STEPS = Math.round((STEPS_PER_SECOND * SHOTS_INTERVAL) / 1000);
const FIRST = 500;
/** How long a destroyed tank waits before it explodes (DEATH_DELAY): the beam is asked for that much before. */
const beamDeath = DEATH_KINDS.find(({ death }) => death === "beam");
const blastDeath = DEATH_KINDS.find(({ death }) => death === "missile");

/**
 * Plays what happens on a field on a clock that can be slowed down and stopped, with the simulation of the game. Every
 * field that is shown is told the same.
 */
function useStage(start: FieldState, script: Script, speed: number, count: number, again: number, strikes: () => void) {
  const actions = useMemo(() => Array.from({ length: count }, noAction), [count, start, script, again]);
  const clock = useRef(1000);
  const [field, setField] = useState(start);
  const latest = useRef({ speed, strikes });
  latest.current = { speed, strikes };

  useEffect(() => {
    let battle: FieldState;
    let shots: Shot[];
    let nextId: number;
    let began: number;
    let next: number;
    let left: Happening[];
    const begin = () => {
      battle = structuredClone(start);
      shots = [];
      nextId = 1;
      began = next = clock.current;
      left = [...script.happens].sort((a, b) => a.at - b.at);
      for (const action of actions) Object.assign(action, noAction());
      setField(structuredClone(battle));
    };
    const happen = (one: Happening, now: number) => {
      const tank = battle.tanks[one.tank];
      if (tank.energy <= 0) return;
      const dies = one.kind === "beam" || one.deadly;
      if (dies) shots.push(deathShot(tank, tank.id, nextId++, one.kind === "beam" ? beamDeath : blastDeath));
      tank.energy = dies ? 0 : Math.max(1, tank.energy - LIGHTNING_DAMAGE);
      if (one.kind === "beam") return;
      const x = Math.round(tank.x + (one.across * TANK_WIDTHS[TANK_TYPES[one.tank % TANK_TYPES.length]]) / 2);
      const bolt = { x1: x, y1: 0, x2: x, y2: tank.y - TANK_HEIGHT, at: now, lightning: true };
      for (const action of actions) action.beams.push({ ...bolt });
      latest.current.strikes();
    };
    const advance = (now: number) => {
      let told = false;
      while (left.length > 0 && now >= began + left[0].at) {
        happen(left.shift()!, now);
        told = true;
      }
      for (let step = 0; step < STEPS; step++) {
        const moved = stepShots(battle, shots, () => nextId++);
        shots = moved.shots;
        for (const event of moved.events) {
          told = true;
          for (const action of actions) {
            if (event.event === "explode") {
              const { x, y, radius, weapon, part } = event;
              action.explosions.push({ x, y, radius, weapon, part, at: now });
            } else if (event.event === "beam") {
              const { x1, y1, x2, y2, weapon } = event;
              action.beams.push({ x1, y1, x2, y2, at: now, death: weapon === "death-beam" });
            }
          }
        }
      }
      if (told) setField(structuredClone(battle));
    };

    begin();
    let frame = 0;
    let last = performance.now();
    const tick = (real: number) => {
      clock.current += Math.min(100, Math.max(0, real - last)) * latest.current.speed;
      last = real;
      while (clock.current >= next) {
        advance(next);
        next += SHOTS_INTERVAL;
      }
      if (clock.current - began > script.lasts) begin();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [start, script, actions]);

  return { field, actions, clock };
}

/** Where on each tank lightning strikes, from its left edge (-1) to its right (1). */
const ACROSS = [0.1, -0.4, 0.5, -0.2, 0.35, 0, -0.6, 0.2, -0.3, 0.4];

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
    <span className="electric__rate">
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
  options: readonly { id: T; name: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="electric__choice" role="group" aria-label={label}>
      <span className="electric__label">{label}</span>
      {options.map(({ id, name }) => (
        <button
          key={id}
          type="button"
          className={id === value ? "electric__button electric__button--on" : "electric__button"}
          aria-pressed={id === value}
          onClick={() => onChange(id)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

const nameOf = <T extends string>(looks: readonly { id: T; name: string }[], id: T) =>
  looks.find((look) => look.id === id)!.name;

function About({ looks }: { looks: Look<string>[] }) {
  return (
    <ul className="electric__about">
      {looks.map(({ id, name, about }) => (
        <li key={id}>
          <strong>{name}:</strong> {about}
        </li>
      ))}
    </ul>
  );
}

export default function ElectricPreview() {
  const sound = useSound();
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("strike");
  const [arcs, setArcs] = useState<ArcLook | "now">("fine");
  const [ring, setRing] = useState<RingLook>("ring");
  const [crackle, setCrackle] = useState<Crackle>("arc");
  const [heard, setHeard] = useState(false);
  const [body, setBody] = useState<BodyLook | "now">("plasma");
  const [spiral, setSpiral] = useState<SpiralLook>("pair");
  const [sparks, setSparks] = useState<SparkLook>("both");
  const [compare, setCompare] = useState<(typeof COMPARE)[number]["id"]>("body");
  const [turns, setTurns] = useState<(typeof TURNS)[number]["id"]>("turns");
  const [strike, setStrike] = useState<(typeof STRIKES)[number]["id"]>("harm");
  const [shield, setShield] = useState<ShieldId>("none");
  const [energy, setEnergy] = useState<(typeof ENERGIES)[number]["id"]>("100");
  const [count, setCount] = useState<(typeof COUNTS)[number]["id"]>("1");
  const [sky, setSky] = useState<Sky>("plain");
  const [ground, setGround] = useState("earth");
  const [speed, setSpeed] = useState<Speed>("1");
  const [size, setSize] = useState<Size>("desktop");
  const [soft, setSoft] = useState(false);
  const [shown, setShown] = useState<"now" | "chosen">("chosen");
  const [again, setAgain] = useState(0);

  const start = useMemo(() => {
    // Lightning comes only from a stormy sky
    const scenery = sceneryOf(
      tab === "strike" ? "storm" : sky,
      GROUNDS.find(({ id }) => id === ground)!
    );
    if (tab === "strike") return row(SEVEN, 76, [190, 152], scenery, { ...SHIELDED[shield], energy: Number(energy) });
    if (tab === "beam") return row(THREE, 112, [720, 500], scenery, {});
    return wholeField(scenery);
  }, [tab, sky, ground, shield, energy]);

  const script = useMemo((): Script => {
    const apart = turns === "turns" ? 420 : 0;
    const struck = (tank: number, at: number): Happening => ({
      at,
      tank,
      kind: "strike",
      across: ACROSS[tank],
      deadly: strike === "deadly"
    });
    if (tab === "strike")
      return { happens: SEVEN.map(({ id }) => struck(id, FIRST + id * apart)), lasts: 7 * apart + 2800 };
    const beam = (tank: number, at: number): Happening => ({ at, tank, kind: "beam" });
    if (tab === "beam") return { happens: (count === "1" ? [1] : [0, 1, 2]).map((id) => beam(id, 0)), lasts: 5200 };
    // Lightning first, on tanks that are left, and then three tanks that go up in the beam together
    const strikes = sky === "storm" ? [1, 3, 5, 7].map((id, i) => struck(id, FIRST + i * 700)) : [];
    const from = strikes.length > 0 ? 3600 : 0;
    return { happens: [...strikes, ...[0, 4, 8].map((id, i) => beam(id, from + i * 150))], lasts: from + 5600 };
  }, [tab, turns, strike, count, sky]);

  const panes = useMemo((): { title: string; looks: ElectricTrial }[] => {
    const look = (over: Partial<BeamLook> = {}): ElectricTrial =>
      body === "now" && !over.body ? {} : { beam: { body: body === "now" ? "plasma" : body, spiral, sparks, ...over } };
    const now = { title: "0 · Now", looks: {} };
    if (tab === "strike")
      return ARCS.map(({ id, name }) => ({ title: name, looks: id === "now" ? {} : { arcs: id, ring } }));
    if (tab === "beam") {
      if (compare === "body")
        return BODIES.map(({ id, name }) => ({ title: name, looks: id === "now" ? {} : look({ body: id }) }));
      const bodied = { body: body === "now" ? ("plasma" as const) : body };
      if (compare === "spiral")
        return [now, ...SPIRALS.map(({ id, name }) => ({ title: name, looks: look({ ...bodied, spiral: id }) }))];
      if (compare === "sparks")
        return [now, ...SPARKS.map(({ id, name }) => ({ title: name, looks: look({ ...bodied, sparks: id }) }))];
      const title = `${nameOf(BODIES, body)}, ${nameOf(SPIRALS, spiral)}, ${nameOf(SPARKS, sparks)}`;
      return [now, { title, looks: look() }];
    }
    if (shown === "now") return [now];
    return [{ title: "The chosen ones", looks: { ...look(), ...(arcs === "now" ? {} : { arcs, ring }) } }];
  }, [tab, compare, body, spiral, sparks, arcs, ring, shown]);

  const strikes = () => {
    if (!heard) return;
    effects.thunder();
    effects.struck(crackle);
  };
  const played = useStage(start, script, Number(speed), panes.length, again, strikes);
  const clock = () => played.clock.current;
  // The field of before is still shown until the new one has begun
  const ready = played.field.width === start.width && played.field.height === start.height;
  const players = tab === "strike" ? SEVEN : tab === "beam" ? THREE : TEN;
  const full = tab === "whole" && size === "window";

  const listen = (id: Crackle) => {
    setCrackle(id);
    if (!sound.effects) setSound({ effects: true });
    effects.touched();
    effects.thunder();
    effects.struck(id);
  };
  const restart = (
    <button type="button" className="electric__button" onClick={() => setAgain((n) => n + 1)}>
      Again
    </button>
  );
  const playing = (
    <>
      <Choice label="Speed" options={SPEEDS} value={speed} onChange={setSpeed} />
      <div className="electric__choice">
        {restart}
        <label className="electric__check">
          <input type="checkbox" checked={soft} onChange={(event) => setSoft(event.target.checked)} /> Reduced motion
        </label>
        <FrameRate />
      </div>
    </>
  );
  const fields =
    ready &&
    panes.map(({ title, looks }, i) => (
      <figure
        key={title}
        className="electric__pane"
        style={{ "--shape": `${start.width} / ${start.height}` } as React.CSSProperties}
      >
        {!full && <figcaption>{title}</figcaption>}
        <Field
          field={played.field}
          players={players}
          action={played.actions[i]}
          wind={start.wind}
          boxed={!full}
          trial={{ ...looks, clock, soft }}
        />
      </figure>
    ));

  return (
    <section className="electric">
      <h2>Electric light</h2>
      <p className="electric__note">
        Issues 377 and 376. Choose each thing apart: what is pressed is also what is shown on the whole field. How often
        lightning strikes, what it takes and how wide and long the beam is stay as they are.
      </p>
      <p className="electric__chosen" aria-label="Chosen">
        Arcs: {nameOf(ARCS, arcs)} · Shield: {nameOf(RINGS, ring)} · Sound: {nameOf(CRACKLES, crackle)} · Beam:{" "}
        {nameOf(BODIES, body)} · Spiral: {nameOf(SPIRALS, spiral)} · Sparks: {nameOf(SPARKS, sparks)}
      </p>
      <Choice label="Page" options={TABS} value={tab} onChange={setTab} />
      {tab === "strike" && (
        <>
          <div className="electric__controls">
            <Choice label="Arcs" options={ARCS} value={arcs} onChange={setArcs} />
            <Choice label="With a shield" options={RINGS} value={ring} onChange={setRing} />
            <Choice label="Sound" options={CRACKLES} value={crackle} onChange={listen} />
            <div className="electric__choice">
              <label className="electric__check">
                <input
                  type="checkbox"
                  checked={heard}
                  onChange={(event) => {
                    setHeard(event.target.checked);
                    if (event.target.checked && !sound.effects) setSound({ effects: true });
                    effects.touched();
                  }}
                />{" "}
                Hear every strike below
              </label>
            </div>
            <Choice label="Shield" options={SHIELDS} value={shield} onChange={setShield} />
            <Choice label="Tank" options={ENERGIES} value={energy} onChange={setEnergy} />
            <Choice label="Strikes" options={TURNS} value={turns} onChange={setTurns} />
            <Choice label="The strike" options={STRIKES} value={strike} onChange={setStrike} />
            <Choice label="Ground" options={GROUNDS} value={ground} onChange={setGround} />
            {playing}
          </div>
          <div className="electric__panes">{fields}</div>
          <About looks={ARCS} />
          <About looks={CRACKLES as Look<Crackle>[]} />
          <p className="electric__note">
            Lightning never destroys a tank now. &quot;It destroys the tank&quot; only shows how the crackle would grow
            until the tank explodes, if the rules were changed (part 2 of issue 377).
          </p>
        </>
      )}
      {tab === "beam" && (
        <>
          <div className="electric__controls">
            <Choice label="Compare" options={COMPARE} value={compare} onChange={setCompare} />
            <Choice label="Beam" options={BODIES} value={body} onChange={setBody} />
            <Choice label="Spiral" options={SPIRALS} value={spiral} onChange={setSpiral} />
            <Choice label="Sparks" options={SPARKS} value={sparks} onChange={setSparks} />
            <Choice label="Beams" options={COUNTS} value={count} onChange={setCount} />
            <Choice label="Sky" options={SKIES} value={sky} onChange={setSky} />
            <Choice label="Ground" options={GROUNDS} value={ground} onChange={setGround} />
            {playing}
          </div>
          <div className="electric__panes electric__panes--tall">{fields}</div>
          <About looks={[...BODIES, ...SPIRALS.slice(1), ...SPARKS.slice(1)]} />
        </>
      )}
      {tab === "whole" && !full && (
        <>
          <div className="electric__controls">
            <Choice
              label="Look"
              options={[
                { id: "now", name: "0 · Now" },
                { id: "chosen", name: "The chosen ones" }
              ]}
              value={shown}
              onChange={setShown}
            />
            <Choice label="Size" options={SIZES} value={size} onChange={setSize} />
            <Choice label="Sky" options={SKIES} value={sky} onChange={setSky} />
            <Choice label="Ground" options={GROUNDS} value={ground} onChange={setGround} />
            {playing}
          </div>
          <div className="electric__sized" style={{ width: SIZES.find(({ id }) => id === size)!.width }}>
            {fields}
          </div>
          <p className="electric__note">Under the Stormy sky four tanks are struck first, two of them with a shield.</p>
        </>
      )}
      {full && (
        <>
          {fields}
          <div className="electric__over">
            <button type="button" className="electric__button" onClick={() => setSize("desktop")}>
              Back
            </button>
            <Choice label="Sky" options={SKIES} value={sky} onChange={setSky} />
            {playing}
          </div>
        </>
      )}
    </section>
  );
}
