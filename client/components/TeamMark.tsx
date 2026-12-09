import React from "react";

import { TEAMS } from "../../shared/protocol";
import { teamMark, teamName } from "../../shared/teams";

/** The mark of the team of a player, beside its name: the letter of the team. The colours are those of the tanks. */
export default function TeamMark({ team }: { team: number }) {
  return (
    <abbr className="team" title={teamName(team)}>
      {teamMark(team)}
    </abbr>
  );
}

interface PickerProps {
  /** The team that is chosen now. */
  value: number;
  onChange: (team: number) => void;
  /** What the buttons are for, when they are not those of the player itself. */
  label?: string;
}

/** The teams to choose from, as a row of buttons. */
export function TeamPicker({ value, onChange, label = "Your team" }: PickerProps) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <span>{label}</span>
      {Array.from({ length: TEAMS }, (_, team) => (
        <button
          type="button"
          key={team}
          className={`button button--small${value === team ? " button--chosen" : ""}`}
          aria-pressed={value === team}
          aria-label={teamName(team)}
          onClick={() => onChange(team)}
        >
          {teamMark(team)}
        </button>
      ))}
    </div>
  );
}
