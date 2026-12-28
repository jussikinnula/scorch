import React, { useEffect, useRef, useState } from "react";

import { MIN_PLAYERS } from "../../shared/protocol";
import { hasCeiling } from "../../shared/sim/terrain";
import { teamsInPlay } from "../../shared/teams";
import Field, { explosionsUntil } from "../components/Field";
import FullScreenButton from "../components/FullScreenButton";
import WidescreenButton from "../components/WidescreenButton";
import AgainJoin from "../components/AgainJoin";
import AgainStatus from "../components/AgainStatus";
import PlayerList from "../components/PlayerList";
import QrCode from "../components/QrCode";
import Wind from "../components/Wind";
import WinnerPortrait from "../components/WinnerPortrait";
import Standings, { gameOutcome, resultPlayers } from "../components/Standings";
import { paceOf } from "../components/standingsMotion";
import { TeamName } from "../components/TeamMark";
import TestPhoneButton from "../components/TestPhoneButton";
import { Api, useApiMessages } from "../hooks/useApiConnection";
import { useCountdown } from "../hooks/useCountdown";
import { useFieldView } from "../hooks/useFieldView";
import { useGameAnalytics } from "../hooks/useGameAnalytics";
import { useResultPlate } from "../hooks/useResultPlate";
import { useRoundChange } from "../hooks/useRoundChange";
import { trackOf } from "../sound/music";
import { effects, setSound, useMusic, useSound } from "../sound/sound";
import SoundControls from "../components/SoundControls";
import TornCorner from "../components/TornCorner";
import SystemMenu, { MenuStep } from "../components/SystemMenu";
import ThemeButton from "../components/ThemeButton";
import { formatCode } from "../code";
import { siteHost, toUrl } from "../routes";
import {
  canCast,
  CastCommand,
  CastState,
  castProblem,
  castScreen,
  findCast,
  hasCast,
  isCasting,
  isCastReceiver,
  listenToCaster,
  sendToCaster,
  sendToTv,
  stopCasting,
  useCastNote
} from "../cast";
import CastRemote from "../components/CastRemote";
import { CastIcon } from "../components/Icons";
import AdBanner from "../components/AdBanner";
import { RESTARTED } from "../notice";
import { setThemeChoice, useTheme } from "../theme";
import { loadHostKey, saveHostKey } from "../session";
import ViewTop from "../components/ViewTop";

interface Props {
  api: Api;
  room: string;
  /** Whether there is a button that opens test phones, for trying a game with many players in one browser. */
  playerTesting?: boolean;
}

/** Why this device cannot be the screen of the room. */
type Problem = "not-host" | "no-room" | "restarted" | "replaced";

const PROBLEMS: Record<Problem, string> = {
  "not-host": "This device is not the screen of this game.",
  "no-room": "This game has ended.",
  restarted: RESTARTED,
  replaced: "This game is now shown on another screen or in another tab."
};

