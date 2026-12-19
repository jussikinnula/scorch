import React, { useRef, useState } from "react";

import { MIN_PLAYERS } from "../../shared/protocol";
import { teamsInPlay } from "../../shared/teams";
import Field, { explosionsUntil, FieldPart } from "../components/Field";
import CloseUp from "../components/CloseUp";
import { closeUpStyle } from "../components/closeUpTrial";
import { FieldPoint } from "../../shared/protocol";
import { useMediaQuery } from "../hooks/useMediaQuery";
import SettingsSummary from "../components/SettingsSummary";
import { Api, useApiMessages } from "../hooks/useApiConnection";
import { useCountdown } from "../hooks/useCountdown";
import { useFieldView } from "../hooks/useFieldView";
import { useGameAnalytics } from "../hooks/useGameAnalytics";
import { formatCode } from "../code";
import { toUrl } from "../routes";
import { effects } from "../sound/sound";
import AdBanner from "../components/AdBanner";
import { Reassign } from "../components/SystemMenu";
import Controller from "./Controller";

/** A tall phone held upright: as `.online__close` in index.css. */
export const TALL_UPRIGHT = "(max-width: 600px) and (orientation: portrait) and (min-height: 701px)";

interface Props {
  api: Api;
  room: string;
  localPlayerKey?: string;
  onSettings?: () => void;
  /** In single player: Reassign Players of the System Menu. */
  reassign?: Reassign;
  /** In single player with Fast Computers: the rest of a round goes faster once the tank of the player is destroyed. */
  fastForward?: boolean;
}

/**
 * A player of an online game: the playing field and the controls of the tank on the same page. The
 * controls and everything else a player has are those of a controller of a hotseat game; around
 * them are the field, the link to the game and its settings, which were chosen when the game was
 * created and cannot be changed, and for the host the button that starts the game.
 */
