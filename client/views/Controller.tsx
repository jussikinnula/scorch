import React, { useEffect, useRef, useState } from "react";

import {
  AIM_INTERVAL,
  canMove,
  FieldPoint,
  MAX_ANGLE,
  MAX_ENERGY,
  MIN_ANGLE,
  MIN_POWER,
  RoomState
} from "../../shared/protocol";
import { ACCESSORIES, findAccessory, GUIDANCE, isTargeted } from "../../shared/accessories";
import { mayChangeTeam, teamsInPlay } from "../../shared/teams";
import { WEAPONS } from "../../shared/weapons";
import { gameMode, trackShop } from "../analytics";
import { gameKey } from "../keys";
import { playerColor } from "../colors";
import AimBar from "../components/AimBar";
import AimControl from "../components/AimControl";
import ThumbStick from "../components/ThumbStick";
import { useStickOn } from "../thumbStick";
import FireControl from "../components/FireControl";
import GearControl from "../components/GearControl";
import ContactControl from "../components/ContactControl";
import GuidanceControl from "../components/GuidanceControl";
import FullScreenButton from "../components/FullScreenButton";
import WidescreenButton from "../components/WidescreenButton";
import LeaveButton from "../components/LeaveButton";
import PauseButton, { Pause, ResultPause } from "../components/PauseButton";
import MoveControl from "../components/MoveControl";
import PlayerList from "../components/PlayerList";
import SayControl, { SayButton } from "../components/SayControl";
import { Muting } from "../components/PlayerList";
import { LocalMutes } from "../hooks/useLocalMutes";
import Shop from "../components/Shop";
import DefenseNotice from "../components/DefenseNotice";
import Standings, { gameOutcome, rankOf, resultPlayers } from "../components/Standings";
import { paceOf, RESULT_APPEARS } from "../components/standingsMotion";
import { TeamName, TeamPicker } from "../components/TeamMark";
import { isHurried } from "../components/TurnClock";
import WeaponControl from "../components/WeaponControl";
import WinnerPortrait from "../components/WinnerPortrait";
import Wind from "../components/Wind";
import { Api, useApiMessages } from "../hooks/useApiConnection";
import { useBubbles } from "../hooks/useBubbles";
import { useCountdown } from "../hooks/useCountdown";
import { useResultPlate } from "../hooks/useResultPlate";
import { useBarWraps } from "../hooks/useBarWraps";
import { useRoundChange } from "../hooks/useRoundChange";
import { useThrottled } from "../hooks/useThrottled";
import { useForAWhile } from "../hooks/useForAWhile";
import { useWakeLock } from "../hooks/useWakeLock";
import { leaveNotice, RESTARTED } from "../notice";
import { navigate } from "../routes";
import { Ending, trackOf } from "../sound/music";
import { useMusic } from "../sound/sound";
import SoundControls from "../components/SoundControls";
import SystemMenu, { MenuStep, Reassign } from "../components/SystemMenu";
import { loadPlayerKey, loadShotChoices, savePlayerKey, saveShotChoices } from "../session";
import { adBreaks } from "../ads/ads";

/** For how long the note that the tank of the player was destroyed is over the field, in milliseconds. */
const DESTROYED_NOTE_TIME = 4000;
/**
 * For how long the fire button takes no press after it has been Done, in milliseconds: the second tap of a double tap
 * on Done would fire a shot that was not meant (issue 354). A value of our own, as the Auto Defense turn with a button
 * is: as long as the two clicks of a double click may be apart in Windows.
 */
const AFTER_DONE_TIME = 500;

/**
 * For how long the steps of the aim take no press after the panel has gone back to them by itself, in milliseconds: they
 * come to the place of the arrows of the fuel, and one who was driving when the turn ended would change the power of the
 * next shot unnoticed (issue 361). A value of our own: the time to see that the tank has stopped and that the panel is
 * another one. It is longer than AFTER_DONE_TIME, as it is not only for a tap that is already on its way.
 */
const AFTER_TURN_BACK_TIME = 1000;

interface Props {
  api: Api;
  room: string;
  localPlayerKey?: string;
  /** Whether this is the player of an online game, whose page also has the playing field (see Play). */
  online?: boolean;
  /**
   * In an online game: the playing field, which is shown under the bar of the controls during a round. It is given
   * what the field has to do with the target of a guidance system (Targeting).
   */
  field?: (targeting: Targeting) => React.ReactNode;
  /**
   * In an online game on a tall phone held upright: the close-up of the field (CloseUp), which has the room the
   * controls leave, between the field and them (index.css).
   */
  closeUp?: (targeting: Targeting) => React.ReactNode;
  /**
   * Told the aim of the tank whenever the player changes it, at once: the page of an online game
   * shows it on its own field without waiting for the server, on anyone's turn.
   */
  onAim?: (aim: { angle: number; power: number }) => void;
  /** In an online game: wipes the traces off the field of this page (Clear Screen of the original). */
  onClear?: () => void;
  /** In single player: Reassign Players of the System Menu, which turns a tank over to a computer or back. */
  reassign?: Reassign;
  /** In single player: the pause of the game. Without it there is no such button. */
  pause?: Pause;
  /** In single player with Fast Computers: the rest of a round goes faster once the tank of the player is destroyed. */
  fastForward?: boolean;
  /** In an online game: until when an explosion is seen on the field, which the result of a round waits for. */
  seenUntil?: () => number;
  /** Whether the round has a storm sky: it has music of its own. */
  storm?: boolean;
  /** Whether the round has a field that can extend to widescreen. */
  widescreenAvailable?: boolean;
  /** What can be done when the game is finished, e.g. play again: shown in a row with the button that leaves. */
  endActions?: React.ReactNode;
  /** In an online game: the players this device has muted (issue 417). Without it nobody can be muted. */
  mutes?: LocalMutes;
}

/**
 * What the field of an online game has to do with the target of a guidance system: the point that is chosen, which
 * it marks, and while the player can choose one, where to tell the point that was clicked or tapped.
 */
export interface Targeting {
  mark: FieldPoint | null;
  onPoint?: (point: FieldPoint) => void;
}

/** The shields, which S chooses from and E engages. */
const SHIELDS = ACCESSORIES.filter((accessory) => accessory.kind === "shield");

/** Why this device cannot be a controller of the room. */
type Problem = "not-player" | "no-room" | "restarted" | "replaced" | "left-out";

const PROBLEMS: Record<Problem, string> = {
  "not-player": "You are not in this game.",
  "no-room": "This game has ended.",
  restarted: RESTARTED,
  replaced: "You are playing in another tab or on another device.",
  "left-out": "The next game started without you."
};