/** The big screen of a hotseat game: the lobby with the QR code, and later the playing field. */
export default function Screen({ api, room, playerTesting = false }: Props) {
  const { state, field, bubbles, action, flying, result, clearTraces } = useFieldView(api, room);
  const change = useRoundChange(api, room);
  const plate = useResultPlate(result, () => explosionsUntil(action, field?.scale));
  // Whether a TV that this computer cast the screen to has taken the room over (issue 248): then the TV is the
  // screen, and this computer its remote control
  const [onTv, setOnTv] = useState(false);
  // The room as the TV shows it, while this computer casts
  const [remote, setRemote] = useState<CastState | null>(null);
  // A page cast to a TV has nothing to press: the computer that cast it has all of that
  const receiver = isCastReceiver();
  // The big screen counts the game for everyone in it
  useGameAnalytics(state, !onTv);
  // The big screen plays the music of the game for everyone in the room
  // At the end of a game the big screen celebrates the winner, or plays the music of a draw when there is none
  const outcome = state ? gameOutcome(resultPlayers(state), state.settings) : null;
  const drawn = state?.phase === "finished" && !outcome?.winner && outcome?.team === null;
  // While casting, the music is played on the TV
  useMusic(onTv ? null : trackOf(state?.phase, drawn ? "draw" : "won", field?.scenery?.sky === "storm"));
  const [token, setToken] = useState<string | null>(null);
  // A page shown on a TV gets its key from the device that started the cast (client/cast.ts)
  const [hostKey, setHostKey] = useState(() => loadHostKey(room));
  const { note: castNote, wait: castWaits, tell: castTells } = useCastNote();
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

  // On the TV: what the computer that cast this page asks for is done here, as the screen of the room
  const command = useRef<(command: CastCommand) => void>(() => {});
  command.current = (wanted) => {
    if (wanted.type === "clear") clearTraces();
    else if (wanted.type === "sound") setSound(wanted.settings);
    else if (wanted.type === "theme") setThemeChoice(wanted.theme);
    else if (wanted.type === "sync") tellCaster();
    else if (wanted.type === "kick") api.send({ type: "kick", id: wanted.id });
    else api.send({ type: wanted.type });
  };
  useEffect(() => {
    if (!receiver) return;
    return listenToCaster(room, {
      onKey: (key) => {
        saveHostKey(room, key);
        setHostKey(key);
      },
      onCommand: (wanted) => command.current(wanted)
    });
  }, [room, receiver]);
  // On the TV: the computer that cast this page is told how the room is, for its remote control. That includes a
  // lost connection and a game that has ended, e.g. when the server was restarted: the computer cannot see the TV
  const tellCaster = () =>
    sendToCaster({ state, token, connected: api.connected, problem: problem ? PROBLEMS[problem] : null });
  useEffect(() => {
    if (receiver) tellCaster();
  }, [receiver, state, token, api.connected, problem]);

  // While casting, the sound and the look of this computer are those of the TV: they are sent there when they change
  const sound = useSound();
  useEffect(() => {
    // The TV plays at the volume of casting, which this computer keeps apart from its own (issue 270)
    if (onTv) sendToTv({ type: "sound", settings: { ...sound, volume: sound.castVolume } });
  }, [onTv, sound]);
  const { theme } = useTheme();
  useEffect(() => {
    if (onTv) sendToTv({ type: "theme", theme });
  }, [onTv, theme]);

  // A computer that cast this room, and was reloaded or opened again, finds the cast first: asking for the room would
  // take it back from the TV
  const [castChecked, setCastChecked] = useState(() => receiver || !hasCast(room));
  useEffect(() => {
    if (castChecked) return;
    let cancelled = false;
    void findCast(toUrl({ view: "screen", room }), room, castHandlers).then((found) => {
      if (cancelled) return;
      if (found) {
        stopped.current = true;
        setOnTv(true);
      }
      setCastChecked(true);
    });
    return () => {
      cancelled = true;
    };
  }, [room]);

  // Asks for the room whenever there is a connection: at first, and again after the connection was lost
  useEffect(() => {
    if (!api.connected || stopped.current || !castChecked) return;

    if (hostKey) api.send({ type: "host", room, hostKey });
    else if (!receiver) stop("not-host");
  }, [api, room, hostKey, castChecked]);

  // Becomes the screen of the room again, when the cast ends here or on the TV
  const takeBack = useRef(() => {});
  takeBack.current = () => {
    setOnTv(false);
    setRemote(null);
    castTells(null);
    stopped.current = false;
    if (api.connected && hostKey) api.send({ type: "host", room, hostKey });
  };

  const castHandlers = { onEnd: () => takeBack.current(), onState: setRemote };
  const cast = () => {
    if (!hostKey) return;
    castWaits("Choose a Cast device…");
    castScreen(toUrl({ view: "screen", room }), room, hostKey, castHandlers).then(
      () => castWaits("Connecting to the TV…"),
      (error: unknown) => castTells(castProblem(error))
    );
  };

  useApiMessages(api, (message) => {
    if (message.type === "token") setToken(message.token);
    else if (message.type === "error") {
      // A TV that this computer cast the screen to took the room over. The computer that casts does not play: it is
      // the remote control of the TV until the cast ends
      if (message.code === "replaced" && isCasting()) {
        stopped.current = true;
        setOnTv(true);
      } else if (message.code === "replaced") stop("replaced");
      else if (message.re === "host" && message.code === "no-session") stop("not-host");
      else if (message.re === "host" && message.code === "no-room") {
        saveHostKey(room, null);
        stop(api.restarted ? "restarted" : "no-room");
      }
    }
  });

  // F1 opens the System Menu in a round, as on the page of a player: also the Menu button of a game controller (issue 428)
  const openMenu = useRef<((step: MenuStep) => void) | null>(null);
  useEffect(() => {
    if (receiver) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "F1" || !openMenu.current) return;
      event.preventDefault();
      openMenu.current("menu");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [receiver]);

  // The Cast button, by the guidelines of Google Cast: its icon, and the word Cast. It is in the lobby, in the shop and
  // on the bar of a round, so that a game can be cast at any time; a page cast to a TV has none
  const castButton = canCast() && !receiver && (
    <span className="cast">
      <button className="button button--small button--pictured" onClick={cast} aria-label="Cast to a TV">
        <CastIcon />
        Cast
      </button>
      {castNote && (
        <span className="note" role="status">
          {castNote}
        </span>
      )}
    </span>
  );

  if (onTv) {
    return (
      <CastRemote
        state={remote?.state ?? state}
        token={remote?.token ?? token}
        connected={remote?.connected ?? true}
        problem={remote?.problem ?? null}
        onCommand={sendToTv}
        onStop={() => {
          stopCasting(room);
          takeBack.current();
        }}
      />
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
  const teams = teamsInPlay(settings.teams, players);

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
        {/* At the right, where nothing is under the standings: New game is at the left (#348) */}
        <TornCorner />
        <h2>{winner ? <>{winner} wins the game</> : "It's a draw!"}</h2>
        <p className="note">
          {state.round} {state.round === 1 ? "round" : "rounds"} played
        </p>
        <WinnerPortrait outcome={outcome} />
        <Standings players={resultPlayers(state)} scoring={settings.scoring} teams={teams} />
        <AgainStatus state={state} />
        <AgainJoin state={state} token={token} />
        {/* New game takes everyone who is still in the room to the lobby at once, whether they chose or not */}
        {!receiver && (
          <button className="button button--primary" onClick={() => api.send({ type: "lobby" })}>
            New game
          </button>
        )}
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
        {castButton}
        {/* The shop is a pause on the big screen: the players buy on their phones, which never show ads */}
        <AdBanner />
      </section>
    );
  }

  if (phase === "playing") {
    return (
      <section className={`game big-screen${receiver ? " game--cast" : ""}`}>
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
            cast={receiver}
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
        {/* The bar of the round is a row of its own under the field, so that nothing on it covers the field: the
            page header is hidden in a round (index.css), and its switches are here once, with whose turn it is */}
        <div className="game__bar">
          {/* On a TV nothing can be pressed: the computer that cast it has these (CastRemote) */}
          {!receiver && (
            <div className="game__tools">
              {/* The host of a hotseat game is its screen: Clear Screen and Mass Kill are here */}
              <SystemMenu
                className="button--small"
                opener={openMenu}
                onClear={clearTraces}
                onMassKill={result ? undefined : () => api.send({ type: "massKill" })}
              />
              <SoundControls />
              <ThemeButton labelled />
              <FullScreenButton labelled />
              {field && !hasCeiling(field) && <WidescreenButton shortcut />}
              {castButton}
            </div>
          )}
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
                or open {siteHost()} and join with the code <strong>{formatCode(token)}</strong>
              </p>
            )}
            {playerTesting && !receiver && <TestPhoneButton joinUrl={joinUrl} />}
          </>
        ) : (
          <p className="screen__hint">{full ? "The game is full." : "Getting the QR code…"}</p>
        )}
      </div>

      <div className="screen__room">
        <ViewTop title="Waiting for players" back={!receiver} />
        <p className="note">
          {players.length} of {settings.maxPlayers} players
          {away > 0 && `, ${away} disconnected`}
        </p>
        <PlayerList
          players={players}
          teams={settings.teams !== "none"}
          onKick={receiver ? undefined : (player) => api.send({ type: "kick", id: player.id })}
        />

        {/* The settings were chosen before the game was opened to the players (HotseatSetup), and stay as they are */}
        <div className="screen__controls">
          {!receiver && (
            <button
              className="button button--primary"
              onClick={() => api.send({ type: "start" })}
              disabled={players.length < MIN_PLAYERS}
            >
              Start the game
            </button>
          )}
          <p className="note">The game starts by itself when the room is full.</p>
          {/* The Cast button, by the guidelines of Google Cast: its icon, and the word Cast */}
          {castButton}
        </div>
        <AdBanner />
      </div>
    </section>
  );
}
