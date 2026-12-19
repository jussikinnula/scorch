import { ServerMessage, TankState } from "../../shared/protocol";
import { WEAPONS } from "../../shared/weapons";
import { Mission, PLAYER, spotOf, TARGET } from "./missions";

/** How a mission stands: being played, done, or failed. */
export type Outcome = "playing" | "won" | "failed";

export interface Standing {
  outcome: Outcome;
  /** How many shots the player has fired. */
  shots: number;
  /** What the player is told now: what the last miss tells to change, or why the mission failed. Null at first. */
  feedback: string | null;
  /** In a drive mission: the fuel the tank has left, once it is known. */
  fuel?: number;
  /** In a shield mission: when the round was first seen, from which the target counts to its shot (Date.now()). */
  startedAt?: number;
}

/** How far from the target, in pixels of the field, a shot that missed is close. */
export const CLOSE = 60;
/** How far above the target a shot that went off short of it is taken to have hit something in the way. */
const IN_THE_WAY = 40;
/** How long no shots are told before what a flight did is judged, in milliseconds: a few ticks of the rules. */
export const QUIET = 300;
/** How near the middle of the tank has to come to the spot of a drive mission, in pixels of the field. */
export const SPOT_REACH = 10;

const weaponNamed = (id: string | undefined) => WEAPONS.find((weapon) => weapon.id === id);

/**
 * What a miss tells the player: whether the shot was short or long, or hit what was in the way, and so what to
 * change. Never the aim itself.
 *
 * @param landing Where the shot went off, or undefined when it left the field without going off.
 * @param lastSeen Where across the field the shot was last seen in the air.
 */
export function missFeedback(
  shooter: Pick<TankState, "x" | "y">,
  target: Pick<TankState, "x" | "y">,
  landing: { x: number; y: number } | undefined,
  wind: number,
  lastSeen = landing?.x
): string {
  const way = Math.sign(target.x - shooter.x) || 1;
  // Behind the tank itself: the turret points away from the target
  if (lastSeen !== undefined && (lastSeen - shooter.x) * way < 0)
    return "The shot went the wrong way. Turn the turret towards the target.";
  if (!landing) return "The shot flew off the field. Use less power.";
  // How far past the target the shot went off, along the way it was fired: below 0 it fell short
  const past = (landing.x - target.x) * way;
  const against = wind * way < 0;
  if (past < 0 && landing.y < target.y - IN_THE_WAY && -past > CLOSE)
    return "The shot hit the hill. Aim higher, and give it more power to clear it.";
  if (Math.abs(past) <= CLOSE)
    return past < 0 ? "Close! Just a little more power." : "Close! Just a little less power.";
  if (past < 0)
    return against
      ? "Too short: the wind holds it back. Give it more power."
      : "Too short. Give it more power, or bring the angle nearer to 45°.";
  return wind !== 0 && !against ? "Too far: the wind carries it on. Use less power." : "Too far. Use less power.";
}

/**
 * Follows a mission from what the rules tell the page, as the page itself is told it: the shots are followed as they
 * fly, the target is hit when its energy goes down, a tank has driven where the rules say it now stands, and a round is
 * won when the rules say so. Only what happened on the field counts: pressing Fire does nothing for the mission until a
 * shot is in the air, and choosing Move until the tank has moved.
 *
 * A flight ends before its explosion has done its damage: the crater opens, and the tanks are hurt, a moment later. While
 * anything of a shot is still going on the rules tell the shots in the air at every tick, also when there are none, and
 * stop when all is over. So what ended is judged once the shots have been quiet for a while (QUIET). The standing is
 * told to onChange whenever it changes.
 */
