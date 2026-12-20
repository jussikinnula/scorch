import React, { useMemo, useState } from "react";

import { FieldState, PlayerInfo, Sky, SKIES, TANK_TYPES, TankState } from "../../shared/protocol";
import { createField, TANK_WIDTHS } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { standBelow, Terrain } from "../../shared/sim/terrain";
import Field from "../components/Field";
import { SHADOW_LOOK, SHADOW_LOOKS } from "../components/contactShadows";
import "./shadowsTrial.css";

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
const LANDS = [
  { id: "slopes", name: "Slopes" },
  { id: "random", name: "Random land" }
] as const;
const SIZES = [
  { id: "upright", name: "Phone upright" },
  { id: "sideways", name: "Phone sideways" },
  { id: "big", name: "Big screen" }
] as const;
type LandId = (typeof LANDS)[number]["id"];
type SizeId = (typeof SIZES)[number]["id"];

/**
 * Where the tanks stand on the land of slopes: on flat ground, on a gentle and on a steep slope each way, in a valley
 * and on a hilltop. The last of them is a wreck.
 */
const SPOTS = [150, 330, 520, 735, 930, 1130];

/** Hills with flat ground, gentle and steep slopes and a valley, the same every time, in pixels of the large field. */
function slopes(width: number, height: number, cavern: boolean): Terrain {
  return Array.from({ length: width }, (_, x) => {
    const flat = x < 220 ? 1 - x / 220 : 0;
    const hills = 70 * Math.sin(x / 130 + 0.4) + 28 * Math.sin(x / 47 + 1.3);
    const top = Math.round(height * 0.66 + hills * (1 - flat) + 30 * flat);
    return cavern ? [0, Math.round(height * 0.14), top, height] : [top, height];
  });
}

/** The game's own large field with six tanks on it, one of them a wreck: the same field for a land, sky and seed. */
function makeField(land: LandId, sky: Sky, seed: number): FieldState {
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
  if (land === "slopes") {
    field.terrain = slopes(field.width, field.height, sky === "cavern");
    field.tanks = field.tanks
      .sort((a, b) => a.id - b.id)
      .map((tank, i): TankState => {
        const x = SPOTS[i];
        const half = (tank.width ?? 28) / 2;
        return { ...tank, x, y: standBelow(field.terrain, x, half, field.height * 0.2, field.height) };
      });
  }
  // One of them is a wreck, to see the shadow of what is left of a tank
  field.tanks = field.tanks.map((tank) => (tank.id === PLAYERS.length - 1 ? { ...tank, energy: 0 } : tank));
  return field;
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
    <div className="shadows__choice" role="group" aria-label={label}>
      <span className="shadows__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className="shadows__button"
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
 * A trial of the soft shadows under the tanks, the wrecks and the trees (issue 465): the same field with each look,
 * side by side. Not linked from anywhere.
 */
export default function ShadowsTrial() {
  const [sky, setSky] = useState<Sky>("plain");
  const [land, setLand] = useState<LandId>("slopes");
  const [size, setSize] = useState<SizeId>("sideways");
  const [seed, setSeed] = useState(465);
  const field = useMemo(() => makeField(land, sky, seed), [land, sky, seed]);

  return (
    <section className="view shadows">
      <h2>Shadows under the tanks</h2>
      <p className="shadows__note">
        A trial page: how dark and how soft should the shadow on the dirt under each tank, wreck and tree be? The same
        field is drawn with each look; &ldquo;0 · Now&rdquo; has none. The shadow lies a little to the right, away from
        the light, follows the slope under it and is weaker under the diffuse light of a storm, the night and a cavern.
        Here it is drawn at every quality; in the game it is drawn at Balanced and Ultra, not at Performance.
      </p>
      <p className="shadows__note">
        What it costs: one small soft shape for each tank, wreck and tree in each frame, the same for each look.
        Measured with the performance bench on a phone slowed four times without its graphics chip, at Balanced, the
        median of three runs before and with the shadows: ten tanks blowing up 38.7 and 35.2 fps, their wrecks burning
        59.8 and 57.7, everything at once 21.7 and 20.6. A few frames in a hundred, so they are left out at Performance.
      </p>
      <div className="shadows__controls">
        <Choice label="Sky" options={SKIES.map((id) => ({ id, name: SKY_NAMES[id] }))} value={sky} onChange={setSky} />
        <Choice label="Land" options={LANDS} value={land} onChange={setLand} />
        <Choice label="Size" options={SIZES} value={size} onChange={setSize} />
        <div className="shadows__choice">
          <button type="button" className="shadows__button" onClick={() => setSeed((n) => n + 1)}>
            Another land and trees
          </button>
        </div>
      </div>
      <div className={`shadows__panes shadows__panes--${size}`}>
        {SHADOW_LOOKS.map(({ name, look }) => (
          <figure key={name} className="shadows__pane">
            <figcaption>
              {name}
              {look.strength > 0 && (
                <span className="shadows__about">
                  {" "}
                  · {Math.round(look.strength * 100)} % dark, {look.softness} px soft
                  {look === SHADOW_LOOK && " · in the game"}
                </span>
              )}
            </figcaption>
            <div className="shadows__window" style={{ aspectRatio: `${field.width} / ${field.height}` }}>
              <Field field={field} players={PLAYERS} boxed shadows={look} />
            </div>
          </figure>
        ))}
      </div>
    </section>
  );
}
