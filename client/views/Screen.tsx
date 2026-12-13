import React, { useEffect, useRef, useState } from "react";

import { MIN_PLAYERS } from "../../shared/protocol";
import { teamsInPlay } from "../../shared/teams";
import Field from "../components/Field";
import PlayerList from "../components/PlayerList";
import QrCode from "../components/QrCode";
import Wind from "../components/Wind";
import Standings, { gameOutcome } from "../components/Standings";
import { TeamName } from "../components/TeamMark";
import TestPhoneButton from "../components/TestPhoneButton";
import { Api, useApiMessages } from "../hooks/useApiConnection";
import { useCountdown } from "../hooks/useCountdown";
import { useFieldView } from "../hooks/useFieldView";
import { useGameAnalytics } from "../hooks/useGameAnalytics";
import { trackOf } from "../sound/music";
import { useMusic } from "../sound/sound";
import SoundControls from "../components/SoundControls";
import TornCorner from "../components/TornCorner";
import SystemMenu from "../components/SystemMenu";
import { formatCode } from "../code";
import { toUrl } from "../routes";
import { canCast, castProblem, castScreen, isCasting, isCastReceiver, receiveHostKey, stopCasting } from "../cast";
import AdBanner from "../components/AdBanner";
import { loadHostKey, saveHostKey } from "../session";
import ViewTop from "../components/ViewTop";

interface Props {
  api: Api;
  room: string;
  /** Whether there is a button that opens test phones, for trying a game with many players in one browser. */
  playerTesting?: boolean;
}

/** Why this device cannot be the screen of the room. */
type Problem = "not-host" | "no-room" | "replaced";

const PROBLEMS: Record<Problem, string> = {
  "not-host": "This device is not the screen of this game.",
  "no-room": "This game has ended.",
  replaced: "This game is now shown on another screen or in another tab."
};

