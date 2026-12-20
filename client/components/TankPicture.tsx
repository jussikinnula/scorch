import React, { useEffect, useRef } from "react";

import { TankType } from "../../shared/protocol";
import { TANK_WIDTHS } from "../../shared/sim/field";
import { drawBarrels, drawTankBody } from "../tankPaint";

/**
 * The picture in pixels of the field: as wide as the widest tank, with its barrel low so that a row can be low too.
 * The tip of the barrel is higher than the rest, and the highest of all is the left barrel of a triple turret: the
 * canvas has room for it over the height that the picture takes in the page (issue 473), and that room is drawn over
 * what is above the picture, as the halo of the leader is.
 */
export const PICTURE = { width: 40, height: 22, over: 4, angle: 28 };

/** Draws the tank in pixels of the field, on a canvas as large as the picture and its room over it. */
export function drawTankPicture(context: CanvasRenderingContext2D, type: TankType, color: string) {
  // The barrel is over the right half: the body is a little to the left, so that the whole is in the middle
  const x = Math.min(PICTURE.width / 2 - 2, TANK_WIDTHS[type] / 2 + 3);
  const y = PICTURE.over + PICTURE.height - 1;
  drawBarrels(context, type, x, y, PICTURE.angle, color);
  drawTankBody(context, type, x, y, color, PICTURE.angle);
}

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
  const [width, height] = [PICTURE.width * sharp, (PICTURE.over + PICTURE.height) * sharp];
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, width, height);
    context.save();
    context.scale(sharp, sharp);
    drawTankPicture(context, type, color);
    context.restore();
  }, [type, color, sharp, width, height]);
  // The room over the picture is taken back from the page by a margin as high, in parts of its width (index.css)
  const style = { "--over": PICTURE.over / PICTURE.width } as React.CSSProperties;
  return <canvas ref={canvas} width={width} height={height} style={style} aria-hidden="true" />;
}
