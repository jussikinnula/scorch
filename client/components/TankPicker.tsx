import React, { useEffect, useRef } from "react";

import { PLAYER_TANK_TYPES, TankType } from "../../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS, TURRET_LENGTH } from "../../shared/sim/field";
import { drawTankBody, TANK_NAMES } from "../tanks";

/** How much bigger a tank is drawn in the picker than on the field. */
const SCALE = 2;
// Room for the widest tank, so that each is drawn as much wider or narrower than the others as it is
const WIDTH = (Math.max(...Object.values(TANK_WIDTHS)) + 8) * SCALE;
const HEIGHT = (TANK_HEIGHT + TURRET_LENGTH + 2) * SCALE;

/** A tank of a type, drawn as on the field with its barrel up at an angle. */
export function TankIcon({ type, color = "#d8d8e6" }: { type: TankType; color?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, WIDTH, HEIGHT);
    context.save();
    context.scale(SCALE, SCALE);
    const x = WIDTH / SCALE / 2;
    const y = HEIGHT / SCALE - 1;
    const angle = (60 * Math.PI) / 180;
    context.strokeStyle = color;
    context.lineWidth = 3;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(x, y - TANK_HEIGHT);
    context.lineTo(x + Math.cos(angle) * TURRET_LENGTH, y - TANK_HEIGHT - Math.sin(angle) * TURRET_LENGTH);
    context.stroke();
    drawTankBody(context, type, x, y, color);
    context.restore();
  }, [type, color]);
  return <canvas ref={canvas} width={WIDTH} height={HEIGHT} aria-hidden="true" />;
}

interface Props {
  value: TankType;
  onChange: (type: TankType) => void;
}

/** The choice of the looks of one's tank, from the types a player can have. */
export default function TankPicker({ value, onChange }: Props) {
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
            {/* Dark on the light buttons, and lit like the text of the chosen one */}
            <TankIcon type={type} color={value === type ? "#ffd24a" : "#454952"} />
            {TANK_NAMES[type]}
          </button>
        ))}
      </div>
      {value === "bunker" && <p className="note">A bunker is dug in: it will not be able to move.</p>}
    </div>
  );
}
