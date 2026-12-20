import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { FieldState, PlayerInfo, Sky, SKIES, TANK_TYPES, TankState } from "../../shared/protocol";
import { createField, TANK_HEIGHT, TANK_WIDTHS } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { turretTip } from "../../shared/sim/shots";
import { standBelow, Terrain } from "../../shared/sim/terrain";
import Field, { Action, noAction } from "../components/Field";
import { LASER_LOOK, LASER_LOOKS } from "../components/laserBeam";
import "./laserTrial.css";

const SKY_NAMES: Record<Sky, string> = {
  plain: "Day",
  storm: "Stormy",
  stars: "Night",
  shaded: "Shaded",
  sunset: "Sunset",
  cavern: "Cavern",
  black: "Black"
};
const NAMES = ["Ann", "Bo", "Cy", "Di", "Ed", "Flo"];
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
const SHOTS = [
  { id: "dirt", name: "Through the dirt" },
  { id: "tank", name: "Through a tank" },
  { id: "shield", name: "Through a shield" },
  { id: "sky", name: "Into the sky" }
] as const;
const SIZES = [
  { id: "upright", name: "Phone upright" },
  { id: "sideways", name: "Phone sideways" },
  { id: "big", name: "Big screen" }
] as const;
type ShotId = (typeof SHOTS)[number]["id"];
type SizeId = (typeof SIZES)[number]["id"];

/** Where the tanks stand: the first fires, the third is the one the beam goes through. */
const SPOTS = [150, 330, 560, 735, 930, 1130];
const TARGET = 2;

/** Hills with flat ground at the left and a valley, the same every time, in pixels of the large field. */
function hills(width: number, height: number, cavern: boolean): Terrain {
  return Array.from({ length: width }, (_, x) => {
    const flat = x < 220 ? 1 - x / 220 : 0;
    const rolls = 70 * Math.sin(x / 130 + 0.4) + 28 * Math.sin(x / 47 + 1.3);
    const top = Math.round(height * 0.66 + rolls * (1 - flat) + 30 * flat);
    return cavern ? [0, Math.round(height * 0.14), top, height] : [top, height];
  });
}

/**
 * The game's own large field with six tanks on it, the first of them aiming as the shot asks. The seed of the round
 * chooses the colour and the material of the dirt.
 */
function makeField(sky: Sky, seed: number, shot: ShotId): FieldState {
  const widths = Object.fromEntries(PLAYERS.map((player) => [player.id, TANK_WIDTHS[player.tank]]));
  const scenery = { sky, ground: "earth" as const, seed };
  const field = createField(
    PLAYERS.map(({ id }) => id),
    createRandom(seed),
    0,
    "none",
    widths,
    "large",
    undefined,
    scenery
  );
  field.terrain = hills(field.width, field.height, sky === "cavern");
  field.tanks = field.tanks
    .sort((a, b) => a.id - b.id)
    .map((tank, i): TankState => {
      const x = SPOTS[i];
      const half = (tank.width ?? 28) / 2;
      const y = standBelow(field.terrain, x, half, field.height * 0.2, field.height);
      const shielded = shot === "shield" && i === TARGET;
      return { ...tank, x, y, ...(shielded ? { shield: 100, shieldMax: 100 } : { shield: 0 }) };
    });
  const [shooter, target] = [field.tanks[0], field.tanks[TARGET]];
  const aimAt = (x: number, y: number) => {
    const from = { x: shooter.x, y: shooter.y - TANK_HEIGHT };
    return Math.max(0, (Math.atan2(from.y - y, x - from.x) * 180) / Math.PI);
  };
  // Into the side of the hill past the second tank, at the middle of the third, or high up
  const hill = 420;
  const angle =
    shot === "sky"
      ? 58
      : shot === "dirt"
        ? aimAt(hill, (field.terrain[hill][sky === "cavern" ? 2 : 0] ?? 0) + 30)
        : aimAt(target.x, target.y - TANK_HEIGHT / 2);
  field.tanks[0] = { ...shooter, angle };
  return field;
}

