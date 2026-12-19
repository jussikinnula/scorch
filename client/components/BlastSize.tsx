import React, { useEffect, useRef } from "react";

import { DEFAULT_TANK } from "../../shared/protocol";
import { ORIGINAL_SCALE } from "../../shared/sim/shots";
import { playerColor } from "../colors";
import { drawTankBody } from "../tankPaint";

/** The largest radius drawn, in pixels of the original: that of a Nuke, so that every size fits on the same scale. */
const LARGEST = 75;
/** How large the picture is, in pixels of the field. */
const WIDE = LARGEST * ORIGINAL_SCALE * 2 + 12;
const HIGH = LARGEST * ORIGINAL_SCALE + 14;

interface Props {
  /** How far the explosion reaches, in pixels of the original. */
  radius: number;
}

/**
 * How large an explosion is beside a tank, drawn by the paint of the tanks of the game, on the same scale for every
 * weapon: so that the sizes can be compared at a glance.
 */
export default function BlastSize({ radius }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sharp = Math.ceil(window.devicePixelRatio || 1);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, WIDE * sharp, HIGH * sharp);
    context.save();
    context.scale(sharp, sharp);
    const ground = HIGH - 4;
    const middle = WIDE / 2;
    const r = Math.min(LARGEST, radius) * ORIGINAL_SCALE;
    // The part of the explosion that is over the ground, and the ground
    context.beginPath();
    context.arc(middle, ground, r, Math.PI, 0);
    context.closePath();
    context.fillStyle = "rgba(255, 170, 60, 0.35)";
    context.strokeStyle = "rgba(255, 200, 90, 0.9)";
    context.lineWidth = 1.5;
    context.fill();
    context.stroke();
    context.fillStyle = "rgba(160, 120, 70, 0.8)";
    context.fillRect(0, ground, WIDE, HIGH - ground);
    drawTankBody(context, DEFAULT_TANK, middle, ground, playerColor(1));
    context.restore();
  }, [radius, sharp]);
  return (
    <canvas
      ref={canvas}
      className="blast-size"
      width={WIDE * sharp}
      height={HIGH * sharp}
      role="img"
      aria-label={`An explosion of radius ${radius} beside a tank`}
    />
  );
}
