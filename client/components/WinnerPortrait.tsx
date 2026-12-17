import React from "react";

import { playerColor } from "../colors";
import Halo from "./Halo";
import { gameOutcome } from "./Standings";
import TankPicture from "./TankPicture";
import { FineEmblem } from "./TeamMark";

/**
 * Who won the game, as a picture beside how it ended: the tank of the winner, or the emblem of the team, large in
 * the halo. A draw has no winner, and so no picture.
 */
export default function WinnerPortrait({ outcome }: { outcome: ReturnType<typeof gameOutcome> | null }) {
  const { winner, team } = outcome ?? { winner: null, team: null };
  if (!winner && team === null) return null;
  return (
    <div className="portrait" aria-hidden="true">
      <Halo />
      {winner ? (
        <TankPicture type={winner.tank} color={playerColor(winner.id)} scale={6} />
      ) : (
        <FineEmblem team={team!} className="portrait__emblem" />
      )}
    </div>
  );
}
