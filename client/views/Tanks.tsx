import React, { useEffect, useRef } from "react";

import { TANK_TYPES, TankType } from "../../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS, TURRET_LENGTH } from "../../shared/sim/field";
import { TRIPLE_SPREAD } from "../../shared/weapons";
import { PLAYER_COLORS } from "../colors";
import { drawBarrels, drawOldTankBody, drawTankBody, TANK_NAMES } from "../tanks";

/** How large the tanks are shown: as on the field at its full size, as in the picker of a tank, and larger. */
const SIZES = [
  { name: "As on the field", scale: 1 },
  { name: "As in the picker", scale: 2 },
  { name: "4 times", scale: 4 },
  { name: "8 times", scale: 8 }
];

/** The angle of the barrel in the pictures, as in the picker. */
const ANGLE = 60;
// Room for the widest tank and its barrel, in pixels of the field
const ROOM_WIDTH = Math.max(...Object.values(TANK_WIDTHS)) + 10;
const ROOM_HEIGHT = TANK_HEIGHT + TURRET_LENGTH + 6;
/** How deep the ground under a tank is shown, in pixels of the field. */
const GROUND = 3;

/**
 * A tank drawn as on the field, on a strip of ground under a sky, with its barrel up at an angle. Sharp on a screen
 * of any density, as the field is.
 */
function TankPicture({ type, color, scale, old }: { type: TankType; color: string; scale: number; old: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const width = ROOM_WIDTH * scale;
  const height = ROOM_HEIGHT * scale;
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    const ratio = window.devicePixelRatio || 1;
    context.setTransform(ratio * scale, 0, 0, ratio * scale, 0, 0);
    const sky = context.createLinearGradient(0, 0, 0, ROOM_HEIGHT);
    sky.addColorStop(0, "#2c2c7a");
    sky.addColorStop(1, "#7a5aa8");
    context.fillStyle = sky;
    context.fillRect(0, 0, ROOM_WIDTH, ROOM_HEIGHT);
    context.fillStyle = "#8a6a3c";
    context.fillRect(0, ROOM_HEIGHT - GROUND, ROOM_WIDTH, GROUND);
    const x = ROOM_WIDTH / 2;
    const y = ROOM_HEIGHT - GROUND;
    if (!old) {
      drawBarrels(context, type, x, y, ANGLE, color);
      drawTankBody(context, type, x, y, color);
      return;
    }
    // The old barrel: a line in the colour of the player from the top of the turret, and two more, shorter, turned to
    // each side for the triple turret
    context.strokeStyle = color;
    context.lineWidth = 3;
    context.lineCap = "round";
    context.beginPath();
    for (const turn of type === "triple" ? [0, -TRIPLE_SPREAD, TRIPLE_SPREAD] : [0]) {
      const angle = ((ANGLE + turn) * Math.PI) / 180;
      const length = turn === 0 ? TURRET_LENGTH : TURRET_LENGTH * 0.75;
      context.moveTo(x, y - TANK_HEIGHT);
      context.lineTo(x + Math.cos(angle) * length, y - TANK_HEIGHT - Math.sin(angle) * length);
    }
    context.stroke();
    drawOldTankBody(context, type, x, y, color);
  }, [type, color, scale, old]);
  const ratio = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  return (
    <canvas
      ref={canvas}
      width={Math.round(width * ratio)}
      height={Math.round(height * ratio)}
      style={{ width, height }}
      aria-label={`${TANK_NAMES[type]}, ${old ? "old" : "new"}`}
      role="img"
    />
  );
}

/**
 * The new pictures of the tanks (issue 143) beside the old ones: at the size of the field, of the picker and larger,
 * and in the colours of all the players. Not linked from anywhere: it is for deciding whether the look is wanted.
 */
export default function Tanks() {
  return (
    <section className="view symbols">
      <h2>Tanks</h2>
      <p>
        The new pictures of the tanks beside the old ones. They are as wide and as high as before, so where a tank is
        hit does not change. The barrels are tubes now, with a thicker muzzle.
      </p>
      <table className="symbols__table tanks__table">
        <thead>
          <tr>
            <th />
            {SIZES.map((size) => (
              <th key={size.name} colSpan={2}>
                {size.name}
              </th>
            ))}
          </tr>
          <tr>
            <th />
            {SIZES.map((size) => (
              <React.Fragment key={size.name}>
                <th>Old</th>
                <th>New</th>
              </React.Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {TANK_TYPES.map((type) => (
            <tr key={type}>
              <th scope="row">{TANK_NAMES[type]}</th>
              {SIZES.map((size) =>
                [true, false].map((old) => (
                  <td key={`${size.name}${old}`}>
                    <TankPicture type={type} color={PLAYER_COLORS[0]} scale={size.scale} old={old} />
                  </td>
                ))
              )}
            </tr>
          ))}
        </tbody>
      </table>

      <h3>In the colours of the players</h3>
      {[false, true].map((old) => (
        <table key={String(old)} className="symbols__table tanks__table">
          <caption>{old ? "Old, as in the picker" : "New, as in the picker"}</caption>
          <tbody>
            {TANK_TYPES.map((type) => (
              <tr key={type}>
                <th scope="row">{TANK_NAMES[type]}</th>
                {PLAYER_COLORS.map((color) => (
                  <td key={color}>
                    <TankPicture type={type} color={color} scale={2} old={old} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </section>
  );
}
