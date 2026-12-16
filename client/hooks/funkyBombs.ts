/**
 * Which Funky Bomb each thrown bomb is of. The server tells of a bomb only its number in its Funky Bomb (part), and
 * of the explosion of one not even its id. In the Live and the Synchronous mode several Funky Bombs can go on at the
 * same time, and then the number alone gave a bomb the start of another one, or ended the trace of another one
 * (issue 382). Where each of them went off is kept here until its last ball: its first ball is over, and forgotten by
 * the field, before its last bombs are thrown.
 */
import { FieldState } from "../../shared/protocol";
import { funkyArc, Trace } from "../components/Field";

interface Point {
  x: number;
  y: number;
}

/** A Funky Bomb that has gone off and is not over. */
export interface Thrower extends Point {
  weapon: string;
  /**
   * The id of its bomb number 0, once one of its bombs has been told: the bombs of one are made together, so their
   * ids follow each other.
   */
  first?: number;
  /** The number of the last of its bombs that went off: they are thrown one after another, so those after it are left. */
  gone: number;
  /** The ids of the traces of its bombs. */
  traces: Set<number>;
}

type Air = Pick<FieldState, "height" | "gravity" | "viscosity">;

export const newThrower = (weapon: string, { x, y }: Point): Thrower => ({ weapon, x, y, gone: -1, traces: new Set() });

/**
 * Finds the Funky Bombs of the bombs that are told in the air. The ids of the bombs of one are made as it goes off and
 * its first bomb leaves as long after that as that of any other, so of the Funky Bombs that are waited for, the one
 * that went off first is the one whose bomb is told first, with the lowest ids.
 */
export function followThrown(throwers: Thrower[], shots: readonly { id: number; weapon: string; part?: number }[]) {
  for (const { id, weapon, part } of [...shots].sort((a, b) => a.id - b.id)) {
    if (part === undefined || throwers.some((thrower) => thrower.first === id - part)) continue;
    const found = throwers.find((each) => each.weapon === weapon && each.first === undefined && each.gone < part);
    if (found) found.first = id - part;
  }
}

/** The Funky Bomb that threw a bomb, or undefined when it went off before the field was looked at. */
export const throwerOf = (throwers: Thrower[], { id, part }: { id: number; part?: number }) =>
  part === undefined ? undefined : throwers.find((thrower) => thrower.first === id - part);

/**
 * The Funky Bomb that threw a bomb that went off, which is then gone: one whose bomb of that number was last told in
 * the air before one whose bomb was not, as most bombs are told before they go off. Then one from which the bomb can
 * have flown there, by the places it was told at, and then the one whose bomb was last seen the nearest.
 *
 * @param shots The projectiles as they were last told.
 */
export function throwerOfBlast(
  throwers: Thrower[],
  blast: Point & { weapon: string; part: number },
  shots: readonly { id: number }[],
  traces: Map<number, Trace>,
  field?: Air
): Thrower | undefined {
  const rated = throwers
    .filter((thrower) => thrower.weapon === blast.weapon && thrower.gone < blast.part)
    .map((thrower) => {
      const id = thrower.first === undefined ? undefined : thrower.first + blast.part;
      const flying = id !== undefined && shots.some((shot) => shot.id === id);
      const places = (flying && traces.get(id)?.told) || [thrower];
      const last = places[places.length - 1];
      return {
        thrower,
        flying,
        reached: !field || funkyArc([...places, blast], field) !== null,
        distance: Math.hypot(blast.x - last.x, blast.y - last.y)
      };
    })
    .sort(
      (a, b) => Number(b.flying) - Number(a.flying) || Number(b.reached) - Number(a.reached) || a.distance - b.distance
    );
  const found = rated[0]?.thrower;
  if (found) found.gone = blast.part;
  return found;
}

/** The Funky Bombs that go on when the last ball of one has gone off at a place: it goes off where the first did. */
export function withoutEnded(throwers: Thrower[], weapon: string, { x, y }: Point) {
  const ended = throwers.findIndex(
    (thrower) => thrower.weapon === weapon && Math.abs(thrower.x - x) <= 1 && Math.abs(thrower.y - y) <= 1
  );
  return throwers.filter((_, index) => index !== ended);
}
