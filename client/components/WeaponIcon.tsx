import React from "react";

import { ICON_HEIGHT, ICON_WIDTH, iconRuns, ICONS } from "../icons";

interface Props {
  /** The id of the weapon or the accessory. */
  id: string;
}

/**
 * The icon of a weapon or an accessory, as in the shop and the status bar of the original. What has no
 * icon there takes the same room, so that the names in a list still line up.
 */
export default function WeaponIcon({ id }: Props) {
  const icon = ICONS[id];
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
