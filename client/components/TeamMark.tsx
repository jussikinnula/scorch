import React, { useId } from "react";

import { EMBLEM_SIZE, TEAM_LIST, teamName } from "../../shared/teams";
import { depthStops, EMBLEM_DEPTH, emblemColours, isRaised } from "../emblemDepth";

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

/**
 * The emblem of a team as a fine picture with depth (`EMBLEM_DEPTH`): for where it is large, as on the front page.
 * The field draws the same with `drawFineEmblem`.
 */
export function FineEmblem({ team, className }: { team: number; className?: string }) {
  const theTeam = TEAM_LIST[team] ?? TEAM_LIST[0];
  const { emblem, colours } = theTeam;
  // The ids of the gradients and the clips, one set for each picture on the page
  const id = `emblem${useId().replace(/:/g, "")}`;
  const { shadow, edge, bevel } = EMBLEM_DEPTH;
  return (
    <svg
      className={className}
      viewBox={`-1.5 -1.5 ${EMBLEM_SIZE + 3} ${EMBLEM_SIZE + 3}`}
      aria-hidden="true"
      focusable="false"
      data-fine-emblem={theTeam.name}
    >
      <defs>
        {emblemColours(theTeam).map((fill) => (
          <linearGradient
            key={fill}
            id={`${id}-${fill}`}
            gradientUnits="userSpaceOnUse"
            x1={0}
            y1={0}
            x2={EMBLEM_SIZE}
            y2={EMBLEM_SIZE}
          >
            {depthStops(colours[fill]).map(([offset, colour]) => (
              <stop key={offset} offset={offset} stopColor={colour} />
            ))}
          </linearGradient>
        ))}
        {emblem.map((part, index) => (
          <clipPath key={part.d} id={`${id}-clip${index}`}>
            <path d={part.d} />
          </clipPath>
        ))}
      </defs>
      <path d={emblem[0].d} transform={`translate(${shadow.x} ${shadow.y})`} fill={shadow.colour} />
      <path d={emblem[0].d} fill="none" stroke={edge.colour} strokeWidth={edge.width} strokeLinejoin="round" />
      {emblem.map((part, index) => {
        // The light falls from the top left on what stands out, and from the bottom right in a hollow
        const towards = isRaised(part) ? bevel.offset : -bevel.offset;
        return (
          <g key={part.d}>
            <path d={part.d} fill={`url(#${id}-${part.fill})`} />
            <g clipPath={`url(#${id}-clip${index})`} fill="none" strokeWidth={bevel.width} strokeLinejoin="round">
              <path d={part.d} transform={`translate(${towards} ${towards})`} stroke={bevel.light} />
              <path d={part.d} transform={`translate(${-towards} ${-towards})`} stroke={bevel.dark} />
            </g>
          </g>
        );
      })}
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
