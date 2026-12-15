import React, { useEffect, useRef } from "react";

import { PLAYER_TANK_TYPES, TankType } from "../../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS, TURRET_LENGTH } from "../../shared/sim/field";
import { drawBarrels, drawTankBody, TANK_NAMES, TankTrial } from "../tanks";
import { useTheme } from "../theme";

/** How much bigger a tank is drawn in the picker than on the field. */
const SCALE = 2;
// Room for the widest tank, so that each is drawn as much wider or narrower than the others as it is
const WIDTH = (Math.max(...Object.values(TANK_WIDTHS)) + 8) * SCALE;
const HEIGHT = (TANK_HEIGHT + TURRET_LENGTH + 2) * SCALE;

/** A tank of a type, drawn as on the field with its barrel up at an angle. */
export function TankIcon({ type, color = "#d8d8e6", trial }: { type: TankType; color?: string; trial?: TankTrial }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // A look on trial is drawn as sharp as the screen is (issue 303); the picture of the game has one size for all
  const sharp = trial ? Math.ceil(window.devicePixelRatio || 1) : 1;
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, WIDTH * sharp, HEIGHT * sharp);
    context.save();
    context.scale(SCALE * sharp, SCALE * sharp);
    const x = WIDTH / SCALE / 2;
    const y = HEIGHT / SCALE - 1;
    drawBarrels(context, type, x, y, 60, color, trial);
    drawTankBody(context, type, x, y, color, 60, undefined, trial);
    context.restore();
  }, [type, color, trial, sharp]);
  return <canvas ref={canvas} width={WIDTH * sharp} height={HEIGHT * sharp} aria-hidden="true" />;
}

interface Props {
  value: TankType;
  onChange: (type: TankType) => void;
  /** A look of the tanks on trial (issue 303). */
  trial?: TankTrial;
}

/** The choice of the looks of one's tank, from the types a player can have. */
export default function TankPicker({ value, onChange, trial }: Props) {
  const { theme } = useTheme();
  // Dark on the light keys of the day and light on the dark keys of the night, and lit as the text of the chosen one
  const plain = theme === "night" ? "#c3c7d6" : "#454952";
  const chosen = theme === "night" ? "#ffd35a" : "#ffd24a";
  return (
    <div className="tank-picker" role="group" aria-label="Your tank">
      <span>Your tank</span>
      <div className="tank-picker__types">
        {PLAYER_TANK_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            className={`button button--small tank-picker__type${value === type ? " button--chosen" : ""}`}
            aria-pressed={value === type}
            onClick={() => onChange(type)}
          >
            <TankIcon type={type} color={value === type ? chosen : plain} trial={trial} />
            {TANK_NAMES[type]}
          </button>
        ))}
      </div>
      {value === "bunker" && <p className="note">A bunker is dug in: it will not be able to move.</p>}
    </div>
  );
}