/** The beam the first tank fires, from the tip of its turret to far past the edge, as the simulation tells it. */
function beamOf(field: FieldState) {
  const shooter = field.tanks[0];
  const tip = turretTip(shooter);
  const angle = (shooter.angle * Math.PI) / 180;
  const reach = field.width + field.height;
  return {
    x1: Math.round(tip.x),
    y1: Math.round(tip.y),
    x2: Math.round(tip.x + Math.cos(angle) * reach),
    y2: Math.round(tip.y - Math.sin(angle) * reach)
  };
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
    <div className="laser__choice" role="group" aria-label={label}>
      <span className="laser__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className="laser__button"
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.name}
        </button>
      ))}
    </div>
  );
}

/**
 * A trial of the beam of a Laser (issue 460): the same field with each look, side by side, all fired at once. Not
 * linked from anywhere.
 */
export default function LaserTrial() {
  const [sky, setSky] = useState<Sky>("plain");
  const [seed, setSeed] = useState(460);
  const [shot, setShot] = useState<ShotId>("dirt");
  const [size, setSize] = useState<SizeId>("sideways");
  const [again, setAgain] = useState(true);
  const field = useMemo(() => makeField(sky, seed, shot), [sky, seed, shot]);
  // An action of its own for each look, so that each field draws its own beam
  const actions = useRef<Action[]>(LASER_LOOKS.map(() => noAction()));

  const fire = useCallback(() => {
    const at = performance.now();
    const beam = beamOf(field);
    for (const action of actions.current) action.beams.push({ ...beam, at });
  }, [field]);

  useEffect(() => {
    const start = window.setTimeout(fire, 400);
    const every = again ? window.setInterval(fire, 2200) : undefined;
    const key = (event: KeyboardEvent) => {
      if (event.key !== " " && event.key.toLowerCase() !== "f") return;
      event.preventDefault();
      fire();
    };
    window.addEventListener("keydown", key);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(every);
      window.removeEventListener("keydown", key);
    };
  }, [fire, again]);

  return (
    <section className="view laser">
      <h2>The beam of a Laser</h2>
      <p className="laser__note">
        A trial page: how should the beam of a Laser look? The same field is drawn with each look, and all of them fire
        at once; &ldquo;0 · Now&rdquo; is the look of before. Each new look has a white-hot core in a red glow, a little
        wider at the barrel, a faint red light beside it, a glowing edge where it goes through the dirt that cools after
        it, and a bright spot with sparks where it goes through a tank. Only the look: where it goes, how long it is
        shown and what it does stay as they are. With less motion asked for by the device, it is all there at once,
        fades steadily and throws no sparks.
      </p>
      <div className="laser__controls">
        <Choice label="Sky" options={SKIES.map((id) => ({ id, name: SKY_NAMES[id] }))} value={sky} onChange={setSky} />
        <Choice label="Shot" options={SHOTS} value={shot} onChange={setShot} />
        <Choice label="Size" options={SIZES} value={size} onChange={setSize} />
        <div className="laser__choice">
          <button type="button" className="laser__button laser__fire" onClick={fire}>
            Fire again (Space)
          </button>
          <button type="button" className="laser__button" aria-pressed={again} onClick={() => setAgain((on) => !on)}>
            Fire every 2 seconds
          </button>
          <button type="button" className="laser__button" onClick={() => setSeed((n) => n + 1)}>
            Another ground
          </button>
        </div>
      </div>
      <div className={`laser__panes laser__panes--${size}`}>
        {LASER_LOOKS.map(({ name, look }, i) => (
          <figure key={name} className="laser__pane">
            <figcaption>
              {name}
              {look === LASER_LOOK && <span className="laser__about"> · in the game</span>}
            </figcaption>
            <div className="laser__window" style={{ aspectRatio: `${field.width} / ${field.height}` }}>
              <Field field={field} players={PLAYERS} action={actions.current[i]} boxed laser={look} />
            </div>
          </figure>
        ))}
      </div>
    </section>
  );
}
