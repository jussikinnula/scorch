import React, { useId } from "react";

import { EMBLEM_SIZE, TEAM_LIST, teamName } from "../../shared/teams";
import { Layer, metalLayers, Moved } from "../emblemMetal";

/**
 * The emblem of a team as a picture: its shapes in the colours of the team, with a dark edge around its outline.
 *
 * @param title What the picture is, for where the name of the team is not written beside it.
 */
export function Emblem({ team, title }: { team: number; title?: string }) {
  const { emblem, colours } = TEAM_LIST[team] ?? TEAM_LIST[0];
  return (
    <svg
      className="team"
      viewBox={`-1.5 -1.5 ${EMBLEM_SIZE + 3} ${EMBLEM_SIZE + 3}`}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      <path d={emblem[0].d} fill="none" stroke="rgba(0, 0, 0, 0.6)" strokeWidth={3} strokeLinejoin="round" />
      {emblem.map((part) => (
        <path key={part.d} d={part.d} fill={colours[part.fill]} />
      ))}
    </svg>
  );
}

const transform = ({ dx, dy }: Moved) => (dx || dy ? `translate(${dx ?? 0} ${dy ?? 0})` : undefined);

/** A layer of a fine emblem as SVG: its paint as a gradient of its own, and each of its clips around it. */
function MetalLayer({ layer, id }: { layer: Layer; id: string }) {
  const { paint, width, clips = [] } = layer;
  const colour = typeof paint === "string" ? paint : `url(#${id})`;
  let element = (
    <path
      d={layer.d}
      transform={transform(layer)}
      fill={width === undefined ? colour : "none"}
      stroke={width === undefined ? undefined : colour}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin={layer.join ?? "round"}
    />
  );
  clips.forEach((_, index) => {
    element = <g clipPath={`url(#${id}-clip${index})`}>{element}</g>;
  });
  return (
    <>
      {typeof paint !== "string" &&
        ("linear" in paint ? (
          <linearGradient
            id={id}
            gradientUnits="userSpaceOnUse"
            x1={paint.linear[0]}
            y1={paint.linear[1]}
            x2={paint.linear[2]}
            y2={paint.linear[3]}
          >
            {paint.stops.map(([offset, stop]) => (
              <stop key={offset} offset={offset} stopColor={stop} />
            ))}
          </linearGradient>
        ) : (
          <radialGradient
            id={id}
            gradientUnits="userSpaceOnUse"
            cx={paint.radial[0]}
            cy={paint.radial[1]}
            r={paint.radial[2]}
            fx={paint.radial[3]}
            fy={paint.radial[4]}
          >
            {paint.stops.map(([offset, stop]) => (
              <stop key={offset} offset={offset} stopColor={stop} />
            ))}
          </radialGradient>
        ))}
      {clips.map((clip, index) => (
        <clipPath key={index} id={`${id}-clip${index}`}>
          <path d={clip.d} transform={transform(clip)} />
        </clipPath>
      ))}
      {element}
    </>
  );
}

/**
 * The emblem of a team as a fine picture, as if made of metal (`metalLayers`): for where it is large, as on the
 * front page. The field draws the same layers with `drawFineEmblem`.
 */
export function FineEmblem({ team, className }: { team: number; className?: string }) {
  const theTeam = TEAM_LIST[team] ?? TEAM_LIST[0];
  // The ids of the gradients and the clips, one set for each picture on the page
  const id = `emblem${useId().replace(/:/g, "")}`;
  return (
    <svg
      className={className}
      viewBox={`-1.5 -1.5 ${EMBLEM_SIZE + 3} ${EMBLEM_SIZE + 3}`}
      aria-hidden="true"
      focusable="false"
      data-fine-emblem={theTeam.name}
    >
      {metalLayers(theTeam).map((layer, index) => (
        <MetalLayer key={index} layer={layer} id={`${id}-${index}`} />
      ))}
    </svg>
  );
}

/** The mark of the team of a player, beside its name: the emblem of the team. The colours of the tanks are those of the players. */
export default function TeamMark({ team }: { team: number }) {
  return <Emblem team={team} title={teamName(team)} />;
}

/** The name of a team with its emblem before it, for where a team is told of. */
export function TeamName({ team }: { team: number }) {
  return (
    <span className="team-name">
      <Emblem team={team} />
      {teamName(team)}
    </span>
  );
}

interface PickerProps {
  /** The team that is chosen now. */
  value: number;
  onChange: (team: number) => void;
  /** What the buttons are for, when they are not those of the player itself. */
  label?: string;
  /** Whether a team can be chosen now: the teams of a game stay even. Any team, when not given. */
  allowed?: (team: number) => boolean;
}

/** The teams to choose from, as a row of buttons with the emblem and the name of each. */
export function TeamPicker({ value, onChange, label = "Your team", allowed }: PickerProps) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <span>{label}</span>
      {TEAM_LIST.map(({ name }, team) => (
        <button
          type="button"
          key={team}
          className={`button button--small${value === team ? " button--chosen" : ""}`}
          aria-pressed={value === team}
          aria-label={teamName(team)}
          disabled={value !== team && allowed !== undefined && !allowed(team)}
          title={value !== team && allowed && !allowed(team) ? "The teams must stay even" : undefined}
          onClick={() => onChange(team)}
        >
          <Emblem team={team} /> {name}
        </button>
      ))}
    </div>
  );
}
