import React, { useEffect, useRef, useState } from "react";

import { ErrorCode, MIN_PLAYERS } from "../../shared/protocol";
import { hasCeiling } from "../../shared/sim/terrain";
import { teamsInPlay } from "../../shared/teams";
import Field, { explosionsUntil } from "../components/Field";
import FullScreenButton from "../components/FullScreenButton";
import WidescreenButton from "../components/WidescreenButton";
import AgainStatus from "../components/AgainStatus";
import PlayerList from "../components/PlayerList";
import QrCode from "../components/QrCode";
import SettingsSummary from "../components/SettingsSummary";
import SoundControls from "../components/SoundControls";
import Standings, { gameOutcome, resultPlayers } from "../components/Standings";
import { paceOf } from "../components/standingsMotion";
import SystemMenu from "../components/SystemMenu";
import { TeamName } from "../components/TeamMark";
import ThemeButton from "../components/ThemeButton";
import ViewTop from "../components/ViewTop";
import Wind from "../components/Wind";
import WinnerPortrait from "../components/WinnerPortrait";
import { Api, useApiMessages } from "../hooks/useApiConnection";
import { useCountdown } from "../hooks/useCountdown";
import { useFieldView } from "../hooks/useFieldView";
import { useResultPlate } from "../hooks/useResultPlate";
import { useRoundChange } from "../hooks/useRoundChange";
import { useWakeLock } from "../hooks/useWakeLock";
import { formatCode } from "../code";
import { RESTARTED } from "../notice";
import { siteHost, toUrl } from "../routes";
import { trackOf } from "../sound/music";
import { effects, useMusic } from "../sound/sound";

interface Props {
  api: Api;
  /** The code of the room, as for joining it. */
  token: string;
}

const PROBLEMS: Partial<Record<ErrorCode, string>> = {
  "bad-token": "There is no game with this code. Check the code, or ask for the link again.",
  "too-many-codes": "Too many codes that were not of a game. Try again in a few minutes.",
  "room-full": "As many are watching this game as can. Try again later."
};

const ENDED = "This game has ended.";

/**
 * Watching a game without playing in it (issue 419), e.g. on a TV that is joined to an online game its players
 * started on their phones, also in the middle of a round. The server sends it what the big screen of a hotseat
 * game gets, and nothing that only a player or the host has. The page has nothing to press in the game: only the
 * sound, the look, full screen and the way out, which are this device's own.
 *
 * There is no key to keep: after a reload or a lost connection the page watches again with the code.
 */
export default function Watch({ api, token }: Props) {
  const [room, setRoom] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // After a problem the page does not ask again, e.g. to not count more wrong codes
  const stopped = useRef(false);
  const watching = useRef(false);

  // Asks to watch whenever there is a connection: at first, and again after the connection was lost
  useEffect(() => {
    if (!api.connected || stopped.current) return;
    api.send({ type: "watch", token });
  }, [api, token]);

  // The connection is that of the whole app: going to another page stops watching, so that this device is not
  // sent the field of a game it no longer shows
  const send = useRef(api.send);
  send.current = api.send;
  useEffect(
    () => () => {
      if (watching.current) send.current({ type: "leave" });
    },
    []
  );

  useApiMessages(api, (message) => {
    if (message.type === "watching") {
      watching.current = true;
      setRoom(message.room);
    } else if (
      message.type === "error" &&
      (message.re === "watch" || (message.re === undefined && message.code === "no-room"))
    ) {
      stopped.current = true;
      watching.current = false;
      // A code that worked before is of a game that has ended since, e.g. while the connection was lost
      const gone = room !== null || message.code === "no-room";
      setProblem(gone ? (api.restarted ? RESTARTED : ENDED) : (PROBLEMS[message.code] ?? "Watching did not work."));
    }
  });

  if (problem) {
    return (
      <section className="view">
        <h2>{problem}</h2>
        <p>
          <a href="#/">Back to the main menu</a>
        </p>
      </section>
    );
  }
  if (!room) {
    return (
      <section className="view">
        <p className="note" role="status">
          Connecting to the server…
        </p>
      </section>
    );
  }
  return <Spectator key={room} api={api} room={room} token={token} />;
}

