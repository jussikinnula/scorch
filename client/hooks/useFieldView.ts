import { useEffect, useRef, useState } from "react";

import { DEFAULT_TANK, FieldState, RoomState, ShotState, TankType } from "../../shared/protocol";
import { EXPLOSION_GROWTH, explosionTime, isFunkyLast } from "../../shared/sim/shots";
import { TANK_HEIGHT } from "../../shared/sim/field";
import { hasCeiling } from "../../shared/sim/terrain";
import { findWeapon } from "../../shared/weapons";
import { Action, dropPartTraces, eraseTraces, extendPartTrace, noAction, Trace } from "../components/Field";
import { struckBy } from "../components/electric";
import { effects, soundSettings } from "../sound/sound";
import { meanPlace, placeOf } from "../sound/stereo";
import {
  absorbed,
  blastHits,
  chirp,
  deathShots,
  DIGGING,
  explosionSound,
  fallTime,
  flightPitch,
  landedShots,
  launchedShots,
  launchSound,
  leftFrom,
  ROLLING,
  settleDirt,
  speedPitch,
  tankSounds,
  thrown,
  working,
  workingShots
} from "../sound/events";
import { followThrown, newThrower, Thrower, throwerOf, throwerOfBlast, withoutEnded } from "./funkyBombs";
import { Api, useApiMessages } from "./useApiConnection";
import { useBubbles } from "./useBubbles";
import { raysFrom } from "../components/deathSparks";
import { wedgeFrom } from "../components/chargeJets";
import type { Landing } from "../components/fallDust";

/** How many columns of dirt that falls, or how large a ball of dirt in pixels, is heard as a lot of dirt. */
const DIRT_MOST = 150;

/**
 * What a view that shows the playing field of a room keeps of it, from what the server tells: the
 * field, what flies over it, the speech bubbles and the result of a round. It is the same for the
 * big screen of a hotseat game and for a player of an online game.
 */
