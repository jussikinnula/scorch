import { defaultSettings, FieldState, PlayerInfo, RoomState, Sky, TANK_TYPES } from "../shared/protocol";
import { createField, TANK_WIDTHS } from "../shared/sim/field";
import { createRandom } from "../shared/sim/random";
import { DEFAULT_LAND } from "../shared/sim/terrain";
import { TrialChoice } from "./leaderboardTrial";

/** The games that the trial of the leaderboard plays (issues 317 and 335): the players before a round and after it. */
export interface Scene {
  before: PlayerInfo[];
  after: PlayerInfo[];
  winner: number | null;
  team?: number;
  round: number;
}

const COUNTS = [2, 4, 10];
const NAMES = ["You", "Kantola", "Spot", "Ville", "Moron 4", "Anna", "Poolshark 6", "Liisa", "Matti", "Tosser 9"];
const LONG = [
  "You",
  "Suoermanaattinen",
  "Superlongname16x",
  "MMMMMMMMMMMMMMMM",
  "Grandmaster Wolf",
  "Anna-Kaarina Sal",
  "Big Bertha Cannon".slice(0, 16),
  "Wilhelmina Wonka",
  "Maximilian Power",
  "The Last Tank Up"
];

export function sceneOf(choice: TrialChoice): Scene {
  const count = COUNTS[choice.players];
  const large = choice.names === 1;
  const random = createRandom(335 + choice.happens);
  const some = (most: number) => Math.floor(random() * (most + 1));
  const last = count - 1;
  // Who rises: the last of two, and one from the middle or the end of the others
  const riser = count === 2 ? 1 : count === 4 ? 2 : 6;

  const wins: number[] = Array.from({ length: count }, (_, id) => (id < count / 4 ? 2 : id < count * 0.65 ? 1 : 0));
  let winner: number | null = riser;
  let round = 5;
  const gained = Array.from({ length: count }, () => 20 * some(150));
  if (choice.happens === 0) wins[riser] = wins[0];
  if (choice.happens === 1) {
    winner = last;
    wins.fill(1);
    wins[0] = 3;
    wins[last] = count === 2 ? 1 : 0;
    if (count > 2) wins.fill(0, 2);
  }
  if (choice.happens === 2) winner = 0;
  if (choice.happens === 3) wins[riser] = wins[0] - 1;
  if (choice.happens === 4) {
    wins.fill(0);
    winner = last;
    round = 1;
  }
  if (choice.happens === 5) {
    wins.fill(0);
    winner = null;
    round = 2;
  }
  if (choice.happens === 7) wins.fill(2);

  const before = wins.map((won, id): PlayerInfo => {
    let score = round === 1 ? 0 : won * 6200 + 20 * some(180);
    if (choice.happens === 5) score = -20 * (30 + some(120));
    if (choice.happens === 6) score = 9000 + 20 * some(900);
    if (large && round > 1) score = score * 17 - (id % 3 === 2 ? 400000 : 0);
    return {
      id,
      name: (large ? LONG : NAMES)[id],
      connected: true,
      wins: won,
      money: score + 4000 + 20 * some(200),
      score,
      interest: 0,
      tank: TANK_TYPES[(id * 2 + 1) % TANK_TYPES.length],
      team: id % 2
    };
  });
  const team = choice.happens === 7 ? 1 : undefined;
  const after = before.map((player) => {
    const won = team === undefined ? player.id === winner : player.team === team;
    let gain = gained[player.id] + (won ? (team === undefined ? 5000 + 3500 : 2500) : 0);
    if (choice.happens === 5) gain = player.id % 2 === 0 ? -1500 : 20 * some(60);
    if (choice.happens === 6) gain = 20 * some(700) - 3000;
    return {
      ...player,
      wins: player.wins + (won ? 1 : 0),
      score: player.score + gain,
      money: player.money + gain
    };
  });
  return { before, after, winner: team === undefined ? winner : null, team, round };
}

const SKIES: Sky[] = ["plain", "sunset", "storm", "stars"];

/** The field after the round: all the tanks but those of the winner are wrecks. */
export function fieldOf(choice: TrialChoice, scene: Scene): FieldState {
  const widths = Object.fromEntries(scene.before.map(({ id, tank }) => [id, TANK_WIDTHS[tank]]));
  const scenery = { sky: SKIES[choice.sky], ground: "earth", seed: 317 } as const;
  const ids = scene.before.map(({ id }) => id);
  const field = createField(ids, createRandom(317), 40, "none", widths, "large", DEFAULT_LAND, scenery);
  const stands = (id: number) =>
    scene.team === undefined ? id === scene.winner : scene.before[id].team === scene.team && id < 4;
  return { ...field, tanks: field.tanks.map((tank) => ({ ...tank, energy: stands(tank.id) ? 64 : 0 })) };
}

/** The room of the trial, in a phase. */
export function roomOf(choice: TrialChoice, scene: Scene, players: PlayerInfo[], phase: RoomState["phase"]): RoomState {
  const hotseat = [1, 2, 3, 6, 7, 8].includes(choice.where);
  return {
    room: "trial",
    mode: hotseat ? "hotseat" : "online",
    phase,
    settings: {
      ...defaultSettings(),
      maxPlayers: 10,
      rounds: phase === "finished" ? scene.round : 8,
      scoring: choice.happens === 6 ? "greedy" : "standard",
      teams: choice.happens === 7 ? "standard" : "none"
    },
    players,
    screen: hotseat,
    host: hotseat ? null : 0,
    public: false,
    startsIn: null,
    round: scene.round,
    turn: null,
    volley: null,
    defense: null,
    wind: 12,
    walls: "none",
    alive: [],
    shop: phase === "shop" ? { time: 60000, ready: [] } : null,
    again: phase === "finished" && hotseat ? { time: 30000, chosen: [], joined: [], full: false } : null
  };
}