/** What is in the place of the turn while there is no connection, as on the big screen. */
const CONNECTION_LOST = "Connection lost. Reconnecting…";

/** The heading of a game that is over, by how it went for the player. */
const ENDINGS: Record<Ending, string> = { won: "Victory!", lost: "Defeat", draw: "It's a draw!" };

/** A controller of a hotseat game: the lobby before the game, and the controls of the tank during it. */
export default function Controller({
  api,
  room,
  online = false,
  field,
  closeUp,
  onAim,
  onClear,
  reassign,
  pause,
  storm,
  widescreenAvailable = false,
  localPlayerKey,
  fastForward = false,
  seenUntil,
  endActions,
  mutes
}: Props) {
  const [state, setState] = useState<RoomState | null>(null);
  const [self, setSelf] = useState<number | null>(null);
  const selfNow = useRef<number | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  /** The energy of the tank of the player, as the server told it. A tank with none is destroyed. */
  const [energy, setEnergy] = useState(MAX_ENERGY);
  /** What is left of the shield of the tank, 0 when it has none. */
  const [shield, setShield] = useState(0);
  /** The result of the round that just ended, until the next round starts. */
  const [result, setResult] = useState<{
    round: number;
    winner: number | null;
    team?: number;
    barHeight?: number;
  } | null>(null);
  /** How the players were when that round began. */
  const change = useRoundChange(api, room);
  const plate = useResultPlate(result, seenUntil);
  const aimBar = useRef<HTMLDivElement>(null);
  useBarWraps(aimBar);
  // The turns of the classic mode: whose it is, and how long that player still has
  const turn = state?.turn ?? null;
  const myTurn = turn !== null && turn.player === self && turn.time > 0;
  // The synchronous mode: everyone sets a shot and gets ready with the fire button, and the shots go off together
  const volley = state?.volley ?? null;
  const synchronous = state?.settings.turns === "synchronous";
  const amReady = volley !== null && self !== null && volley.ready.includes(self);
  /** Whether the player sets a shot now: what the classic mode has on one's own turn is done then. */
  const setting = volley !== null && !amReady && energy > 0;
  const acting = myTurn || setting;
  // The Auto Defense turn at the start of a round: its owners put up their shields, all at once, before the first shot
  const defense = state?.defense ?? null;
  // Held sideways, and upright on a low phone, the panel of a round has two pages (#325, #345): the aim, the weapon and FIRE, or everything else. It turns
  // back by itself when the turn of the player is over, and with a new round. Not when the turn begins: a key would
  // come under the finger of a player who is choosing something on the other page
  const [more, setMore] = useState(false);
  // The moment after the panel has turned back by itself (AFTER_TURN_BACK_TIME). Set together with the page, so that the
  // steps of the aim are never drawn as ones that take a press before it
  const [turnedBack, setTurnedBack] = useState(false);
  useEffect(() => {
    if (acting) return;
    setMore(false);
    if (more) setTurnedBack(true);
  }, [acting, state?.round]);
  useEffect(() => {
    if (!turnedBack) return;
    const timer = window.setTimeout(() => setTurnedBack(false), AFTER_TURN_BACK_TIME);
    return () => window.clearTimeout(timer);
  }, [turnedBack]);
  const defending = defense !== null && self !== null && defense.owners.includes(self) && !defense.done.includes(self);
  // The moment after the fire button has been Done (AFTER_DONE_TIME). It is set while drawing and not in an effect, so
  // that the button is never drawn as one that fires before it
  const [wasDefending, setWasDefending] = useState(defending);
  const [justDone, setJustDone] = useState(false);
  if (wasDefending !== defending) {
    setWasDefending(defending);
    setJustDone(wasDefending);
  }
  useEffect(() => {
    if (!justDone) return;
    const timer = window.setTimeout(() => setJustDone(false), AFTER_DONE_TIME);
    return () => window.clearTimeout(timer);
  }, [justDone]);
  // Without a connection nothing can be sent: what would send something is out of use, and the player is told of it in
  // the place of the turn (issue 337). The guidance and the Contact Trigger are only chosen here, and go with the shot
  const offline = !api.connected;
  const turnTime = useCountdown(
    defense ? defense.time : turn ? turn.time : volley ? volley.time : null,
    state,
    pause?.paused
  );
  const shopTime = useCountdown(state?.shop ? state.shop.time : null, state, pause?.paused);
  // At the end of a hotseat game: the time to choose to play again, which the big screen counts down too
  const again = state?.phase === "finished" ? state.again : null;
  const againTime = useCountdown(again ? again.time : null, state);
  const chosen = again !== null && self !== null && again.chosen.includes(self);
  // One who joined from the QR on the results is waiting for the next game, and had no part in the last
  const newcomer = again !== null && self !== null && again.joined.includes(self);
  // Ready in the shop, once an ad that may come before it is over: told only if the shop is still open then
  const phase = useRef(state?.phase);
  phase.current = state?.phase;
  const readying = useRef(false);
  const sendReady = () => {
    readying.current = false;
    if (phase.current === "shop") api.send({ type: "ready" });
  };
  const ready = () => {
    if (readying.current) return;
    readying.current = true;
    adBreaks.afterShop(sendReady);
  };
  // The screen stays awake while the player waits for others, from the lobby to the end of the game (#421): on a hotseat
  // phone while its player watches the big screen, and on the page of an online game or single player while the shots
  // of the others fly. Not on the result of a game, which may be left on the table
  useWakeLock(state !== null && problem === null && state.phase !== "finished");
  useEffect(() => {
    // The phone tells that the turn has come, also to one who is looking at the big screen
    if (acting || defending) window.navigator.vibrate?.(200);
  }, [acting, defending]);
  // The shields of the Auto Defense turn may have been scrolled to: after it the phone of a hotseat game is back at its
  // top, where the turn and its clock are (#358)
  const page = useRef<HTMLElement>(null);
  useEffect(() => {
    const scroller = page.current?.closest("main");
    if (defending && scroller) return () => void (scroller.scrollTop = 0);
  }, [defending]);
  // The seconds left of the player's own turn, which the lists that cover the bar show too (issue 265)
  const myTime = acting ? turnTime : null;
  const hurried = isHurried(myTime);
  useEffect(() => {
    // And once more, twice, when its last seconds begin: the turn is not lost by surprise
    if (hurried) window.navigator.vibrate?.([120, 80, 120]);
  }, [hurried]);
  // The reload of the tank that is going on, as the server told it
  const [reload, setReload] = useState({ until: 0, time: 0 });
  /** The weapons of the player and the one the tank fires next, once the server has told them. */
  const [weapons, setWeapons] = useState<{
    selected: string;
    counts: Record<string, number>;
    parachutes: { deployed: boolean; threshold: number };
  } | null>(null);
  // What the player last said, as the server showed it, for as long as the bubble is on the screen
  const { bubbles, say: showBubble, clear: clearBubbles } = useBubbles();
  const said: string | undefined = self === null ? undefined : bubbles[self];
  /**
   * The guidance system the next shot is fired with, and what it steers to, the id of the player whose tank it is
   * or a point of the field: none after each shot, as in the original. A point can be chosen only where the field
   * is on the page, in an online game and in single player: on the phone of a hotseat game the target is a tank.
   */
  const [guidance, setGuidance] = useState<string | null>(null);
  const [target, setTarget] = useState<number | FieldPoint | null>(null);
  /** Whether a Contact Trigger is armed for the next shot: not after each shot, as with the guidance. */
  const [contact, setContact] = useState(false);
  /** The aim of the tank of the player, once the server has told it. */
  const [aim, setAim] = useState<{ angle: number; power: number } | null>(null);
  // The aim as it is now, also before the view is drawn again: the presses of a fast key repeat each move on from it
  const aimNow = useRef(aim);
  /**
   * Shows the aim here and on the page around the controller in the same update. Told to the page from an effect,
   * each press of a burst left an update of the page waiting behind it, and React took the waiting ones for a loop
   * of nested updates ("Maximum update depth exceeded").
   */
  const showAim = (next: { angle: number; power: number } | null) => {
    aimNow.current = next;
    setAim(next);
    if (next) onAim?.(next);
  };
  // What has changed in the aim since it was last sent: only the latest values are sent, not every step
  const unsent = useRef<{ angle?: number; power?: number }>({});
  const sendAim = useThrottled(() => {
    if (Object.keys(unsent.current).length > 0 && api.send({ type: "aim", ...unsent.current })) unsent.current = {};
  }, AIM_INTERVAL);

  /** The player turned the turret or set the power: it is shown at once and sent to the server. */
  const changeAim = (change: { angle?: number; power?: number }) => {
    // A shot that is set in the synchronous mode stays as it is
    if (amReady || offline) return;
    if (aimNow.current) showAim({ ...aimNow.current, ...change });
    unsent.current = { ...unsent.current, ...change };
    sendAim();
  };
  // After a problem the controller does not return to the room, e.g. to not fight another tab over the player
  const stopped = useRef(false);

  const stop = (reason: Problem, forget = true) => {
    stopped.current = true;
    if (forget && !localPlayerKey) savePlayerKey(room, null);
    // An online game that is gone leaves nothing to look at: back to where the games are chosen
    if (online && (reason === "no-room" || reason === "restarted")) {
      leaveNotice(reason === "restarted" ? RESTARTED : "That game has ended.");
      return navigate({ view: "online" }, true);
    }
    setProblem(reason);
  };

  // Returns to the player whenever there is a connection: at first, and again after the connection was lost
  useEffect(() => {
    if (!api.connected || stopped.current) return;

    const playerKey = localPlayerKey ?? loadPlayerKey(room);
    if (playerKey) api.send({ type: "resume", room, playerKey });
    else stop("not-player");
  }, [api, room, localPlayerKey]);

  useApiMessages(api, (message) => {
    if (message.type === "joined" && message.room === room) {
      // Also kept where the next message finds it: the messages can come faster than the view is redrawn
      selfNow.current = message.id;
      setSelf(message.id);
    } else if (message.type === "room" && message.state.room === room) {
      setState(message.state);
      if (message.state.round === 0) {
        setResult(null);
        clearBubbles();
        unsent.current = {};
      }
    }
    // The server tells the aim only when the controller cannot know it: at first and after returning
    else if (message.type === "aim" && message.id === selfNow.current) {
      unsent.current = {};
      showAim({ angle: message.angle, power: message.power });
    } else if (message.type === "energy") {
      setEnergy(message.energy);
      setShield(message.shield);
      // The power cannot be more than the energy allows
      const current = aimNow.current;
      if (current && current.power > message.energy * 10) showAim({ ...current, power: message.energy * 10 });
      // A whole tank after a round has ended is the start of the next round
      if (message.energy === MAX_ENERGY) setResult(null);
    } else if (message.type === "roundOver") {
      setResult({
        round: message.round,
        winner: message.winner,
        team: message.team,
        barHeight: aimBar.current?.getBoundingClientRect().height
      });
    } else if (message.type === "reload") {
      setReload({ until: performance.now() + message.time, time: message.time });
    } else if (message.type === "weapons") {
      setWeapons({
        selected: message.selected,
        counts: message.counts,
        parachutes: message.parachutes
      });
    } else if (message.type === "say" && message.id === selfNow.current) {
      showBubble(message.id, message.text);
    } else if (message.type === "error") {
      if (message.code === "replaced") stop("replaced", false);
      else if (message.code === "no-room") stop(api.restarted ? "restarted" : "no-room");
      else if (message.code === "no-session") stop("not-player");
      // The next game of a hotseat room started with those who chose to play again, and this player did not
      else if (message.code === "left-out") stop("left-out");
    }
  });

  // What was chosen for the next shot is kept for the round, and comes back when the page is loaded again in it (issue
  // 371): once, with the first state of the room. Outside a round there is nothing to keep
  const keptRound = state?.phase === "playing" ? state.round : 0;
  const restoring = useRef(true);
  useEffect(() => {
    const playerKey = localPlayerKey ?? loadPlayerKey(room);
    if (state === null || playerKey === null) return;
    if (restoring.current) {
      restoring.current = false;
      const kept = loadShotChoices(room, playerKey, keptRound);
      if (kept) {
        setGuidance(kept.guidance);
        setTarget(kept.target);
        setContact(kept.contact);
        return;
      }
    }
    saveShotChoices(room, playerKey, keptRound, { guidance, target, contact });
  }, [room, localPlayerKey, state === null, keptRound, guidance, target, contact]);

  // A player of an online game has the field on the same page: its view is another one
  const mode = state?.mode;
  useEffect(() => {
    if (mode === "online" && !online) navigate({ view: "play", room }, true);
    if (mode === "hotseat" && online) navigate({ view: "controller", room }, true);
  }, [mode, online, room]);

  // The tanks of the others that are still in the round can be targets. What was chosen and is gone, a guidance
  // system used up or a tank destroyed, is not chosen any more
  const targets = (state?.players ?? [])
    .filter((player) => player.id !== self && state?.alive.includes(player.id))
    .map((player) => ({ id: player.id, name: player.name, color: playerColor(player.id) }));
  const armed = guidance !== null && (weapons?.counts[guidance] ?? 0) > 0 ? guidance : null;
  const needsTarget = armed !== null && isTargeted(findAccessory(armed)!);
  // A Contact Trigger does something only where projectiles burrow
  const triggers = state?.settings.tunnelling ? (weapons?.counts["contact-trigger"] ?? 0) : 0;
  const triggered = contact && triggers > 0;
  // A point of the field stays where it is, whatever happens to the tanks
  const aimedAt =
    needsTarget && (typeof target === "object" || targets.some((tank) => tank.id === target)) ? target : null;
  const markedAt = typeof aimedAt === "object" ? aimedAt : null;
  /** Why the fire button cannot be pressed now, if it cannot. */
  const waiting = offline
    ? "Wait"
    : defense
      ? defending
        ? undefined
        : "Wait"
      : turn && !myTurn
        ? "Wait"
        : synchronous && !setting
          ? amReady
            ? "Ready"
            : "Wait"
          : needsTarget && aimedAt === null
            ? "Choose a target"
            : justDone
              ? "Fire"
              : undefined;
  // In the synchronous mode: how many of those who are left are not ready yet, and what the lamp of the turn tells
  const waitedFor = volley ? (state?.alive ?? []).filter((id) => !volley.ready.includes(id)).length : 0;
  const clock = turnTime ? ` · ${turnTime}` : "";
  /** What the lamp of the turn tells, with the time after it in a part of its own: in a narrow bar only the text is cut. */
  const withClock = (text: string) => (
    <>
      <span className="bar__turn-text">{text}</span>
      {clock && <span className="bar__turn-clock">{clock}</span>}
    </>
  );
  const volleyText = !volley ? (
    <span className="bar__turn-text">The shots are on their way</span>
  ) : (
    withClock(setting ? "Set your shot and fire" : `${amReady ? "Ready: waiting" : "Waiting"} for ${waitedFor}`)
  );
  // In the Auto Defense turn: those who are still putting up their defences
  const nameOf = (id: number) => state?.players.find((player) => player.id === id)?.name ?? "?";
  const defenders = defense
    ? defense.owners.filter((id) => !defense.done.includes(id) && state?.alive.includes(id))
    : [];
  // As short as the text of a turn: the bar of an online game has little room for it
  const defenseText = withClock(
    defending
      ? "Auto Defense"
      : defenders.length === 1
        ? `${nameOf(defenders[0])} defends`
        : `${defenders.length} players defend`
  );
  /**
   * The prompt of the Auto Defense turn, which is not to be missed: on the phone of a hotseat game, over the field of an
   * online game, and in the inventory that opens for an owner.
   */
  const defenseNotice = (place: "phone" | "field" | "inventory", children?: React.ReactNode) =>
    defense && (
      <DefenseNotice
        mine={defending}
        waiting={
          defenders.length === 1
            ? `${nameOf(defenders[0])} is raising shields.`
            : `${defenders.length} players are raising shields.`
        }
        time={turnTime}
        place={place}
      >
        {children}
      </DefenseNotice>
    );
  /** Ends the Auto Defense turn of the player: the fire button says Done in it. */
  const done = () => api.send({ type: "done" });

  /** Fires the tank. The aim that was just set goes before the shot, not after it. */
  const fire = () => {
    if (needsTarget && aimedAt === null) return;
    if (Object.keys(unsent.current).length > 0 && api.send({ type: "aim", ...unsent.current })) unsent.current = {};
    const sent = api.send({
      type: "fire",
      ...(armed ? { guidance: armed } : {}),
      ...(aimedAt !== null ? { target: aimedAt } : {}),
      ...(triggered ? { contact: true } : {})
    });
    // A shot that did not leave has used nothing: what was chosen for it stays
    if (!sent) return;
    setGuidance(null);
    setTarget(null);
    setContact(false);
  };

  /** Chooses the guidance system of the next shot; a new one needs its target chosen again. */
  const chooseGuidance = (id: string | null) => {
    setGuidance(id);
    setTarget(null);
  };

  /** Uses an accessory of the tank: a battery, or a shield to put up. */
  const useItem = (item: string) => api.send({ type: "use", item });
  const lowerShield = () => api.send({ type: "lower" });
  /** Sets the parachutes deployed or passive, or their safety threshold. The server answers with how they are set. */
  const setParachutes = (change: { deployed?: boolean; threshold?: number }) =>
    api.send({ type: "parachutes", ...change });
  // In the classic mode a shield or a battery is used only on the player's own turn, before the shot, as in the
  // original; and by the owners of Auto Defense in its turn at the start of a round, when nobody else acts
  const canUseNow =
    !offline && energy > 0 && result === null && (defense ? defending : state?.settings.turns === "live" || acting);

  /** Retreats from the round: in the classic mode on the player's own turn before the shot, as everything else. */
  const retreat = () => api.send({ type: "retreat" });
  const canRetreat = canUseNow && !defense && state?.phase === "playing";
  // The host of an online game, and the player of single player, can end the round with a Mass Kill
  const massKill =
    online && !offline && state?.host === self && state.phase === "playing" && result === null
      ? () => api.send({ type: "massKill" })
      : undefined;
  const openMenu = useRef<((step: MenuStep) => void) | null>(null);
  // What a key answered with, shown over the field for a moment
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (notice === null) return;
    const timer = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(timer);
  }, [notice]);
  // That the tank of the player was destroyed is told over the field for a few seconds, not for the rest of the round
  const destroyedNote = useForAWhile(energy <= 0 && result === null, DESTROYED_NOTE_TIME);
  // The shield that E engages, which S chooses from those the player has: the first of them until then
  const [shieldChoice, setShieldChoice] = useState<string | null>(null);

  /** Chooses the weapon the tank fires next. It is shown at once; the server answers with what the tank really has. */
  const chooseWeapon = (weapon: string) => {
    if (amReady || offline) return;
    setWeapons((current) => current && { ...current, selected: weapon });
    api.send({ type: "weapon", weapon });
  };

  /** Takes a step with the fuel of the tank. */
  const moveTank = (direction: -1 | 1) => api.send({ type: "move", direction });
  // The fuel of the tank, and whether it can be used now: not by a fixed emplacement, and in the
  // classic mode only on the player's own turn, before the shot
  const fuel = weapons?.counts.fuel ?? 0;
  const mobile = state?.players.some((player) => player.id === self && canMove(player.tank)) ?? false;
  const canMoveNow =
    !offline &&
    mobile &&
    fuel > 0 &&
    energy > 0 &&
    result === null &&
    !defense &&
    (state?.settings.turns === "live" || acting);

  // In an online game, and in single player, the keys work as in the original (client/keys.ts)
  const canAim = online && state?.phase === "playing" && aim !== null && energy > 0 && result === null;
  // While a guidance system that needs a target is chosen, a click or a tap on the field chooses that point
  const targeting: Targeting = { mark: markedAt, ...(canAim && needsTarget ? { onPoint: setTarget } : {}) };
  // The thumb stick of a phone held sideways (#378), while the player can aim and the aim is sent. While a point of the
  // field is chosen for a guidance system, it is out of the way of the taps
  const stickOn = useStickOn();
  const stickShown =
    stickOn &&
    canAim &&
    !needsTarget &&
    !defense &&
    !offline &&
    !amReady &&
    !turnedBack &&
    (turn ? myTurn : synchronous ? setting : true);
  const stickStep = (steps: { angle?: number; power?: number }) => {
    const aimed = aimNow.current;
    if (!aimed) return;
    changeAim({
      ...(steps.angle ? { angle: Math.min(MAX_ANGLE, Math.max(MIN_ANGLE, aimed.angle + steps.angle)) } : {}),
      ...(steps.power ? { power: Math.min(energy * 10, Math.max(MIN_POWER, aimed.power + steps.power)) } : {})
    });
  };
  // Whether the arrows move the tank instead of aiming: the Moving Control Panel of the original, opened with F
  const [moving, setMoving] = useState(false);
  const isMoving = moving && canMoveNow;
  useEffect(() => {
    if (!canMoveNow) setMoving(false);
  }, [canMoveNow]);
  const openInventory = useRef<(() => void) | null>(null);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const closeInventory = useRef<(() => void) | null>(null);
  // The inventory opens by itself when the Auto Defense turn of the player starts, so that it is plain that the shields
  // are put up now, and closes when the player is done or the turn is over. Once the shields are known: they may be
  // told after the state of the room.
  const autoOpened = useRef(false);
  const hasShields = SHIELDS.some((item) => (weapons?.counts[item.id] ?? 0) > 0);
  useEffect(() => {
    if (defending && hasShields && !autoOpened.current && openInventory.current) {
      autoOpened.current = true;
      openInventory.current();
    } else if (!defending && autoOpened.current) {
      autoOpened.current = false;
      closeInventory.current?.();
    }
    // The list is there once the aim is: the bar of an online game shows the controls with it
  }, [defending, hasShields, aim !== null]);
  useEffect(() => {
    // The open inventory covers the place where the lost connection is told
    if (offline) closeInventory.current?.();
  }, [offline]);
  const keys = useRef<(event: KeyboardEvent) => void>(() => {});
  keys.current = (event) => {
    // The System Menu opens also for a player whose tank is gone: the host may still want its Mass Kill
    if (event.key === "F1" && state?.phase === "playing") {
      event.preventDefault();
      return openMenu.current?.("menu");
    }
    const aimed = aimNow.current;
    if (!canAim || !aimed || event.ctrlKey || event.metaKey || event.altKey) return;
    // Not while something is being written, e.g. a speech bubble
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    // Enter on a button presses the button
    if (event.key === "Enter" && target?.tagName === "BUTTON") return;
    const action = gameKey(event, isMoving);
    if (!action) return;
    event.preventDefault();
    switch (action.do) {
      case "turn":
        return changeAim({ angle: Math.min(MAX_ANGLE, Math.max(MIN_ANGLE, aimed.angle + action.by)) });
      case "power":
        return changeAim({ power: Math.min(energy * 10, Math.max(MIN_POWER, aimed.power + action.by)) });
      case "fire":
        // As the fire button, but never Done
        if (!event.repeat && !defense && waiting === undefined && reload.until <= performance.now()) fire();
        return;
      case "weapon": {
        if (!weapons) return;
        const owned = WEAPONS.filter((weapon) => !Number.isFinite(weapon.bundle) || weapons.counts[weapon.id] > 0);
        const now = owned.findIndex((weapon) => weapon.id === weapons.selected);
        return chooseWeapon(owned[(now + owned.length + action.by) % owned.length].id);
      }
      case "move":
        if (canMoveNow) moveTank(action.direction);
        return;
      case "moving":
        return setMoving(action.on && canMoveNow);
      case "battery":
        if (canUseNow && (weapons?.counts.battery ?? 0) > 0 && energy < MAX_ENERGY) useItem("battery");
        return;
      case "guidance": {
        // G goes through those the player has, and back to none
        const owned = [null, ...GUIDANCE.filter((item) => (weapons?.counts[item.id] ?? 0) > 0).map((item) => item.id)];
        if (owned.length === 1) return;
        return chooseGuidance(owned[(owned.indexOf(armed) + 1) % owned.length]);
      }
      case "contact":
        if (triggers > 0) setContact(!triggered);
        return;
      case "parachutes":
        if (canUseNow && weapons && (weapons.counts.parachute ?? 0) > 0) {
          setParachutes({ deployed: !weapons.parachutes.deployed });
        }
        return;
      case "shield": {
        const owned = SHIELDS.filter((item) => (weapons?.counts[item.id] ?? 0) > 0);
        if (owned.length === 0) return setNotice("You have no shields.");
        const now = owned.find((item) => item.id === shieldChoice) ?? owned[0];
        if (action.engage) {
          if (canUseNow) useItem(now.id);
          return;
        }
        // S goes through the shields the player has, the first of them first
        const next = shieldChoice === null ? now : owned[(owned.indexOf(now) + 1) % owned.length];
        setShieldChoice(next.id);
        return setNotice(`${next.name} × ${weapons?.counts[next.id]}: E engages it`);
      }
      case "status":
        if (state) {
          setNotice(
            `Round ${state.round} of ${state.settings.rounds} · ${state.settings.rounds - state.round} left · Walls: ${state.walls}`
          );
        }
        return;
      case "kibitz":
        return setNotice("No kibitzing, please.");
      case "retreat":
        return openMenu.current?.("retreat");
      case "menu":
        return openMenu.current?.("menu");
      case "inventory":
        return openInventory.current?.();
    }
  };
  useEffect(() => {
    if (!online) return;
    const onKey = (event: KeyboardEvent) => keys.current(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [online]);
  // While the keys of a round are heard, a game controller presses them rather than going through the page
  // (client/padKeys.ts): its left stick moves the tank there, and the focus elsewhere
  const playing = online && state?.phase === "playing";
  useEffect(() => {
    if (!playing) return;
    document.documentElement.dataset.round = "";
    return () => {
      delete document.documentElement.dataset.round;
    };
  }, [playing]);

  const leave = () => {
    api.send({ type: "leave" });
    if (!localPlayerKey) savePlayerKey(room, null);
    navigate({ view: "home" });
  };

  const me = state?.players.find((player) => player.id === self);
  // A player the host has muted still plays, but cannot say anything (issue 417)
  const sayProps = {
    disabled: offline,
    muted: me?.muted === true,
    // The speech bubbles of a public online game go through the word filter (issue 492)
    filtered: state?.public === true,
    onSay: (text: string) => api.send({ type: "say", text })
  };
  // Muting another player (issue 417): the host of an online game mutes for everyone, the others on their own device
  const hosting = online && state !== null && me !== undefined && state.host === me.id;
  const muting: Muting | undefined =
    online && mutes && me
      ? {
          self: me.id,
          forEveryone: hosting,
          isMuted: (player) => (hosting ? player.muted === true : mutes.has(player.id)),
          onMute: (player) =>
            hosting ? api.send({ type: "mute", id: player.id, muted: player.muted !== true }) : mutes.toggle(player)
        }
      : undefined;
  const scoring = state?.settings.scoring ?? "standard";
  const outcome = state?.phase === "finished" ? gameOutcome(resultPlayers(state), state.settings) : null;
  const winner = outcome?.winner ?? null;
  // Whether the game is played in teams: not when everyone is in the same one
  const teams = state ? teamsInPlay(state.settings.teams, state.players) : "none";
  /** What tells who won the round that just ended. */
  const roundResult = (ended: { winner: number | null; team?: number }) =>
    ended.team !== undefined ? (
      ended.team === me?.team ? (
        `Your team won the round!`
      ) : (
        <>
          <TeamName team={ended.team} /> won the round.
        </>
      )
    ) : ended.winner === null ? (
      "Nobody is left."
    ) : ended.winner === me?.id ? (
      "You won the round!"
    ) : (
      `${state?.players.find((player) => player.id === ended.winner)?.name ?? "?"} won the round.`
    );
  // An online player hears the music of the game, and at its end that of how it went for this player: the
  // first of the ranking, alone or with others, has won. A phone of a hotseat game is silent.
  const best = Math.max(...(state?.players ?? []).map((player) => rankOf(player, scoring)));
  // How the game ended for this player: with no winner it is a draw for those who share the lead
  // A game of teams against each other is won by a team, with all of its players
  const mostWins = Math.max(...(state?.players ?? []).map((player) => player.wins));
  const ending: Ending = outcome?.byTeam
    ? outcome.team !== null
      ? outcome.team === me?.team
        ? "won"
        : "lost"
      : me?.wins === mostWins
        ? "draw"
        : "lost"
    : winner
      ? winner.id === me?.id
        ? "won"
        : "lost"
      : me && rankOf(me, scoring) === best
        ? "draw"
        : "lost";
  useMusic(online ? trackOf(state?.phase, ending, storm) : null);

  // The accessories on the phone of a hotseat game, which are buttons of their own and not behind an Inventory button
  const gear = weapons && (
    <GearControl
      counts={weapons.counts}
      energy={energy}
      shield={shield}
      onUse={useItem}
      onLower={lowerShield}
      parachutes={weapons.parachutes}
      onParachutes={setParachutes}
      disabled={!canUseNow}
    />
  );

  if (problem) {
    return (
      <section className="view">
        <h2>{PROBLEMS[problem]}</h2>
        {problem !== "replaced" && <p>To join a game, scan the QR code on its screen.</p>}
        {problem === "left-out" && (
          <p>
            <a href="#/">Back to the main menu</a>
          </p>
        )}
      </section>
    );
  }

  if (!state || !me) {
    return (
      <section className="view">
        <p className="note" role="status">
          {localPlayerKey ? "Starting the match…" : "Connecting to the server…"}
        </p>
      </section>
    );
  }

  if (online && state.phase === "playing") {
    // A round of an online game, as in the original: a narrow bar with what the player needs to aim
    // and fire, and the playing field under it with the rest of the window
    const name = (id: number) => state.players.find((player) => player.id === id)?.name ?? "?";
    // Whether the player has something for the page More of a low phone held upright (index.css): all that has a
    // control in a round, which is everything but Auto Defense. A shield that is up can be lowered
    const owns =
      shield > 0 ||
      triggers > 0 ||
      ACCESSORIES.some(
        ({ id, kind }) =>
          (weapons?.counts[id] ?? 0) > 0 && kind !== "auto" && kind !== "trigger" && (kind !== "fuel" || mobile)
      );
    return (
      <section
        className={`controller online${localPlayerKey ? " online--solo" : ""}${owns ? " online--owns" : ""}${closeUp ? " online--close-up" : ""}`}
      >
        <div
          ref={aimBar}
          className={`bar${more ? " bar--more" : ""}`}
          style={
            result?.barHeight ? ({ "--round-bar-height": `${result.barHeight}px` } as React.CSSProperties) : undefined
          }
        >
          {/* As in the status bar of the original: the name, and the most power it can fire with, which is ten
              times its energy. The original writes the name in the colour of the tank: here that colour is a square
              before it, as in the lists, since many of them cannot be read on the bar (#344). The wind is written on
              the field. */}
          <div className="bar__status">
            <h2 className="bar__name">
              <span className="players__color" style={{ background: playerColor(me.id) }} />
              {me.name}
            </h2>
            <p className="bar__max">
              Max: <span className="bar__digits bar__digits--4">{energy * 10}</span>
              <span className="visually-hidden" aria-label="Energy">
                {energy}
              </span>
            </p>
            <Wind wind={state.wind} className="visually-hidden" />
          </div>
          {aim && (
            <div className="bar__aim" inert={energy <= 0 || result !== null}>
              <AimBar
                angle={aim.angle}
                power={aim.power}
                maxPower={energy * 10}
                disabled={energy <= 0 || result !== null || amReady || offline || turnedBack}
                onChange={changeAim}
              />
              {weapons && (
                <WeaponControl
                  selected={weapons.selected}
                  counts={weapons.counts}
                  onSelect={chooseWeapon}
                  time={myTime}
                  disabled={offline}
                />
              )}
              {weapons && (
                <GuidanceControl
                  compact
                  pointing
                  counts={weapons.counts}
                  selected={armed}
                  target={aimedAt}
                  targets={targets}
                  onSelect={chooseGuidance}
                  onTarget={setTarget}
                />
              )}
              <ContactControl count={triggers} armed={triggered} onArm={setContact} />
              {/* Behind one button, as the inventory of the original: the bar stays a row */}
              {weapons && (
                <GearControl
                  compact
                  counts={weapons.counts}
                  energy={energy}
                  shield={shield}
                  onUse={useItem}
                  onLower={lowerShield}
                  parachutes={weapons.parachutes}
                  onParachutes={setParachutes}
                  disabled={!canUseNow}
                  opener={openInventory}
                  closer={closeInventory}
                  notice={defending ? defenseNotice("inventory") : undefined}
                  shieldsFirst={defending}
                  time={myTime}
                  contact={triggers > 0 && <ContactControl count={triggers} armed={triggered} onArm={setContact} />}
                  contactArmed={triggered}
                  onOpenChange={setInventoryOpen}
                />
              )}
              {mobile && fuel > 0 && (
                <MoveControl fuel={fuel} disabled={!canMoveNow} active={isMoving} onMove={moveTank} />
              )}
              <FireControl
                reloadedAt={reload.until}
                reloadTime={reload.time}
                waiting={waiting}
                {...(defending ? { label: "Done", onFire: done } : { onFire: fire })}
              />
            </div>
          )}
          {offline && (
            <p className="bar__turn bar__turn--lost" role="status">
              <span className="bar__turn-text">{CONNECTION_LOST}</span>
            </p>
          )}
          {!offline && state.settings.turns === "classic" && (
            <p
              className={`bar__turn${myTurn || defending ? " bar__turn--mine" : ""}${hurried ? " bar__turn--hurry" : ""}`}
              role="status"
              aria-label="Turn"
              hidden={(!turn && !defense) || result !== null}
            >
              {defense ? (
                defenseText
              ) : turn && myTurn ? (
                withClock("Your turn")
              ) : (
                <span className="bar__turn-text">
                  {turn
                    ? turn.player === me.id
                      ? "Your shot is on its way"
                      : `${name(turn.player)} is aiming`
                    : "\u00a0"}
                </span>
              )}
            </p>
          )}
          {!offline && synchronous && (
            <p
              className={`bar__turn${setting || defending ? " bar__turn--mine" : ""}${hurried ? " bar__turn--hurry" : ""}`}
              role="status"
              aria-label="Turn"
              hidden={state.phase !== "playing" || result !== null}
            >
              {defense ? defenseText : volleyText}
            </p>
          )}
          {/* The live mode has no turns: only the Auto Defense turn is told */}
          {!offline && state.settings.turns === "live" && defense && (
            <p
              className={`bar__turn${defending ? " bar__turn--mine" : ""}`}
              role="status"
              aria-label="Turn"
              hidden={result !== null}
            >
              {defenseText}
            </p>
          )}
          {/* Leaving, the whole screen and the sound: small pictures at the end of the bar, so that no
              bar under the field takes its room */}
          <div className="bar__tools">
            <SystemMenu
              compact
              onClear={onClear}
              onRetreat={retreat}
              canRetreat={canRetreat}
              onMassKill={massKill}
              reassign={reassign}
              players={muting && state ? { list: state.players, ...muting } : undefined}
              opener={openMenu}
            />
            {pause && <PauseButton {...pause} onResult={result !== null && plate !== null} />}
            <LeaveButton compact onLeave={leave} />
            <FullScreenButton />
            {widescreenAvailable && <WidescreenButton shortcut />}
            <SoundControls compact />
            {!localPlayerKey && <SayButton {...sayProps} />}
          </div>
        </div>
        {/* Only on a tall phone held upright, with room for it (index.css) */}
        {closeUp && <div className="online__close">{closeUp(targeting)}</div>}
        {/* Only on a phone held sideways, or a low one held upright (index.css) */}
        <div className="bar__pages" role="group" aria-label="Page of the controls">
          {[false, true].map((page) => (
            <button
              key={String(page)}
              type="button"
              className={`button button--small${more === page ? " button--chosen" : ""}`}
              aria-pressed={more === page}
              onClick={() => setMore(page)}
            >
              {page ? "More" : "Aim"}
              {/* What is armed for the next shot is on the other page */}
              {page && !more && (armed !== null || triggered) && (
                <span className="bar__armed" role="img" aria-label="Something is armed for the next shot" />
              )}
            </button>
          ))}
        </div>
        {/* The standings of a round that is over are laid over the field: nothing under it moves */}
        <div className="online__field">
          {field?.(targeting)}
          {stickShown && <ThumbStick onStep={stickStep} />}
          {/* The open inventory of an owner has the prompt of the Auto Defense turn itself */}
          {!result && energy > 0 && !(defending && inventoryOpen) && defenseNotice("field")}
          {notice !== null && (
            <p className="online__notice" role="status">
              {notice}
            </p>
          )}
          {destroyedNote && (
            <p className="online__eliminated" role="status">
              Your tank was destroyed.{fastForward && " Fast-forwarding the rest of the round."}
            </p>
          )}
          {result && plate !== null && (
            <div className="online__result" role="alert">
              <div className="online__told">
                <p>
                  {roundResult(result)}{" "}
                  {pause?.paused
                    ? "The game is paused."
                    : state.round < state.settings.rounds
                      ? "The next round starts in a moment."
                      : "That was the last round."}
                </p>
                {pause && <ResultPause {...pause} />}
              </div>
              <Standings
                players={state.players}
                scoring={scoring}
                self={me.id}
                teams={teams}
                before={change}
                pace={paceOf(plate)}
              />
            </div>
          )}
        </div>
        {/* What is said goes under the field in an online game; single player has no one to talk to */}
        {!localPlayerKey && (
          <div className="online__rest">
            {/* On the phone of a hotseat game only retreating: the field and the host are the big screen */}
            <SystemMenu onRetreat={retreat} canRetreat={canRetreat} />
            <SayControl {...sayProps} />
          </div>
        )}
      </section>
    );
  }

  return (
    <section
      ref={page}
      className={`view controller${state.phase === "playing" ? " controller--playing" : state.phase === "finished" ? " controller--finished" : ""}`}
    >
      <div className="controller__top">
        <h2 className="controller__name">
          <span className="players__color" style={{ background: playerColor(me.id) }} />
          {/* At the end of a game the heading tells how it went: not to one who joined after it, who has the name */}
          <span className="controller__name-text">
            {state.phase === "finished" && !newcomer ? ENDINGS[ending] : me.name}
          </span>
        </h2>
        {state.phase === "playing" && <Wind wind={state.wind} className="controller__wind" />}
      </div>
      {!online && !state.screen && (
        <p className="error" role="alert">
          The screen of the game is away.
        </p>
      )}
      {state.phase === "lobby" && (
        <p className="controller__status" role="status">
          Waiting for the game to start…
        </p>
      )}
      {state.phase === "playing" && offline && (
        <p className="controller__turn controller__turn--lost" role="status">
          {CONNECTION_LOST}
        </p>
      )}
      {state.phase === "playing" && result && (
        <p className="controller__result" role="alert">
          {roundResult(result)}{" "}
          {state.round < state.settings.rounds ? "The next round starts in a moment." : "That was the last round."}
        </p>
      )}
      {state.phase === "playing" && aim && energy <= 0 && (
        <>
          <p className="controller__status" role="status">
            Your tank was destroyed.
          </p>
          <SayControl {...sayProps} />
          {said !== undefined && <p className="note">You said: {said}</p>}
        </>
      )}
      {state.phase === "playing" && result && (
        <Standings
          players={state.players}
          scoring={scoring}
          self={me.id}
          teams={teams}
          before={change}
          delay={RESULT_APPEARS}
        />
      )}
      {/* When a round is over the tank has nothing to do: its controls come back with the next round */}
      {state.phase === "playing" && aim && energy > 0 && !result && (
        <>
          {/* In the Auto Defense turn the shields of an owner are in the prompt, first on the phone: they are what is done now */}
          {defenseNotice("phone", defending && gear)}
          {!offline && turn && (
            <p
              className={`controller__turn${myTurn ? " controller__turn--mine" : ""}${hurried ? " controller__turn--hurry" : ""}`}
              role="status"
              aria-label="Turn"
            >
              {myTurn
                ? `Your turn${turnTime ? ` · ${turnTime}` : ""}`
                : turn.player === me.id
                  ? "Your shot is on its way"
                  : `${state.players.find((player) => player.id === turn.player)?.name ?? "?"} is aiming`}
            </p>
          )}
          {!offline && synchronous && !defense && (
            <p
              className={`controller__turn${setting ? " controller__turn--mine" : ""}${hurried ? " controller__turn--hurry" : ""}`}
              role="status"
              aria-label="Turn"
            >
              {volleyText}
            </p>
          )}
          <p className="controller__energy" aria-label="Energy">
            <span
              style={{
                width: `${energy}%`,
                // Green, then yellow under a half and red under a quarter: as the bar of the tank on the big screen
                background: energy > 50 ? "#2f8f5b" : energy > 25 ? "#b8860b" : "#c0392b"
              }}
            />
            {energy}
          </p>
          <AimControl
            angle={aim.angle}
            power={aim.power}
            maxPower={energy * 10}
            color={playerColor(me.id)}
            disabled={offline}
            onChange={changeAim}
          />
          {weapons && (
            <WeaponControl
              selected={weapons.selected}
              counts={weapons.counts}
              onSelect={chooseWeapon}
              time={myTime}
              disabled={offline}
            />
          )}
          {weapons && (
            <GuidanceControl
              counts={weapons.counts}
              selected={armed}
              target={aimedAt}
              targets={targets}
              onSelect={chooseGuidance}
              onTarget={setTarget}
            />
          )}
          <ContactControl count={triggers} armed={triggered} onArm={setContact} />
          {mobile && fuel > 0 && <MoveControl fuel={fuel} disabled={!canMoveNow} onMove={moveTank} />}
          <FireControl
            reloadedAt={reload.until}
            reloadTime={reload.time}
            waiting={waiting}
            {...(defending ? { label: "Done", onFire: done } : { onFire: fire })}
          />
          {!defending && gear}
          <SayControl {...sayProps} />
          {said !== undefined && (
            <p className="note" role="status">
              You said: {said}
            </p>
          )}
        </>
      )}
      {state.phase === "shop" && state.shop && (
        <>
          <p className="controller__status" role="status">
            The shop is open before round {state.round + 1}.
          </p>
          <Shop
            money={me.money}
            counts={weapons?.counts ?? {}}
            ready={state.shop.ready.includes(me.id)}
            time={shopTime}
            armsLevel={state.settings.armsLevel}
            mobile={canMove(me.tank)}
            settings={state.settings}
            roundsLeft={state.settings.rounds - state.round}
            interest={state.settings.interest}
            earned={me.interest}
            prices={state.shop.prices}
            onBuy={(weapon) => {
              trackShop(room, state.round, gameMode(state.mode));
              api.send({ type: "buy", weapon });
            }}
            onSell={(weapon) => {
              trackShop(room, state.round, gameMode(state.mode));
              api.send({ type: "sell", weapon });
            }}
            // A player with a device of their own may see an ad when done in the shop; a hotseat phone never
            onReady={online ? ready : sendReady}
            pause={pause && <PauseButton {...pause} />}
          />
        </>
      )}
      {state.phase === "lobby" && state.settings.teams !== "none" && (
        <TeamPicker
          value={me.team}
          onChange={(team) => api.send({ type: "team", team })}
          allowed={(team) => mayChangeTeam(state.players, me.team, team)}
        />
      )}
      {state.phase === "lobby" && (
        <PlayerList
          players={state.players}
          self={me.id}
          teams={state.settings.teams !== "none"}
          // The host of an online game can remove the others
          onKick={online && state.host === me.id ? (player) => api.send({ type: "kick", id: player.id }) : undefined}
          muting={muting}
        />
      )}
      {state.phase === "finished" && newcomer && (
        <p className="controller__again" role="status" aria-label="Play again">
          You joined the next game. It starts {againTime ? `in ${againTime} s` : "now"}, or when everyone has chosen.
        </p>
      )}
      {state.phase === "finished" && !newcomer && (
        <>
          <p className="controller__status" role="status">
            {outcome?.byTeam ? (
              outcome.team === null ? (
                "No team won more rounds than the others."
              ) : outcome.team === me.team ? (
                "Your team won the game!"
              ) : (
                <>
                  <TeamName team={outcome.team} /> wins the game!
                </>
              )
            ) : winner ? (
              winner.id === me.id ? (
                "You won the game!"
              ) : (
                `${winner.name} wins the game!`
              )
            ) : (
              "Nobody won more rounds than the others."
            )}
          </p>
          <WinnerPortrait outcome={outcome} />
          <Standings players={resultPlayers(state)} scoring={scoring} self={me.id} teams={teams} />
          {again && (
            <p className="controller__again" role="status" aria-label="Play again">
              {chosen
                ? `You are in the next game. It starts ${againTime ? `in ${againTime} s` : "now"}, or when everyone has chosen.`
                : `The next game starts ${againTime ? `in ${againTime} s` : "now"} with those who choose to play again.`}
            </p>
          )}
        </>
      )}
      {state.phase === "finished" && (endActions || (again && !chosen)) ? (
        <div className="controller__end">
          {endActions ??
            (again && !chosen && (
              <button className="button button--primary" onClick={() => api.send({ type: "again" })}>
                Play again
              </button>
            ))}
          <LeaveButton onLeave={leave} />
        </div>
      ) : (
        <LeaveButton onLeave={leave} />
      )}
    </section>
  );
}