export function createJudge(mission: Mission, onChange: (standing: Standing) => void = () => {}, now = Date.now) {
  let listener = onChange;
  const { goal } = mission;
  const standing: Standing = { outcome: "playing", shots: 0, feedback: null };
  let shooter: TankState | undefined;
  let target: TankState | undefined;
  /** The energy of the target and of the player that a loss is counted from. */
  let targetEnergy: number | undefined;
  let ownEnergy: number | undefined;
  let shielded = false;
  let wind = mission.scene?.wind ?? 0;
  let spot: number | undefined;
  let hadFuel = false;
  /** The shots in the air, by id, of the player and of the target, and what is known of the latest of the player. */
  const flying = new Set<number>();
  const incoming = new Set<number>();
  let landing: { x: number; y: number } | undefined;
  let lastSeen: number | undefined;
  let lastWeapon: string | undefined;
  /** Whether the latest shot hit the target with a weapon the mission does not want: that is what the player is told. */
  let wrongHit = false;
  /** What ended in the messages being taken in now, to be judged once they all are. */
  let ownEnded = false;
  let theirsEnded = false;
  let fuelOut = false;
  let told = "";

  const end = (outcome: Exclude<Outcome, "playing">, feedback: string | null) => {
    if (standing.outcome !== "playing") return;
    standing.outcome = outcome;
    standing.feedback = feedback;
  };

  const tanks = (list: readonly TankState[]) => {
    shooter = list.find((tank) => tank.id === PLAYER) ?? shooter;
    target = list.find((tank) => tank.id === TARGET) ?? target;
    if (shooter) {
      ownEnergy ??= shooter.energy;
      if (shooter.shield > 0) shielded = true;
      if (goal.kind === "drive" && spot !== undefined && Math.abs(shooter.x - spot) <= SPOT_REACH) end("won", null);
    }
    if (!target) return;
    targetEnergy ??= target.energy;
    if (target.energy >= targetEnergy) return;
    targetEnergy = target.energy;
    if (goal.kind !== "hit") return;
    const used = weaponNamed(lastWeapon);
    if (goal.weapon && used?.kind !== goal.weapon) {
      const wanted = weaponNamed(goal.weapon)?.name ?? goal.weapon;
      wrongHit = true;
      standing.feedback = `A hit, but with the ${used?.name ?? "wrong weapon"}. This mission wants a ${wanted}: choose it from the weapons.`;
    } else end("won", null);
  };

  /** Judges what ended, now that what came with it is known: the explosions of the flights, the last step of the fuel. */
  const settle = () => {
    if (fuelOut)
      end("failed", "The fuel ran out before the mark. Drive straight to it: every step costs fuel, uphill more.");
    if (ownEnded) {
      ownEnded = false;
      // A shot that came down without hurting the target is a miss
      const aiming = goal.kind === "hit" || goal.kind === "win";
      if (aiming && standing.outcome === "playing" && shooter && target) {
        if (!wrongHit) standing.feedback = missFeedback(shooter, target, landing, wind, landing?.x ?? lastSeen);
        if (mission.shots !== undefined && standing.shots >= mission.shots && flying.size === 0)
          end("failed", "Out of shots. Try again: the field is the same as before.");
      }
    }
    // The shot of the target in a shield mission: when it is over, the shield either took it or did not
    if (theirsEnded) {
      theirsEnded = false;
      if (goal.kind !== "shield") return;
      if (shooter && ownEnergy !== undefined && shooter.energy < ownEnergy)
        end("failed", "The shot hit your tank. Open the inventory and put up a Shield before the target fires.");
      else if (shielded) end("won", null);
      else end("failed", "The shot missed, but no shield was up. Put up a Shield before the target fires.");
    }
  };
  const tell = () => {
    const current = JSON.stringify(standing);
    if (current === told) return;
    told = current;
    listener({ ...standing });
  };
  let scheduled = false;
  /** Tells the standing once the messages of this moment are all in. */
  const later = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      tell();
    });
  };
  let quiet: ReturnType<typeof setTimeout> | undefined;
  /** Judges what ended once the shots have been quiet for a while. */
  const whenQuiet = () => {
    if (quiet) clearTimeout(quiet);
    quiet = setTimeout(() => {
      quiet = undefined;
      settle();
      tell();
    }, QUIET);
  };

  return {
    standing: (): Standing => ({ ...standing }),
    /** Takes in a message the page was told. */
    observe(message: ServerMessage) {
      if (message.type === "field") {
        wind = message.field.wind;
        spot = spotOf(mission, message.field)?.x;
        if (goal.kind === "shield") standing.startedAt ??= now();
        tanks(message.field.tanks);
      } else if (message.type === "terrain") tanks(message.tanks);
      else if (message.type === "explode" && message.part === undefined) landing = { x: message.x, y: message.y };
      else if (message.type === "weapons" && goal.kind === "drive") {
        const fuel = message.counts.fuel ?? 0;
        standing.fuel = fuel;
        if (fuel > 0) hadFuel = true;
        // The step that used the last of it may still reach the mark: that is known when the tank is told of
        else if (hadFuel) fuelOut = true;
      } else if (message.type === "roundOver" && goal.kind === "win") {
        if (message.winner === PLAYER) end("won", null);
        else end("failed", "Your tank was destroyed. Try again: the field is the same as before.");
      } else if (message.type === "shots") {
        const own = message.shots.filter((shot) => shot.owner === PLAYER);
        const ids = new Set(own.map((shot) => shot.id));
        if (own.length > 0) {
          lastSeen = own.at(-1)!.x;
          lastWeapon = own.at(-1)!.weapon;
        }
        for (const id of ids)
          if (!flying.has(id) && standing.outcome === "playing") {
            standing.shots += 1;
            landing = undefined;
            wrongHit = false;
          }
        const ended = [...flying].some((id) => !ids.has(id));
        flying.clear();
        ids.forEach((id) => flying.add(id));
        if (ended) ownEnded = true;

        const theirs = new Set(message.shots.filter((shot) => shot.owner === TARGET).map((shot) => shot.id));
        if ([...incoming].some((id) => !theirs.has(id)) && theirs.size === 0) theirsEnded = true;
        incoming.clear();
        theirs.forEach((id) => incoming.add(id));
        if (ownEnded || theirsEnded || fuelOut) whenQuiet();
      }
      if (message.type === "weapons" && fuelOut) whenQuiet();
      later();
    },
    /** Stops judging: nothing is told after this. */
    dispose() {
      if (quiet) clearTimeout(quiet);
      quiet = undefined;
      listener = () => {};
    }
  };
}