/** The big screen of a hotseat game: the lobby with the QR code, and later the playing field. */
export default function Screen({ api, room, playerTesting = false }: Props) {
  const { state, field, bubbles, action, flying, result, clearTraces } = useFieldView(api, room);
  // The big screen counts the game for everyone in it
  useGameAnalytics(state, true);
  // The big screen plays the music of the game for everyone in the room
  // At the end of a game the big screen celebrates the winner, or plays the music of a draw when there is none
  const outcome = state ? gameOutcome(state.players, state.settings) : null;
  const drawn = state?.phase === "finished" && !outcome?.winner && outcome?.team === null;
  useMusic(trackOf(state?.phase, drawn ? "draw" : "won", field?.scenery?.sky === "storm"));
  const [token, setToken] = useState<string | null>(null);
  // Whether a TV that this device cast the screen to has taken the room over (issue 248)
  const [onTv, setOnTv] = useState(false);
  // A page shown on a TV gets its key from the device that started the cast (client/cast.ts)
  const [hostKey, setHostKey] = useState(() => loadHostKey(room));
  const [castNote, setCastNote] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  // After a problem the screen does not ask for the room again, e.g. to not fight another tab over it
  const stopped = useRef(false);

  // The clock of a turn of the classic mode, of the time to get ready in the synchronous mode, or of the Auto Defense turn
  const turnTime = useCountdown(
    state?.defense ? state.defense.time : state?.turn ? state.turn.time : state?.volley ? state.volley.time : null,
    state
  );
  const shopTime = useCountdown(state?.shop ? state.shop.time : null, state);

  const stop = (reason: Problem) => {
    stopped.current = true;
    setProblem(reason);
  };

  useEffect(() => {
    if (hostKey || !isCastReceiver()) return;
    let cancelled = false;
    void receiveHostKey(room).then((key) => {
      if (cancelled) return;
      saveHostKey(room, key);
      setHostKey(key);
    });
    return () => {
      cancelled = true;
    };
  }, [room, hostKey]);

  // Asks for the room whenever there is a connection: at first, and again after the connection was lost
  useEffect(() => {
    if (!api.connected || stopped.current) return;

    if (hostKey) api.send({ type: "host", room, hostKey });
    else if (!isCastReceiver()) stop("not-host");
  }, [api, room, hostKey]);

  // Becomes the screen of the room again, when the cast ends here or on the TV
  const takeBack = useRef(() => {});
  takeBack.current = () => {
    setOnTv(false);
    setCastNote(null);
    stopped.current = false;
    if (api.connected && hostKey) api.send({ type: "host", room, hostKey });
  };

  const cast = () => {
    if (!hostKey) return;
    setCastNote("Choose the TV…");
    castScreen(toUrl({ view: "screen", room }), room, hostKey, () => takeBack.current()).then(
      () => setCastNote("Opening the game on the TV…"),
      (error: unknown) => setCastNote(castProblem(error))
    );
  };

  useApiMessages(api, (message) => {
    if (message.type === "token") setToken(message.token);
    else if (message.type === "error") {
      // A TV that this device cast the screen to took the room over. The computer that casts does not play: it
      // shows how to join, and waits until the cast ends
      if (message.code === "replaced" && isCasting()) {
        stopped.current = true;
        setOnTv(true);
      } else if (message.code === "replaced") stop("replaced");
      else if (message.re === "host" && message.code === "no-session") stop("not-host");
      else if (message.re === "host" && message.code === "no-room") {
        saveHostKey(room, null);
        stop("no-room");
      }
    }
  });

  if (onTv) {
    const joinUrl = token && toUrl({ view: "join", token });
    return (
      <section className="view screen big-screen">
        <div className="screen__join">
          {joinUrl && (
            <>
              <QrCode value={joinUrl} label="QR code for joining the game" />
              <p className="screen__code">
                Join at {new URL(document.baseURI).host} with the code <strong>{formatCode(token)}</strong>
              </p>
            </>
          )}
        </div>
        <div className="screen__room">
          <ViewTop title="Shown on the TV" />
          <p className="note" role="status">
            The game is on the TV now. The players join with their phones, by the QR code on the TV or here.
          </p>
          <div className="screen__controls">
            <button
              className="button"
              onClick={() => {
                stopCasting();
                takeBack.current();
              }}
            >
              Stop showing on the TV
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (problem) {
    return (
      <section className="view">
        <h2>{PROBLEMS[problem]}</h2>
        <p>
          <a href="#/">Start a new game</a>
        </p>
      </section>
    );
  }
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
  const joinUrl = token && toUrl({ view: "join", token });
  const full = players.length >= settings.maxPlayers;
  const away = players.filter((player) => !player.connected).length;
  // Whether the game is played in teams: not when everyone is in the same one
  const teams = teamsInPlay(settings.teams, players) !== "none";

  if (phase === "finished") {
    // A game of teams against each other is won by a team, which is told with its emblem
    const winner =
      outcome && outcome.team !== null ? (
        <TeamName team={outcome.team} />
      ) : outcome?.winner ? (
        outcome.winner.name
      ) : null;
    return (
      <section className="view results big-screen">
        <TornCorner corner="bottom-left" />
        <h2>{winner ? <>{winner} wins the game</> : "It's a draw!"}</h2>
        <p className="note">
          {state.round} {state.round === 1 ? "round" : "rounds"} played
        </p>
        <Standings players={players} scoring={settings.scoring} teams={teams} />
        <button className="button button--primary" onClick={() => api.send({ type: "lobby" })}>
          New game
        </button>
      </section>
    );
  }

  if (phase === "shop" && state.shop) {
    const ready = new Set(state.shop.ready);
    return (
      <section className="view results big-screen">
        <h2>The shop is open</h2>
        <p className="note" role="status">
          Round {state.round + 1} of {settings.rounds} starts when everyone is ready
          {shopTime !== null && shopTime > 0 && `, or in ${shopTime} s`}. {ready.size} of {players.length} ready.
        </p>
        <Standings players={players} scoring={settings.scoring} money teams={teams} />
        {/* The shop is a pause on the big screen: the players buy on their phones, which never show ads */}
        <AdBanner />
      </section>
    );
  }

  if (phase === "playing") {
    return (
      <section className="game big-screen">
        {field ? (
          <Field
            field={field}
            players={players}
            bubbles={bubbles}
            action={action}
            turn={state.turn?.player}
            ready={state.volley?.ready}
            wind={state.wind}
            walls={state.walls}
            teams={teams}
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
                {state.volley?.ready.includes(player.id) && " (ready)"}
                {tank && <span aria-label={`Energy of ${player.name}`}>{tank.energy}</span>}
                {bubbles[player.id] !== undefined && (
                  <span aria-label={`Speech bubble of ${player.name}`}>{bubbles[player.id]}</span>
                )}
                {tank && (
                  <span aria-label={`Aim of ${player.name}`}>
                    {tank.angle <= 90 ? tank.angle : 180 - tank.angle}°
                    {tank.angle === 90 ? "" : tank.angle < 90 ? " →" : " ←"} · {tank.power}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {/* The wind is written in the corner of the field, as in the original */}
        <Wind wind={state.wind} className="visually-hidden" />
        <div className="game__sound">
          {/* The host of a hotseat game is its screen: Clear Screen and Mass Kill are here */}
          <SystemMenu onClear={clearTraces} onMassKill={result ? undefined : () => api.send({ type: "massKill" })} />
          <SoundControls />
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
        {result && (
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
            <Standings players={players} scoring={settings.scoring} teams={teams} />
          </div>
        )}
        {!api.connected && (
          <p className="game__notice" role="status">
            Connection lost. Reconnecting…
          </p>
        )}
      </section>
    );
  }

  return (
    <section className="view screen big-screen">
      <div className="screen__join">
        {joinUrl && !full ? (
          <>
            <QrCode value={joinUrl} label="QR code for joining the game" />
            <p className="screen__hint">Scan with the camera of your phone to join</p>
            {token && (
              <p className="screen__code">
                or open {new URL(document.baseURI).host} and join with the code <strong>{formatCode(token)}</strong>
              </p>
            )}
            {playerTesting && <TestPhoneButton joinUrl={joinUrl} />}
          </>
        ) : (
          <p className="screen__hint">{full ? "The game is full." : "Getting the QR code…"}</p>
        )}
      </div>

      <div className="screen__room">
        <ViewTop title="Waiting for players" />
        <p className="note">
          {players.length} of {settings.maxPlayers} players
          {away > 0 && `, ${away} disconnected`}
        </p>
        <PlayerList
          players={players}
          teams={settings.teams !== "none"}
          onKick={(player) => api.send({ type: "kick", id: player.id })}
        />

        {/* The settings were chosen before the game was opened to the players (HotseatSetup), and stay as they are */}
        <div className="screen__controls">
          <button
            className="button button--primary"
            onClick={() => api.send({ type: "start" })}
            disabled={players.length < MIN_PLAYERS}
          >
            Start the game
          </button>
          <p className="note">The game starts by itself when the room is full.</p>
          {canCast() && !isCastReceiver() && (
            <>
              <button className="button button--small" onClick={cast}>
                Show on a TV
              </button>
              {castNote && (
                <p className="note" role="status">
                  {castNote}
                </p>
              )}
            </>
          )}
        </div>
        <AdBanner />
      </div>
    </section>
  );
}