export default function Play({ api, room, localPlayerKey, onSettings, reassign, fastForward }: Props) {
  const { state, field, bubbles, action, flying, clearTraces } = useFieldView(api, room);
  const [self, setSelf] = useState<number | null>(null);
  // The host counts the game for everyone in it
  useGameAnalytics(state, self !== null && state?.host === self);
  const [token, setToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const playAgain = useRef(false);
  // The aim of this player as the controls have it: its own turret follows them at once, on anyone's turn.
  // The server does not send a player its own aim back.
  const [aim, setAim] = useState<{ angle: number; power: number } | null>(null);
  // A tall phone held upright, which has room for a close-up under the field (issue 379): the same as in index.css
  const tall = useMediaQuery(TALL_UPRIGHT);
  const [style] = useState(closeUpStyle);
  const near = tall && style.place !== "off";
  // The place of the field under a finger, which the close-up shows (issue 380)
  const finger = useRef<FieldPoint | null>(null);
  // The part of the field the close-up shows, which is framed on the field while a finger looks around with it
  const seen = useRef<FieldPart | null>(null);
  const shown =
    field && aim && self !== null
      ? {
          ...field,
          tanks: field.tanks.map((tank) => (tank.id === self && tank.energy > 0 ? { ...tank, ...aim } : tank))
        }
      : field;

  useApiMessages(api, (message) => {
    if (message.type === "joined" && message.room === room) setSelf(message.id);
    else if (message.type === "token") setToken(message.token);
    else if (message.type === "room" && message.state.room === room && message.state.phase !== "finished") {
      const next = message.state;
      // A full room starts automatically when it returns to the lobby.
      if (
        playAgain.current &&
        next.phase === "lobby" &&
        next.host === self &&
        next.players.length >= MIN_PLAYERS &&
        next.players.length < next.settings.maxPlayers
      ) {
        api.send({ type: "start" });
      }
      playAgain.current = false;
    } else if (message.type === "error" && message.re === "lobby") playAgain.current = false;
  });

  // How long the lobby is still open, in seconds
  const startsIn = useCountdown(state?.startsIn ?? null, state);
  const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const host = state !== null && self !== null && state.host === self;
  const link = token && toUrl({ view: "join", token });
  const copy = () => {
    if (!link) return;
    void navigator.clipboard?.writeText(link).then(() => setCopied(true));
  };

  return (
    <div className={`play${state?.phase === "playing" ? " play--playing" : ""}`}>
      <div className="play__side">
        <Controller
          api={api}
          room={room}
          online
          localPlayerKey={localPlayerKey}
          onAim={setAim}
          onClear={clearTraces}
          reassign={reassign}
          fastForward={fastForward}
          seenUntil={() => explosionsUntil(action, field?.scale)}
          storm={field?.scenery?.sky === "storm"}
          endActions={
            host ? (
              <>
                <button
                  className="button button--primary"
                  disabled={!api.connected}
                  onClick={() => {
                    playAgain.current = api.send({ type: "lobby" });
                  }}
                >
                  Play again
                </button>
                {onSettings && (
                  <button className="button" onClick={onSettings}>
                    Change settings
                  </button>
                )}
              </>
            ) : undefined
          }
          closeUp={
            near && style.place !== "off" && state?.phase === "playing" && shown
              ? {
                  place: style.place,
                  view: ({ mark }) => (
                    <CloseUp
                      field={shown}
                      players={state.players}
                      action={action}
                      turn={state.turn?.player}
                      walls={state.walls}
                      teams={teamsInPlay(state.settings.teams, state.players) !== "none"}
                      mark={mark}
                      self={self}
                      finger={finger}
                      seen={seen}
                      style={style}
                    />
                  )
                }
              : undefined
          }
          field={({ mark, onPoint }) =>
            state?.phase === "playing" && shown ? (
              <div className="play__field">
                <Field
                  boxed
                  field={shown}
                  players={state.players}
                  bubbles={bubbles}
                  action={action}
                  sounds={effects}
                  pace={api.pace}
                  turn={state.turn?.player}
                  ready={state.volley?.ready}
                  wind={state.wind}
                  walls={state.walls}
                  teams={teamsInPlay(state.settings.teams, state.players) !== "none"}
                  mark={mark}
                  onPoint={onPoint}
                  {...(near
                    ? {
                        onLook: (point: FieldPoint | null) => (finger.current = point),
                        chooseOnLift: style.lift,
                        frame: () => (finger.current ? seen.current : null)
                      }
                    : {})}
                />
                {/* The canvas is a picture: this tells the same to those who cannot see it */}
                <p className="visually-hidden" role="status">
                  Projectiles in the air: {flying}
                </p>
              </div>
            ) : null
          }
        />
        {!localPlayerKey && state?.phase === "lobby" && (
          <section className="view play__lobby">
            {link && (
              <div className="play__link">
                <label htmlFor="link">{state.public ? "The link to this game" : "Invite players with this link"}</label>
                <div>
                  <input id="link" readOnly value={link} onFocus={(event) => event.target.select()} />
                  <button className="button button--small" onClick={copy}>
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
                {token && (
                  <p className="play__code">
                    The code of the game: <strong>{formatCode(token)}</strong>
                  </p>
                )}
                <p className="note">
                  {state.public
                    ? "This game is also listed under Online games."
                    : "This game is private: only those who have the link or the code can join."}
                </p>
              </div>
            )}
            <SettingsSummary settings={state.settings} />
            {startsIn !== null && (
              <p className="note" role="timer" aria-label="Time left in the lobby">
                {state.players.length >= MIN_PLAYERS
                  ? `The game starts by itself in ${clock(startsIn)}.`
                  : `If nobody else joins, this game is closed in ${clock(startsIn)}.`}
              </p>
            )}
            {host ? (
              <div className="screen__controls">
                <button
                  className="button button--primary"
                  onClick={() => api.send({ type: "start" })}
                  disabled={state.players.length < MIN_PLAYERS}
                >
                  Start the game
                </button>
                <p className="note">The game starts by itself when the room is full.</p>
              </div>
            ) : (
              <p className="note" role="status">
                {state.players.find((player) => player.id === state.host)?.name ?? "The host"} starts the game.
              </p>
            )}
            <AdBanner />
          </section>
        )}
      </div>
    </div>
  );
}
