import React from "react";

import { MIN_PLAYERS, RoomState } from "../../shared/protocol";
import { teamsInPlay } from "../../shared/teams";
import type { CastCommand } from "../cast";
import { formatCode } from "../code";
import { toUrl } from "../routes";
import { CastIcon } from "./Icons";
import PlayerList from "./PlayerList";
import QrCode from "./QrCode";
import SoundControls from "./SoundControls";
import Standings from "./Standings";
import SystemMenu from "./SystemMenu";
import ViewTop from "./ViewTop";

interface Props {
  /** The room as the TV shows it. */
  state: RoomState | null;
  /** The token of joining the room. */
  token: string | null;
  /** Asks the TV to do something, as the screen of the room. */
  onCommand: (command: CastCommand) => void;
  onStop: () => void;
}

/**
 * The computer that casts the big screen to a TV, while it casts: nobody can press anything on the TV, so all that
 * the big screen has to press is here. The computer does not play: the players join with their phones.
 */
export default function CastRemote({ state, token, onCommand, onStop }: Props) {
  const joinUrl = token && toUrl({ view: "join", token });
  const players = state?.players ?? [];
  const teams = state ? teamsInPlay(state.settings.teams, players) !== "none" : false;
  const phase = state?.phase;

  const status = !state
    ? "Connecting to the TV…"
    : phase === "lobby"
      ? `${players.length} of ${state.settings.maxPlayers} players. The players join with their phones, by the QR code on the TV or here.`
      : phase === "playing"
        ? `Round ${state.round} of ${state.settings.rounds}`
        : phase === "shop"
          ? `The shop is open. Round ${state.round + 1} of ${state.settings.rounds} starts when everyone is ready.`
          : "The game is over.";

  return (
    <section className="view screen big-screen">
      <div className="screen__join">
        {joinUrl && phase === "lobby" && (
          <>
            <QrCode value={joinUrl} label="QR code for joining the game" />
            <p className="screen__code">
              Join at {new URL(document.baseURI).host} with the code <strong>{formatCode(token)}</strong>
            </p>
          </>
        )}
      </div>
      <div className="screen__room">
        <ViewTop
          title={
            <>
              <CastIcon connected /> Casting to the TV
            </>
          }
        />
        <p className="note" role="status">
          {status}
        </p>
        {state && phase === "lobby" && (
          <PlayerList
            players={players}
            teams={state.settings.teams !== "none"}
            onKick={(player) => onCommand({ type: "kick", id: player.id })}
          />
        )}
        {state && phase !== "lobby" && phase !== "playing" && (
          <Standings players={players} scoring={state.settings.scoring} money={phase === "shop"} teams={teams} />
        )}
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
          {phase === "playing" && (
            <SystemMenu
              onClear={() => onCommand({ type: "clear" })}
              onMassKill={() => onCommand({ type: "massKill" })}
            />
          )}
          {/* The sound is played on the TV, by the choices made here */}
          <SoundControls />
          <button className="button button--pictured" onClick={onStop}>
            <CastIcon connected />
            Stop casting
          </button>
        </div>
      </div>
    </section>
  );
}
