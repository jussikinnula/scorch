import { PlayOrder } from "../protocol";
import { Random } from "./random";

/** What the order of the turns of a round is made of. */
export interface OrderOf {
  /** The players in the order they joined, each with what it is ranked by: the more, the better. */
  players: { id: number; rank: number }[];
  /** Where the tank of each player stands. */
  tanks: { id: number; x: number }[];
  /** Which round of the game this is, from 1. */
  round: number;
}

/**
 * The order of the turns of a round in the classic mode, as the Play Order of the original:
 *
 * - random: one of the players is drawn to go first, and the turn passes from tank to tank from the left to the
 *   right, and from the last on the right to the first on the left. Measured (docs/ORIGINAL.md, "Play order").
 * - losers-first: the last of the ranking goes first and the best last. winners-first: the other way.
 * - round-robin: from the left to the right too, but the first turn of each round passes from one player to the
 *   next, in the order they joined.
 *
 * The last three are as the manual tells them.
 */
export function playOrder(mode: PlayOrder, { players, tanks, round }: OrderOf, random: Random): number[] {
  if (players.length === 0) return [];
  if (mode === "losers-first" || mode === "winners-first") {
    // Those who are as good are in the order they joined, as in the ranking
    const best = [...players].sort((a, b) => b.rank - a.rank || a.id - b.id).map((player) => player.id);
    return mode === "winners-first" ? best : best.reverse();
  }
  const across = [...tanks].sort((a, b) => a.x - b.x || a.id - b.id).map((tank) => tank.id);
  const first =
    mode === "round-robin"
      ? players[(round - 1) % players.length].id
      : across[Math.min(across.length - 1, Math.floor(random() * across.length))];
  const from = Math.max(0, across.indexOf(first));
  return [...across.slice(from), ...across.slice(0, from)];
}