export function useFieldView(api: Api, room: string) {
  const [state, setState] = useState<RoomState | null>(null);
  const [field, setField] = useState<FieldState | null>(null);
  const { bubbles, say, clear } = useBubbles();
  // The projectiles and the explosions move too fast to go through the state of the view
  const action = useRef(noAction());
  /** The explosions told since the last changes of the terrain: those of the sparks of a tank are read from them. */
  const sinceTerrain = useRef<Action["explosions"]>([]);
  const [flying, setFlying] = useState(0);
  /** The result of the round that just ended, while it is shown. */
  const [result, setResult] = useState<{ round: number; winner: number | null; team?: number } | null>(null);
  // Kept where the next message finds them, as the messages can come faster than the view is redrawn
  const tracesNow = useRef(false);
  const roundNow = useRef(0);
  // For the sounds: the field as it is now, and how many things have gone off since the projectiles were last told
  const fieldNow = useRef<FieldState | null>(null);
  fieldNow.current = field;
  const wentOff = useRef(0);
  // The explosions of destroyed tanks that were told as shots, by their ids: they are not heard as shots
  const deaths = useRef(new Set<number>());
  // Whether something exploded, burned or struck since the tanks were last told: what took of a shield, if so
  const blasted = useRef(false);
  // The height the shot in the air left from: the flight tone follows how high the shot is above it
  const leftAt = useRef<number | null>(null);
  // Which tank each player has: the engine is that of its type
  const tankOf = useRef(new Map<number, TankType>());
  // Where the last thing went off: the dirt that it left in the air lands there
  const lastBlast = useRef<number | undefined>(undefined);

  // Each effect is heard where it happens on the field (sound/stereo.ts): these tell where that is
  const width = () => fieldNow.current?.width ?? 0;
  const placeAt = (x: number) => (fieldNow.current ? placeOf(x, fieldNow.current.width) : undefined);
  const tankPlace = (id: number, tanks = fieldNow.current?.tanks ?? []) => {
    const tank = tanks.find((candidate) => candidate.id === id);
    return tank ? placeAt(tank.x) : undefined;
  };

  // The traces of the bombs that went off before they were told are kept under ids of their own, below zero
  const unseenId = useRef(0);

  // The Funky Bombs that are not over: where each went off is where the traces of its bombs start
  const throwers = useRef<Thrower[]>([]);

  /** The field, for a bomb of a Funky Bomb: its way is known from how such a bomb flies in it. */
  const funkyField = (weapon: string) =>
    findWeapon(weapon)?.kind === "funky" ? (fieldNow.current ?? undefined) : undefined;

  // What goes on falls silent when the view is left
  useEffect(() => () => effects.silence(), []);

  useApiMessages(api, (message) => {
    if (message.type === "room" && message.state.room === room) {
      setState(message.state);
      tankOf.current = new Map(message.state.players.map(({ id, tank }) => [id, tank]));
      tracesNow.current = message.state.settings.traces;
      if (message.state.round !== roundNow.current || (message.state.round === 0 && fieldNow.current)) {
        action.current = noAction();
        sinceTerrain.current = [];
        throwers.current = [];
        wentOff.current = 0;
        deaths.current.clear();
        blasted.current = false;
        leftAt.current = null;
        effects.silence();
        setFlying(0);
        setResult(null);
        clear();
        setField(null);
        fieldNow.current = null;
      }
      roundNow.current = message.state.round;
    } else if (message.type === "field") {
      fieldNow.current = message.field;
      setField(message.field);
      // A new field is a new round: the result of the old one has been seen
      setResult(null);
    } else if (message.type === "roundOver") {
      effects.silence();
      setResult({ round: message.round, winner: message.winner, team: message.team });
    } else if (message.type === "say") {
      say(message.id, message.text);
      // Heard where the field is shown: in a hotseat game from the big screen, and not from the phone of the one who said it
      effects.bubble(tankPlace(message.id));
    } else if (message.type === "shots") {
      followThrown(throwers.current, message.shots);
      // A Tracer and a Smoke Tracer leave a trace of its path, and with Trace Paths on everything does
      for (const shot of message.shots) {
        const weapon = findWeapon(shot.weapon);
        if (weapon?.kind !== "tracer" && shot.part === undefined && !tracesNow.current) continue;
        // The trace of a shot ends where it lands, as in the original: what digs or spills from there leaves none
        if (shot.landed) continue;
        let trace = action.current.traces.get(shot.id);
        if (!trace) {
          trace = { owner: shot.owner, part: shot.part, points: [] };
          // The trace of a bomb that a weapon threw starts from where the weapon went off
          const from = throwerOf(throwers.current, shot);
          if (from) {
            trace.points.push({ x: from.x, y: from.y });
            from.traces.add(shot.id);
          }
        }
        // A thrown bomb is in the air for a moment only: its trace is the arc through the few places it is told at
        if (shot.part !== undefined) extendPartTrace(trace, shot, funkyField(shot.weapon));
        else trace.points.push({ x: shot.x, y: shot.y });
        action.current.traces.set(shot.id, trace);
      }
      // A shot that appears at a tank was fired from it; one that is gone without going off landed quietly
      const all = fieldNow.current?.tanks ?? [];
      // The explosion of a destroyed tank is told as a shot for a moment too, which was not fired and does not land
      for (const id of deathShots(action.current.shots, message.shots, all)) deaths.current.add(id);
      const fired = (shots: ShotState[]) => shots.filter((shot) => !deaths.current.has(shot.id));
      const before = fired(action.current.shots);
      const now = fired(message.shots);
      const tanks = all.map((tank) => ({ x: tank.x, y: tank.y - TANK_HEIGHT }));
      // Each sort of weapon is fired with a sound of its own; several of one sort at once are heard as one, between them
      const launches = launchedShots(before, now, tanks);
      for (const sound of new Set(launches.map((shot) => launchSound(shot.weapon)))) {
        const these = launches.filter((shot) => launchSound(shot.weapon) === sound);
        effects.launch(
          sound,
          meanPlace(
            these.map((shot) => shot.x),
            width()
          )
        );
      }
      const ended = fieldNow.current ? landedShots(before, now, fieldNow.current) : [];
      if (fieldNow.current && ended.length > wentOff.current) {
        // What flew into a shield zapped on it; the rest only landed
        const stopped = absorbed(action.current.previous, before, now, fieldNow.current.tanks);
        const at = meanPlace(
          ended.map((shot) => shot.x),
          width()
        );
        if (stopped > 0) effects.shieldHit(at);
        else effects.click(at);
      }
      // The flight tone, when it is on: its pitch follows how high the highest of what flies is above where it left,
      // or how fast the fastest of them moves. Until the speed of a shot that was just fired is known, it is not heard
      leftAt.current = leftFrom(before, now, tanks) ?? leftAt.current;
      if (now.length === 0) leftAt.current = null;
      else leftAt.current ??= Math.max(...now.map((shot) => shot.y));
      // It is heard between all that flies, and moves with it
      const airborne = meanPlace(
        now.filter((shot) => !shot.landed && shot.part === undefined).map((shot) => shot.x),
        width()
      );
      if (soundSettings().flightSounds === "speed") {
        const pitch = speedPitch(before, now);
        if (pitch !== undefined) effects.flight(pitch, airborne);
      } else effects.flight(leftAt.current === null ? null : flightPitch(now, leftAt.current), airborne);
      // A roller rolls and the heads of a digger dig for as long as they are told on the ground, each heard once,
      // between all that rolls or digs
      const where = (kinds: typeof ROLLING) =>
        meanPlace(
          workingShots(message.shots, kinds).map((shot) => shot.x),
          width()
        );
      effects.rolling(working(message.shots, ROLLING), where(ROLLING));
      effects.digging(working(message.shots, DIGGING), where(DIGGING));
      // Each bomb that a Funky Bomb throws chirps as it flies, the longer the higher it is thrown: by how high the
      // Funky Bomb went off. It is a sound of the effects and not of the flight tone, as in the original
      for (const bomb of thrown(before, message.shots)) {
        if (!fieldNow.current) continue;
        const from = throwerOf(throwers.current, bomb);
        const { time, sweeps } = chirp(fieldNow.current, from?.y ?? bomb.y);
        effects.chirp(time, sweeps, placeAt(from?.x ?? bomb.x));
      }
      wentOff.current = 0;
      action.current.previous = action.current.shots;
      action.current.shots = message.shots;
      action.current.at = performance.now();
      setFlying(message.shots.length);
    } else if (message.type === "beam") {
      const { x1, y1, x2, y2, weapon } = message;
      action.current.beams.push({
        x1,
        y1,
        x2,
        y2,
        at: performance.now(),
        lightning: weapon === "lightning",
        death: weapon === "death-beam"
      });
      if (weapon !== "lightning") wentOff.current++;
      blasted.current = true;
      const along = placeAt((x1 + x2) / 2);
      if (weapon === "lightning") {
        effects.thunder(along);
        // A tank that it struck crackles after it
        if (struckBy(message, fieldNow.current?.tanks ?? [])) effects.struck(placeAt(x2));
      } else effects.zap(along);
    } else if (message.type === "burn") {
      // What still spreads is told again and again: the latest telling is all of it
      const { id, x, depths, weapon } = message;
      wentOff.current++;
      blasted.current = true;
      // The fire is heard once, when it starts: what is told after that is the same fire spreading
      if (!action.current.burns.some((burn) => burn.id === id)) effects.burn(weapon === "hot-napalm", placeAt(x));
      const burns = action.current.burns.filter((burn) => burn.id !== id);
      action.current.burns = [...burns, { id, x, depths, weapon, at: performance.now() }];
    } else if (message.type === "explode") {
      const { x, y, radius, weapon, part } = message;
      const explosion = { x, y, radius, weapon, part, at: performance.now() };
      action.current.explosions.push(explosion);
      // A tank may be going up in sparks: the rays of them come with the changes of the terrain right after this
      sinceTerrain.current.push(explosion);
      // The trace of a thrown bomb ends where the bomb went off: it was last told a moment before that
      if (part !== undefined) {
        // A bomb of a Funky Bomb: its arc is known from where it was thrown to here
        const funky = funkyField(weapon);
        const from = throwerOfBlast(
          throwers.current,
          { x, y, weapon, part },
          action.current.shots,
          action.current.traces,
          funky
        );
        const flown = action.current.shots.find(
          (shot) => shot.part === part && shot.weapon === weapon && (!from || shot.id - part === from.first)
        );
        const trace = flown && action.current.traces.get(flown.id);
        if (trace) extendPartTrace(trace, { x, y }, funky);
        else if (funky && !flown) {
          // One that went off before it was ever told, as one does that hits dirt over where it was thrown on its way
          // up: its trace is its arc from where it was thrown, all at once. Its id was never told, so it is kept
          // under one of its own. Who threw it is not told with an explosion, and such a trace has a colour of its own
          const owner = [...action.current.previous, ...action.current.shots].find((shot) => shot.weapon === weapon);
          if (from) {
            const unseen: Trace = { owner: owner?.owner ?? -1, part, points: [{ x: from.x, y: from.y }] };
            extendPartTrace(unseen, { x, y }, funky);
            action.current.traces.set(--unseenId.current, unseen);
            from.traces.add(unseenId.current);
          }
        }
      }
      const last = isFunkyLast({ weapon, radius, part }, fieldNow.current?.scale);
      // The traces of the bombs of a Funky Bomb go just before its last ball, as in the original: it would blow away
      // where they start. Those of another one that goes on stay
      if (last) {
        throwers.current = withoutEnded(throwers.current, weapon, { x, y });
        dropPartTraces(action.current.traces, new Set(throwers.current.flatMap((each) => [...each.traces])));
      } else if (part === undefined && findWeapon(weapon)?.kind === "funky") {
        throwers.current.push(newThrower(weapon, { x, y }));
      }
      // An explosion blows away the traces it covers
      eraseTraces(action.current.traces, x, y, radius, part !== undefined);
      wentOff.current++;
      blasted.current = true;
      // A rumble for what explodes, by its size; a thud for dirt; a click for what only digs or flashes
      const sound = explosionSound(weapon, radius, last);
      const at = placeAt(x);
      lastBlast.current = at;
      // The roar lasts as long as the explosion is shown: that of the last ball of a Funky Bomb too
      if (sound === "nuke") effects.nuke(radius, explosionTime(radius, weapon, last) / 1000, at);
      // A ball of a Funky Bomb is heard while it grows
      else if (sound === "funky") effects.funkyBall((explosionTime(radius, weapon) * EXPLOSION_GROWTH) / 1000, at);
      else if (sound === "plasma") effects.plasma(radius, at);
      else if (sound === "explosion") effects.explode(radius, at);
      else if (sound === "dirt") effects.dirt(radius / DIRT_MOST, at);
      else effects.click(at);
      // What it hits is heard with it. Who fired it is not told with an explosion, but with the shot a moment before
      const fired = [...action.current.previous, ...action.current.shots]
        .reverse()
        .find((shot) => shot.weapon === weapon);
      const hits = blastHits({ x, y, radius, weapon }, fieldNow.current?.tanks ?? [], fired?.owner, last);
      // Where the tank is that it hits
      const hit = hits.x === undefined ? at : placeAt(hits.x);
      // Only a tank that the projectile struck clangs, as loud as the energy it takes (issue 474)
      if (hits.direct) effects.tankHit(hits.direct.damage, placeAt(hits.direct.x));
      if (hits.shield) effects.shieldHit(hit);
    } else if (message.type === "terrain") {
      const { changes, tanks, parachutes = [] } = message;
      // A tank that goes up in sparks is drawn as its sparks along the rays of holes they burn (deathSparks.ts)
      for (const explosion of sinceTerrain.current) {
        const rays = raysFrom(explosion, changes);
        if (rays.length === 0) continue;
        explosion.sparks = true;
        action.current.sparks = [
          ...(action.current.sparks ?? []),
          { x: explosion.x, y: explosion.y, at: explosion.at, rays }
        ];
      }
      // A charge is drawn as the wedge it clears or throws, read from the same changes (chargeJets.ts)
      for (const explosion of sinceTerrain.current) {
        const wedge = wedgeFrom(explosion, changes);
        if (wedge) explosion.wedge = wedge;
      }
      sinceTerrain.current = [];
      // A tank whose parachute opened is drawn coming down under it, to where it now is
      for (const id of parachutes) {
        const tank = tanks.find((candidate) => candidate.id === id);
        if (tank) action.current.parachutes.set(id, tank.y);
      }
      const current = fieldNow.current;
      if (current) {
        // The same changes as on the server, to a copy: the old terrain is still being drawn
        const terrain = [...current.terrain];
        // The marks of the burnt dirt too, which come with the first Napalm that burns
        const scorched = changes.some((change) => change.op === "scorch");
        const burnt = current.burnt ? [...current.burnt] : scorched ? current.terrain.map(() => []) : undefined;
        const fallen: number[] = [];
        const landings: Landing[] = [];
        const fell = settleDirt(terrain, changes, current.height, burnt, hasCeiling(current), fallen, landings);
        // Where it fell and how much, for the dust of the diggers and the sandhogs, which comes when the dirt over
        // their tunnels falls, and for the little dust where any other lands (fallDust.ts)
        if (fallen.length > 0)
          action.current.falls = [
            ...(action.current.falls ?? []),
            { at: performance.now(), columns: fallen, terrain, landings }
          ];
        // The dirt that was left in the air lands
        if (fell > 0) effects.dirt(fell / DIRT_MOST, lastBlast.current);
        // What happened to the tanks is told only by how they are now, and is heard where the tank is now
        let fall = 0;
        let fallAt: number | undefined;
        for (const heard of tankSounds(current.tanks, tanks, blasted.current)) {
          const at = tankPlace(heard.id, tanks);
          if (heard.sound === "fall") {
            const time = fallTime(heard.drop, parachutes.includes(heard.id));
            if (time > fall) [fall, fallAt] = [time, at];
          } else if (heard.sound === "destroyed") effects.destroyed(api.pace?.(), at);
          else if (heard.sound === "shield-hit") effects.shieldHit(at);
          else if (heard.sound === "shield-down") effects.shieldDown(heard.strength, at);
          else if (heard.sound === "shield-up") effects.shieldUp(heard.strength, at);
          else if (heard.sound === "battery") effects.battery(at);
          else if (heard.sound === "drive") effects.driving(tankOf.current.get(heard.id) ?? DEFAULT_TANK, at);
          else if (heard.sound === "bounce") effects.bounce(at);
          else effects.push(at);
        }
        // Tanks that fall together are heard as the one that is the longest on its way down
        if (fall > 0) effects.fall(fall, fallAt);
        // Kept here too: the next message can come before the view is drawn again
        fieldNow.current = { ...current, terrain, burnt, tanks };
        setField((shown) => shown && { ...shown, terrain, burnt, tanks });
      }
      blasted.current = false;
    } else if (message.type === "aim") {
      const { id, angle, power } = message;
      setField(
        (current) =>
          current && {
            ...current,
            tanks: current.tanks.map((tank) => (tank.id === id ? { ...tank, angle, power } : tank))
          }
      );
    }
  });

  /** Wipes the traces off the field of this view, as Clear Screen of the original does. */
  const clearTraces = () => action.current.traces.clear();

  return { state, field, bubbles, action: action.current, flying, result, clearTraces };
}
