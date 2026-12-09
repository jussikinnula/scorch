import { FieldPoint, FieldState, MIN_POWER, TankState } from "../protocol";
import { TANK_HEIGHT, TANK_WIDTH, widthOf } from "./field";
import { borderOf, gravityOf, SPEED_PER_POWER, STEPS_PER_SECOND, turretTip, WIND_PER_UNIT } from "./shots";

/** How far the flight of a projectile may pass from the middle of the target and still count as a hit, as a part of its width. */
const NEAR_ENOUGH = 0.5;

/**
 * How close to the middle of a tank a shot at a power comes, flying as the simulation flies it (shared/sim/shots.ts):
 * with gravity and the wind, through the ground and past the walls, as the Ballistic Guidance of the original does
 * not mind what is in the way.
 */
function miss(field: FieldState, tank: TankState, power: number, target: { x: number; y: number }) {
  const dt = 1 / STEPS_PER_SECOND;
  const angle = (tank.angle * Math.PI) / 180;
  let { x, y } = turretTip(tank);
  let vx = Math.cos(angle) * power * SPEED_PER_POWER;
  let vy = -Math.sin(angle) * power * SPEED_PER_POWER;
  let nearest = Math.hypot(target.x - x, target.y - y);
  // Until it is past the sides or under the target on its way down
  while (x > -borderOf(field) && x < field.width + borderOf(field) && !(vy > 0 && y > target.y)) {
    vx += field.wind * WIND_PER_UNIT * dt;
    vy += gravityOf(field) * dt;
    // The way of a step is walked in parts, so that a fast shot does not jump past the target
    const parts = Math.max(1, Math.ceil(Math.hypot(vx, vy) * dt));
    for (let i = 0; i < parts; i++) {
      x += (vx * dt) / parts;
      y += (vy * dt) / parts;
      nearest = Math.min(nearest, Math.hypot(target.x - x, target.y - y));
    }
  }
  return nearest;
}

/**
 * The power that Ballistic Guidance chooses for a shot at a target: the one that hits the middle of the target at the
 * angle the turret has, with gravity and the wind, as in the original. It is not more than the tank has the energy
 * for. Null when no power does it: then the shot goes as the player aimed it. The original "becomes confused and
 * fires at whatever power it feels like"; in our measurements the shooter's own tank was hit each time (docs/ORIGINAL.md,
 * "Guidance"), which is not repeated here.
 *
 * The target is a tank, or a point of the field: a point is hit when the flight passes as near it as it has to pass
 * the middle of a tank of the usual width, which is our own choice.
 */
export function ballisticPower(field: FieldState, tank: TankState, target: TankState | FieldPoint): number | null {
  const aimed = "energy" in target ? target : null;
  const middle = aimed ? { x: aimed.x, y: aimed.y - TANK_HEIGHT / 2 } : target;
  const width = aimed ? widthOf(aimed) : TANK_WIDTH;
  const most = tank.energy * 10;
  let best = { power: tank.power, miss: Infinity };
  const consider = (power: number) => {
    const by = miss(field, tank, power, middle);
    if (by < best.miss) best = { power, miss: by };
  };
  // Every tenth power first, then every power near the best of them
  for (let power = MIN_POWER; power <= most; power += 10) consider(power);
  const rough = best.power;
  for (let power = Math.max(MIN_POWER, rough - 10); power <= Math.min(most, rough + 10); power++) consider(power);
  return best.miss <= width * NEAR_ENOUGH ? best.power : null;
}