/** The big screen of a spectator, once it watches a room. */
function Spectator({ api, room, token }: { api: Api; room: string; token: string }) {
  const { state, field, bubbles, action, flying, result, clearTraces } = useFieldView(api, room);
  const change = useRoundChange(api, room);
  const plate = useResultPlate(result, () => explosionsUntil(action, field?.scale));
  const outcome = state ? gameOutcome(resultPlayers(state), state.settings) : null;
  const drawn = state?.phase === "finished" && !outcome?.winner && outcome?.team === null;
  // A big screen plays the music and the sounds of the game, as that of a hotseat game does: they are this device's
  // own, and can be turned down here when the phones of the players already play them
  useMusic(trackOf(state?.phase, drawn ? "draw" : "won", field?.scenery?.sky === "storm"));
  // A TV or a laptop left to show the game does not go dark in the middle of it
  useWakeLock(state !== null && state.phase !== "finished");
  const turnTime = useCountdown(
    state?.defense ? state.defense.time : state?.turn ? state.turn.time : state?.volley ? state.volley.time : null,
    state
  );
  const shopTime = useCountdown(state?.shop ? state.shop.time : null, state);
  const startsIn = useCountdown(state?.startsIn ?? null, state);
  // The state and the field come right after "watching", which may be before this view was there to hear them: now
  // that it hears, it asks again, and the server tells them again
  useEffect(() => {
    api.send({ type: "watch", token });
  }, []);

  if (!state) {
    return (
      <section className="view">
        <p className="note" role="status">
          Connecting to the server…
        </p>
      </section>
    );
  }

  const { players, settings, phase } = state;
  const teams = teamsInPlay(settings.teams, players);
  const lost = !api.connected && (
    <p className="game__notice" role="status">
      Connection lost. Reconnecting…
    </p>
  );
  // This screen is one of them
  const watchers = <p className="note">{state.spectators ?? 1} watching</p>;

  if (phase === "finished") {
    const winner =
      outcome && outcome.team !== null ? (
        <TeamName team={outcome.team} />
      ) : outcome?.winner ? (
        outcome.winner.name
      ) : null;
    return (
      <section className="view results big-screen watch">
        <h2>{winner ? <>{winner} wins the game</> : "It's a draw!"}</h2>
        <p className="note">
          {state.round} {state.round === 1 ? "round" : "rounds"} played
        </p>
        <WinnerPortrait outcome={outcome} />
        <Standings players={resultPlayers(state)} scoring={settings.scoring} teams={teams} />
        <AgainStatus state={state} />
        {state.mode === "online" && (
          <p className="note" role="status">
            {players.find((player) => player.id === state.host)?.name ?? "The host"} can start another game. This screen
            follows the room into it.
          </p>
        )}
        {lost}
      </section>
    );
  }

  if (phase === "shop" && state.shop) {
    return (
      <section className="view results big-screen watch">
        <h2>The shop is open</h2>
        <p className="note" role="status">
          Round {state.round + 1} of {settings.rounds} starts when everyone is ready
          {shopTime !== null && shopTime > 0 && `, or in ${shopTime} s`}. {state.shop.ready.length} of {players.length}{" "}
          ready.
        </p>
        <Standings players={players} scoring={settings.scoring} money teams={teams} />
        {lost}
      </section>
    );
  }

  if (phase === "playing") {
    return (
      <section className="game big-screen watch">
        {field ? (
          <Field
            boxed
            extendToWidescreen
            field={field}
            players={players}
            bubbles={bubbles}
            action={action}
            sounds={effects}
            turn={state.turn?.player}
            ready={state.volley?.ready}
            wind={state.wind}
            walls={state.walls}
            teams={teams !== "none"}
            backdrop
          />
        ) : (
          <p className="note">Getting the playing field…</p>
        )}
        {/* The canvas is a picture: this tells the same to those who cannot see it */}
        <p className="visually-hidden" role="status">
          Projectiles in the air: {flying}
        </p>
        <ul className="visually-hidden">
          {players.map((player) => {
            const tank = field?.tanks.find((candidate) => candidate.id === player.id);
            return (
              <li key={player.id}>
                {player.name}
                {!player.connected && " (disconnected)"}
                {tank && <span aria-label={`Energy of ${player.name}`}>{tank.energy}</span>}
              </li>
            );
          })}
        </ul>
        <Wind wind={state.wind} className="visually-hidden" />
        <div className="game__bar">
          <div className="game__tools">
            {/* Only what is this device's own: Clear Screen wipes the traces off this screen alone */}
            <SystemMenu className="button--small" onClear={clearTraces} />
            <SoundControls />
            <ThemeButton labelled />
            <FullScreenButton labelled />
            {field && !hasCeiling(field) && <WidescreenButton shortcut />}
            <a className="button button--small" href="#/">
              Stop watching
            </a>
          </div>
          {state.defense && !result && (
            <p className="game__turn" role="status" aria-label="Auto Defense">
              Auto Defense
              {turnTime !== null && turnTime > 0 && <span>{turnTime}</span>}
            </p>
          )}
          {state.turn && !result && (
            <p className="game__turn" role="status" aria-label="Turn">
              {players.find((player) => player.id === state.turn?.player)?.name}
              {turnTime !== null && turnTime > 0 && <span>{turnTime}</span>}
            </p>
          )}
          {state.volley && !result && (
            <p className="game__turn" role="status" aria-label="Ready">
              {state.volley.ready.length} of {state.alive.length} ready
              {turnTime !== null && turnTime > 0 && <span>{turnTime}</span>}
            </p>
          )}
        </div>
        {result && plate !== null && (
          <div className="game__result" role="alert">
            <span>
              Round {result.round} of {settings.rounds}
            </span>
            {result.team !== undefined ? (
              <span>
                <TeamName team={result.team} /> wins
              </span>
            ) : result.winner === null ? (
              "Nobody is left"
            ) : (
              `${players.find((player) => player.id === result.winner)?.name ?? "?"} wins`
            )}
            <Standings
              players={players}
              scoring={settings.scoring}
              teams={teams}
              before={change}
              pace={paceOf(plate)}
            />
          </div>
        )}
        {lost}
      </section>
    );
  }

  // The lobby: who has joined, and the QR code of joining, which this screen knows as it watches with the code
  const full = players.length >= settings.maxPlayers;
  const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <section className="view screen big-screen watch">
      <div className="screen__join">
        {full ? (
          <p className="screen__hint">The game is full.</p>
        ) : (
          <>
            <QrCode value={toUrl({ view: "join", token })} label="QR code for joining the game" />
            <p className="screen__hint">Scan with the camera of your phone to join</p>
            <p className="screen__code">
              or open {siteHost()} and join with the code <strong>{formatCode(token)}</strong>
            </p>
          </>
        )}
      </div>
      <div className="screen__room">
        <ViewTop title="Waiting for players" />
        {watchers}
        <p className="note">
          {players.length} of {settings.maxPlayers} players
        </p>
        <PlayerList players={players} teams={settings.teams !== "none"} />
        {state.mode === "online" && <SettingsSummary settings={settings} />}
        <p className="note" role="status">
          {state.mode === "online"
            ? startsIn !== null && players.length >= MIN_PLAYERS
              ? `The game starts by itself in ${clock(startsIn)}, or when ${players.find((player) => player.id === state.host)?.name ?? "the host"} starts it.`
              : `${players.find((player) => player.id === state.host)?.name ?? "The host"} starts the game.`
            : "The game starts from the big screen of the game, or by itself when the room is full."}
        </p>
        {lost}
      </div>
    </section>
  );
}
