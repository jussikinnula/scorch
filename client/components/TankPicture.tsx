import React, { useEffect, useRef } from "react";

import { TankType } from "../../shared/protocol";
import { TANK_WIDTHS } from "../../shared/sim/field";
import { drawBarrels, drawTankBody } from "../tankPaint";

/** The picture in pixels of the field: as wide as the widest tank, with its barrel low so that a row can be low too. */
const PICTURE = { width: 40, height: 22, angle: 28 };

interface Props {
  type: TankType;
  color: string;
  /** How many pixels of the page a pixel of the field is, about: how sharp the picture is. */
  scale?: number;
}

/** The tank of a player as a small picture, in the colour of the player: for a list, and for the winner of a game. */
export default function TankPicture({ type, color, scale = 2 }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sharp = scale * Math.ceil(window.devicePixelRatio || 1);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, PICTURE.width * sharp, PICTURE.height * sharp);
    context.save();
    context.scale(sharp, sharp);
    // The barrel is over the right half: the body is a little to the left, so that the whole is in the middle
    const x = Math.min(PICTURE.width / 2 - 2, TANK_WIDTHS[type] / 2 + 3);
    const y = PICTURE.height - 1;
    drawBarrels(context, type, x, y, PICTURE.angle, color);
    drawTankBody(context, type, x, y, color, PICTURE.angle);
    context.restore();
  }, [type, color, sharp]);
  return <canvas ref={canvas} width={PICTURE.width * sharp} height={PICTURE.height * sharp} aria-hidden="true" />;
}
