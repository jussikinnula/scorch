import React from "react";

import { FINE_ICONS } from "../fineIcons";
import { ICON_HEIGHT, ICON_WIDTH, iconRuns, ICONS } from "../icons";

interface Props {
  /** The id of the weapon or the accessory. */
  id: string;
  /** Drawn without pixels where there is such a drawing of it (a trial, issue 145): the pixels otherwise. */
  fine?: boolean;
}

/**
 * The icon of a weapon or an accessory, as in the shop and the status bar of the original. What has no
 * icon there takes the same room, so that the names in a list still line up.
 */
export default function WeaponIcon({ id, fine = false }: Props) {
  const icon = ICONS[id];
  const shapes = fine ? FINE_ICONS[id] : undefined;
  if (shapes) {
    return (
      <svg
        className="icon"
        viewBox={`0 0 ${ICON_WIDTH} ${ICON_HEIGHT}`}
        aria-hidden="true"
        focusable="false"
        data-icon={id}
        data-fine=""
      >
        {shapes.map((shape, index) => (
          <path
            key={index}
            d={shape.d}
            fill={shape.fill ?? "none"}
            stroke={shape.stroke}
            strokeWidth={shape.width}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </svg>
    );
  }
  return (
    <svg
      className="icon"
      viewBox={`0 0 ${ICON_WIDTH} ${ICON_HEIGHT}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
      data-icon={icon ? id : undefined}
    >
      {icon &&
        iconRuns(icon).map((run) => (
          <rect key={`${run.x},${run.y}`} x={run.x} y={run.y} width={run.width} height={1} fill={run.color} />
        ))}
    </svg>
  );
}
