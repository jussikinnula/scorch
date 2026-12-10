import React, { useId } from "react";

import { FINE_ICONS } from "../fineIcons";
import { ICON_HEIGHT, ICON_WIDTH, iconRuns, ICONS } from "../icons";

interface Props {
  /** The id of the weapon or the accessory. */
  id: string;
  /** The pixels of the original instead of the drawing, for the page that shows the two side by side. */
  pixels?: boolean;
}

/**
 * The icon of a weapon or an accessory, as in the shop and the status bar of the original: drawn without its
 * pixels, so that it is sharp at any size (`fineIcons.ts`), or as the pixels themselves where asked. What has no
 * icon there takes the same room, so that the names in a list still line up.
 */
export default function WeaponIcon({ id, pixels = false }: Props) {
  const icon = ICONS[id];
  const shapes = pixels ? undefined : FINE_ICONS[id];
  // The id of the mask that cuts the tunnels out, one for each icon on the page
  const mask = `cut${useId().replace(/:/g, "")}`;
  if (shapes) {
    const drawn = shapes.filter((shape) => !shape.cut);
    const cuts = shapes.filter((shape) => shape.cut);
    return (
      <svg
        className="icon"
        viewBox={`0 0 ${ICON_WIDTH} ${ICON_HEIGHT}`}
        aria-hidden="true"
        focusable="false"
        data-icon={id}
        data-fine=""
      >
        {/* What is cut out shows what is behind the icon: a mask, as the shapes are drawn on any background */}
        {cuts.length > 0 && (
          <mask id={mask} maskUnits="userSpaceOnUse" x={0} y={0} width={ICON_WIDTH} height={ICON_HEIGHT}>
            <rect width={ICON_WIDTH} height={ICON_HEIGHT} fill="#fff" />
            {cuts.map((shape, index) => (
              <path
                key={index}
                d={shape.d}
                fill="none"
                stroke="#000"
                strokeWidth={shape.width}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
          </mask>
        )}
        <g mask={cuts.length > 0 ? `url(#${mask})` : undefined}>
          {drawn.map((shape, index) => (
            <path
              key={index}
              d={shape.d}
              fill={shape.fill ?? "none"}
              fillRule="evenodd"
              stroke={shape.stroke}
              strokeWidth={shape.width}
              strokeDasharray={shape.dash}
              strokeDashoffset={shape.offset}
              strokeLinecap={shape.dash ? "butt" : "round"}
              strokeLinejoin="round"
            />
          ))}
        </g>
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
