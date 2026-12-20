import React from "react";

import { PlayerInfo } from "../../shared/protocol";
import { playerColor } from "../colors";
import TeamMark from "./TeamMark";

/**
 * Muting another player (issue 417): the host of an online game mutes for everyone in it, the others on their own
 * device only. A muted player's name and speech bubbles are hidden; it still plays.
 */
export interface Muting {
  /** The id of the player of this device, who is not muted by itself. */
  self: number;
  /** Whether a mute is for everyone in the game: the host's is. */
  forEveryone: boolean;
  isMuted: (player: PlayerInfo) => boolean;
  onMute: (player: PlayerInfo) => void;
}

/** The button that mutes or unmutes a player. */
export function MuteButton({ player, muting }: { player: PlayerInfo; muting: Muting }) {
  const muted = muting.isMuted(player);
  return (
    <button
      type="button"
      className="button button--small"
      aria-pressed={muted}
      aria-label={`${muted ? "Unmute" : "Mute"} ${player.name}${muting.forEveryone ? " for everyone" : ""}`}
      onClick={() => muting.onMute(player)}
    >
      {muted ? "Unmute" : "Mute"}
    </button>
  );
}

interface Props {
  players: PlayerInfo[];
  /** The id of the player of this device, if it is one. */
  self?: number;
  /** Removes a player. Without it there are no buttons for removing. */
  onKick?: (player: PlayerInfo) => void;
  /** Whether the game is set to be played in teams: the team of each player is marked. */
  teams?: boolean;
  /** Muting the others. Without it there are no buttons for muting. */
  muting?: Muting;
}

/**
 * The players of a room, each with the colour of its tank. A player whose device is not connected
 * stays in the list, but looks different: dimmed, with a hollow colour and a label.
 */
export default function PlayerList({ players, self, onKick, teams = false, muting }: Props) {
  if (players.length === 0) return <p className="note">Nobody has joined yet.</p>;

  return (
    <ul className="players">
      {players.map((player) => (
        <li key={player.id} className={`players__player${player.connected ? "" : " players__player--away"}`}>
          <span
            className="players__color"
            style={player.connected ? { background: playerColor(player.id) } : { borderColor: playerColor(player.id) }}
          />
          <span className="players__name">
            {player.name}
            {player.id === self && " (you)"}
          </span>
          {/* Beside the name and not in it: a long name ends in an ellipsis, and the emblem stays whole */}
          {teams && <TeamMark team={player.team} />}
          {!player.connected && <span className="players__status">Disconnected</span>}
          {muting && player.id !== muting.self && <MuteButton player={player} muting={muting} />}
          {onKick && player.id !== self && (
            <button
              className="button button--small"
              onClick={() => onKick(player)}
              aria-label={`Remove ${player.name}`}
            >
              Remove
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
