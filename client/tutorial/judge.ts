import { ServerMessage, TankState } from "../../shared/protocol";
import { Mission, PLAYER, TARGET } from "./missions";

/** How a mission stands: being played, done, or out of shots. */
export type Outcome = "playing" | "won" | "failed";

export interface Standing {
  outcome: Outcome;
  /** How many shots the player has fired. */
  shots: number;
  /** What the last shot that missed tells the player to change, or null before the first miss. */
  feedback: string | null;
}

/** How far from the target, in pixels of the field, a shot that missed is close. */
export const CLOSE = 60;
/** How far above the target a shot that went off short of it is taken to have hit something in the way. */
const IN_THE_WAY = 40;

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
 * Follows a mission from what the rules tell the page, as the page itself is told it: the shots of the player are
 * counted as they fly, and the target is hit when its energy goes down. Only what happened on the field counts:
 * pressing Fire does nothing for the mission until a shot is in the air.
 */
export function createJudge(mission: Mission) {
  const standing: Standing = { outcome: "playing", shots: 0, feedback: null };
  let shooter: TankState | undefined;
  let target: TankState | undefined;
  let energy: number | undefined;
  let wind = mission.scene.wind;
  /** The shots of the player in the air, by id, and where the latest of them went off. */
  const flying = new Set<number>();
  let landing: { x: number; y: number } | undefined;
  let lastSeen: number | undefined;

  const tanks = (list: readonly TankState[]) => {
    shooter = list.find((tank) => tank.id === PLAYER) ?? shooter;
    const now = list.find((tank) => tank.id === TARGET);
    if (!now) return;
    target = now;
    energy ??= now.energy;
    if (now.energy < energy && standing.outcome !== "won") {
      standing.outcome = "won";
      standing.feedback = null;
    }
  };

  return {
    standing: (): Standing => ({ ...standing }),
    /** Takes in a message the page was told. Tells whether the standing changed. */
    observe(message: ServerMessage): boolean {
      const before = JSON.stringify(standing);
      if (message.type === "field") {
        wind = message.field.wind;
        tanks(message.field.tanks);
      } else if (message.type === "terrain") tanks(message.tanks);
      else if (message.type === "explode" && message.part === undefined) landing = { x: message.x, y: message.y };
      else if (message.type === "shots") {
        const own = message.shots.filter((shot) => shot.owner === PLAYER);
        const now = new Set(own.map((shot) => shot.id));
        if (own.length > 0) lastSeen = own.at(-1)!.x;
        for (const id of now)
          if (!flying.has(id) && standing.outcome === "playing") {
            standing.shots += 1;
            landing = undefined;
          }
        const ended = [...flying].some((id) => !now.has(id));
        flying.clear();
        now.forEach((id) => flying.add(id));
        // A shot that came down without hurting the target is a miss; the target is hit before the shot is gone
        if (ended && standing.outcome === "playing" && shooter && target) {
          standing.feedback = missFeedback(shooter, target, landing, wind, landing?.x ?? lastSeen);
          if (standing.shots >= mission.shots && flying.size === 0) standing.outcome = "failed";
        }
      }
      return JSON.stringify(standing) !== before;
    }
  };
}
