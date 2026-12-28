import React, { useRef, useState } from "react";

import { FieldPoint, MIN_PLAYERS } from "../../shared/protocol";
import { hasCeiling } from "../../shared/sim/terrain";
import { teamsInPlay } from "../../shared/teams";
import Field, { explosionsUntil, FieldPart } from "../components/Field";
import CloseUp from "../components/CloseUp";
import { useMediaQuery } from "../hooks/useMediaQuery";
import SettingsSummary from "../components/SettingsSummary";
import { Api, useApiMessages } from "../hooks/useApiConnection";
import { useCountdown } from "../hooks/useCountdown";
import { useFieldView } from "../hooks/useFieldView";
import { useStayInGame } from "../hooks/useStayInGame";
import { useLocalMutes } from "../hooks/useLocalMutes";
import { useGameAnalytics } from "../hooks/useGameAnalytics";
import { formatCode } from "../code";
import { toUrl } from "../routes";
import { canShare, copyField, shareLink } from "../shareLink";
import { effects } from "../sound/sound";
import AdBanner from "../components/AdBanner";
import { Reassign } from "../components/SystemMenu";
import { Pause } from "../components/PauseButton";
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
  /** In single player: the pause of the game. */
  pause?: Pause;
  /** In single player with Fast Computers: the rest of a round goes faster once the tank of the player is destroyed. */
  fastForward?: boolean;
  /** Shown over the field during a round: the mission of the tutorial. */
  overlay?: React.ReactNode;
  /** A point of the field to mark, when the player has not chosen one: the spot a mission of the tutorial drives to. */
  marker?: FieldPoint | null;
  /** What the end of the game offers in place of Play again: the way on in the tutorial. */
  endActions?: React.ReactNode;
}

/**
 * A player of an online game: the playing field and the controls of the tank on the same page. The
 * controls and everything else a player has are those of a controller of a hotseat game; around
 * them are the field, the link to the game and its settings, which were chosen when the game was
 * created and cannot be changed, and for the host the button that starts the game.
 */
export default function Play({
  api,
  room,
  localPlayerKey,
  onSettings,
  reassign,
  pause,
  fastForward,
  overlay,
  marker,
  endActions
}: Props) {
  useStayInGame();
  // What this device has muted is taken out of what the server sends, for the field and the controls alike
  const { api: shownApi, mutes } = useLocalMutes(api, room);
  const { state, field, bubbles, action, flying, clearTraces } = useFieldView(shownApi, room);
  const [self, setSelf] = useState<number | null>(null);
  // The host counts the game for everyone in it
  useGameAnalytics(state, self !== null && state?.host === self);
  const [token, setToken] = useState<string | null>(null);
  // What became of the last press of Copy or Share, told under the link
  const [passed, setPassed] = useState<"copied" | "copy-failed" | "share-failed" | null>(null);
  const linkField = useRef<HTMLInputElement>(null);
  const playAgain = useRef(false);
  // The aim of this player as the controls have it: its own turret follows them at once, on anyone's turn.
  // The server does not send a player its own aim back.
  const [aim, setAim] = useState<{ angle: number; power: number } | null>(null);
  // A tall phone held upright, which has room for a close-up under the field (issue 379): the same as in index.css
  const near = useMediaQuery(TALL_UPRIGHT);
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
    if (!linkField.current) return;
    void copyField(linkField.current).then((result) => setPassed(result === "copied" ? "copied" : "copy-failed"));
  };
  const share = () => {
    if (!link) return;
    void shareLink({
      title: "SCORCH",
      text: token ? `Join my game of SCORCH. The code of the game: ${formatCode(token)}` : "Join my game of SCORCH",
      url: link
    }).then((result) => {
      // Closing the list without sharing is not an error
      if (result === "failed") setPassed("share-failed");
      else if (result === "shared") setPassed(null);
    });
  };

  return (
    <div className={`play${state?.phase === "playing" ? " play--playing" : ""}`}>
      <div className="play__side">
        <Controller
          api={shownApi}
          room={room}
          online
          mutes={localPlayerKey ? undefined : mutes}
          localPlayerKey={localPlayerKey}
          onAim={setAim}
          onClear={clearTraces}
          reassign={reassign}
          pause={pause}
          fastForward={fastForward}
          seenUntil={() => explosionsUntil(action, field?.scale)}
          storm={field?.scenery?.sky === "storm"}
          widescreenAvailable={!!field && !hasCeiling(field)}
          endActions={
            endActions ??
            (host ? (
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
            ) : undefined)
          }
          closeUp={
            near && state?.phase === "playing" && shown
              ? ({ mark }) => (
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
                  />
                )
              : undefined
          }
          field={({ mark, onPoint }) =>
            state?.phase === "playing" && shown ? (
              <div className="play__field">
                <Field
                  boxed
                  extendToWidescreen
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
                  backdrop
                  mark={mark ?? marker}
                  onPoint={onPoint}
                  {...(near
                    ? {
                        onLook: (point: FieldPoint | null) => (finger.current = point),
                        // The close-up shows where the finger is: lifted there, it chooses that point
                        chooseOnLift: true,
                        frame: () => (finger.current ? seen.current : null)
                      }
                    : {})}
                />
                {/* The canvas is a picture: this tells the same to those who cannot see it */}
                <p className="visually-hidden" role="status">
                  Projectiles in the air: {flying}
                </p>
                {overlay}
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
                  <input id="link" ref={linkField} readOnly value={link} onFocus={(event) => event.target.select()} />
                  <button className="button button--small" onClick={copy}>
                    {passed === "copied" ? "Copied" : "Copy"}
                  </button>
                  {canShare(link) && (
                    <button className="button button--small" onClick={share}>
                      Share
                    </button>
                  )}
                </div>
                <p className="note play__passed" role="status">
                  {passed === "copy-failed"
                    ? "The link could not be copied here. It is selected: copy it by hand."
                    : passed === "share-failed"
                      ? "The link could not be shared. Copy it instead."
                      : ""}
                </p>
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
                {/* A TV, a projector or another screen can show the game to those in the room without playing in it,
                    also after it has started (issue 419) */}
                {token && (
                  <p className="note play__watch">
                    Show the game on a big screen: open{" "}
                    <a href={toUrl({ view: "watch", token })} target="_blank" rel="noreferrer">
                      {toUrl({ view: "watch", token })}
                    </a>{" "}
                    there, or join with the code and choose Watch the game.
                    {state.spectators ? ` ${state.spectators} watching.` : ""}
                  </p>
                )}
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
