import React from "react";

import { MIN_PLAYERS, RoomState } from "../../shared/protocol";
import { teamsInPlay } from "../../shared/teams";
import type { CastCommand } from "../cast";
import { formatCode } from "../code";
import { toUrl } from "../routes";
import AgainJoin from "./AgainJoin";
import AgainStatus from "./AgainStatus";
import { CastIcon } from "./Icons";
import PlayerList from "./PlayerList";
import QrCode from "./QrCode";
import Standings, { gameOutcome, resultPlayers } from "./Standings";
import { TeamName } from "./TeamMark";
import SystemMenu from "./SystemMenu";
import ViewTop from "./ViewTop";
import VolumeControl from "./VolumeControl";
import { setSound, useSound } from "../sound/sound";

interface Props {
  /** The room as the TV shows it. */
  state: RoomState | null;
  /** The token of joining the room. */
  token: string | null;
  /** Whether the TV is connected to the server. */
  connected: boolean;
  /** Why the TV is no longer the screen of the room, e.g. the game has ended. */
  problem: string | null;
  /** Asks the TV to do something, as the screen of the room. */
  onCommand: (command: CastCommand) => void;
  onStop: () => void;
}

/**
 * What the remote control tells of the room, as the TV does: the players in the lobby, whose turn it is in a round,
 * and how many are ready in the shop. Null at the end of the game, which is told by its outcome.
 */
export function remoteStatus(state: RoomState | null): string | null {
  if (!state) return "Connecting to the TV…";
  const { players, settings } = state;
  const name = (id: number) => players.find((player) => player.id === id)?.name ?? "";
  if (state.phase === "lobby")
    return `${players.length} of ${settings.maxPlayers} players. The players join with their phones, by the QR code on the TV or here.`;
  if (state.phase === "playing") {
    const round = `Round ${state.round} of ${settings.rounds}.`;
    if (state.defense) return `${round} Auto Defense.`;
    if (state.turn) return `${round} Turn of ${name(state.turn.player)}.`;
    if (state.volley) return `${round} ${state.volley.ready.length} of ${state.alive.length} ready.`;
    return round;
  }
  if (state.phase === "shop")
    return `The shop is open. Round ${state.round + 1} of ${settings.rounds} starts when everyone is ready. ${state.shop?.ready.length ?? 0} of ${players.length} ready.`;
  return null;
}

/**
 * The computer that casts the big screen to a TV, while it casts: nobody can press anything on the TV, so all that
 * the big screen has to press is here. The computer does not play: the players join with their phones.
 */
export default function CastRemote({ state, token, connected, problem, onCommand, onStop }: Props) {
  const joinUrl = token && toUrl({ view: "join", token });
  const players = state?.players ?? [];
  const teams = state ? teamsInPlay(state.settings.teams, players) !== "none" : false;
  const phase = state?.phase;

  const { castVolume } = useSound();
  const status = remoteStatus(state);
  // At the end, the same as the TV says: the winner, the team that won, or a draw
  const outcome = state && phase === "finished" ? gameOutcome(resultPlayers(state), state.settings) : null;
  const ending =
    outcome && outcome.team !== null ? (
      <>
        <TeamName team={outcome.team} /> wins the game
      </>
    ) : outcome?.winner ? (
      `${outcome.winner.name} wins the game`
    ) : (
      "It's a draw!"
    );

  // Stop casting and the volume of the TV are in a bar of their own at the top, which stays in view however long the
  // rest is (issue 270): at the end of a game of many, the bottom of the remote is below the window of a laptop
  const bar = (
    <div className="cast-bar">
      <span className="cast-bar__what">
        <CastIcon connected /> Casting to the TV
      </span>
      {/* The sound is played on the TV: this is its volume, which is sent there with the other sound settings */}
      <VolumeControl volume={castVolume} onChange={(volume) => setSound({ castVolume: volume })} />
      <button type="button" className="button button--pictured cast-stop" onClick={onStop}>
        <CastIcon connected />
        Stop casting
      </button>
    </div>
  );

  // The TV shows the same: the remote control has nothing left to do but stop casting
  if (problem) {
    return (
      <div className="cast-remote">
        {bar}
        <section className="view">
          <h2>{problem}</h2>
          <p>
            {/* A new game is not cast by itself: the TV, which shows only the end of this one, is let go */}
            <a href="#/" onClick={onStop}>
              Start a new game
            </a>
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="cast-remote">
      {bar}
      <section className="view screen big-screen">
        {/* Only the lobby has the way to join: later the column would stand empty beside the rest */}
        {joinUrl && phase === "lobby" && (
          <div className="screen__join">
            <QrCode value={joinUrl} label="QR code for joining the game" />
            <p className="screen__code">
              Join at {new URL(document.baseURI).host} with the code <strong>{formatCode(token)}</strong>
            </p>
          </div>
        )}
        <div className="screen__room">
          <ViewTop
            title={
              <>
                <CastIcon connected /> Casting to the TV
              </>
            }
          />
          <p className="note" role="status">
            {connected ? (status ?? ending) : "The TV lost its connection to the server. Reconnecting…"}
          </p>
          {state && phase === "lobby" && (
            <PlayerList
              players={players}
              teams={state.settings.teams !== "none"}
              onKick={(player) => onCommand({ type: "kick", id: player.id })}
            />
          )}
          {state && phase !== "lobby" && phase !== "playing" && (
            <Standings
              players={resultPlayers(state)}
              scoring={state.settings.scoring}
              money={phase === "shop"}
              teams={teams}
            />
          )}
          {state && phase === "finished" && <AgainStatus state={state} />}
          {state && <AgainJoin state={state} token={token} />}
          <div className="screen__controls">
            {phase === "lobby" && (
              <button
                className="button button--primary"
                onClick={() => onCommand({ type: "start" })}
                disabled={players.length < MIN_PLAYERS}
              >
                Start the game
              </button>
            )}
            {phase === "finished" && (
              <button className="button button--primary" onClick={() => onCommand({ type: "lobby" })}>
                New game
              </button>
            )}
            {/* The System menu of the big screen: Clear Screen is done on the TV, where the field is drawn */}
            {/* Its sound switches and volume are the TV's: the TV plays the sound (Screen sends them there) */}
            {phase === "playing" && (
              <SystemMenu
                onClear={() => onCommand({ type: "clear" })}
                onMassKill={() => onCommand({ type: "massKill" })}
                volumeOf="castVolume"
              />
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
