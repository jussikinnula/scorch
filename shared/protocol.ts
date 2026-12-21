/**
 * The WebSocket API between the clients (the big screen, the controllers, the online players)
 * and the server. The messages are JSON objects with a type. This file is the single place where
 * they are described: both the server and the frontend import it. docs/PROTOCOL.md tells how the
 * messages are used.
 *
 * Everything here is implemented, for hotseat, online and single player games.
 */

/** The path of the WebSocket API on the server. */
export const SOCKET_PATH = "/ws";

/**
 * The version of the API. It is raised by one whenever anything in the API changes: a message, a
 * field, a limit, or what a message means. A client and a server talk only if they have the same
 * version: there is no point in trying when one does not know what the other means.
 *
 * A client tells its version in the address it connects to (see socketPath), the server in its
 * greeting. The test of this file fails when the messages change and the version does not.
 */
export const PROTOCOL_VERSION = 54;

/** The name of the part of the address of the WebSocket API where a client tells its version. */
export const PROTOCOL_PARAMETER = "protocol";

/** The path a client of this version connects to, e.g. /ws?protocol=54. */
export const socketPath = () => `${SOCKET_PATH}?${PROTOCOL_PARAMETER}=${PROTOCOL_VERSION}`;

/**
 * The code the server closes every WebSocket with when it is stopped to be updated: "Service Restart" of
 * RFC 6455. The rooms are in its memory alone, so the games are gone when the clients connect again, and
 * a client that was closed with this code can say why instead of only that the game has ended.
 *
 * It is not a message, and the version is not raised for it: a client that does not know it sees a lost
 * connection, as it did before, and a server that does not send it is not waited for.
 */
export const RESTART_CLOSE_CODE = 1012;

// Limits. The server enforces them, and the frontend uses them to not send what would be refused.

export const MIN_PLAYERS = 2;
/** The largest number of players a room can be set to. */
export const MAX_PLAYERS = 10;
/** The maximum number of players of a new room. */
export const DEFAULT_MAX_PLAYERS = 8;
/**
 * How many spectators can watch a room at a time (issue 419). Each is sent what the screen of a hotseat room is sent,
 * a few kilobytes a second in a busy round, so the limit keeps a room from costing the server much more than its
 * players do. Ten, as many as a room can have players, is a value of our own.
 */
export const MAX_SPECTATORS = 10;
/** How many rounds a game can have, and how many a new room has: as in the original. */
export const MIN_ROUNDS = 1;
export const MAX_ROUNDS = 1000;
export const DEFAULT_ROUNDS = 10;
/** The strongest wind a room can be set to, as in the original. 0 is no wind. */
export const MAX_WIND = 500;
/**
 * The strongest wind of a new room. The original has 200, but its push is the same in every graphics mode, so in
 * its default mode a wind bends a shot 1.8 times as much as here, and a wind near 200 made a round hard to play
 * (issue 48). 100 is our own value: the push and the draw stay as measured, and the host can still set up to 500
 * (docs/ORIGINAL.md, "Wind").
 */
export const DEFAULT_MAX_WIND = 100;
/** The most money a room can give its players at the start of a game. A new room gives none, as the original. */
export const MAX_CASH = 1000000;
/** The interest that unspent money earns between two rounds, in per cent: the range and the default of the original. */
export const MAX_INTEREST = 30;
export const DEFAULT_INTEREST = 5;
/**
 * The safety threshold of the parachutes of a player: a parachute opens when the fall would take more
 * energy than this from the tank. The range and the default of the original.
 */
export const MIN_PARACHUTE_THRESHOLD = 1;
export const MAX_PARACHUTE_THRESHOLD = 100;
export const DEFAULT_PARACHUTE_THRESHOLD = 5;
/** The arms level of a room: the weapons of a higher level are not sold. The highest, which sells everything, is the default of the original. */
export const MAX_ARMS_LEVEL = 4;
/** The most viscous air a room can be set to: the range of the original, 0 (none, the default) to 20. */
export const MAX_VISCOSITY = 20;
/**
 * The gravities a room can be set to, as the numbers of the original (Gravity): its range is 0.05 to 10. The steps
 * between are our own.
 */
export const GRAVITIES = [0.05, 0.1, 0.2, 0.3, 0.5, 1, 2, 5, 10];
/** The gravity of a new room: the default of the original. */
export const DEFAULT_GRAVITY = 0.2;
/**
 * How far past the sides of the field a projectile is followed at the most before it counts as a miss (Borders
 * Extend), in pixels of the original: its range is 0 to 10000, and 75 is its default.
 */
export const MAX_BORDERS = 10000;
export const DEFAULT_BORDERS = 75;
/** The values the screen steps through when it changes how far the borders extend. Our own choice. */
export const BORDERS_STEPS = [0, 25, 75, 150, 300, 1000, 10000];
/**
 * How bumpy the land is and how steep its hills are (Bumpiness and Slope of the Landscape menu): the range and the
 * defaults of the original. What they do to the land is in shared/sim/terrain.ts.
 */
export const MAX_LAND = 100;
export const DEFAULT_BUMPINESS = 20;
export const DEFAULT_SLOPE = 20;
/** How often a round has a scanned mountain in place of the random land, in per cent (Percent Scanned Mountains): the default of the original. */
export const DEFAULT_SCANNED_MOUNTAINS = 20;
/** The steps in which the screen changes the strongest wind. */
export const WIND_STEP = 50;
export const MAX_NAME_LENGTH = 16;
/** The longest text of a speech bubble, in characters. */
export const MAX_SAY_LENGTH = 60;
/** The angle of the turret in whole degrees: 0 points right, 90 up and 180 left. */
export const MIN_ANGLE = 0;
export const MAX_ANGLE = 180;
/** The firing power. The maximum of a tank is ten times its energy, as in the original. */
export const MIN_POWER = 0;
export const MAX_POWER = 1000;
/**
 * The code of a room, which is in its link and its QR code and can also be typed or read aloud. It
 * does not change while the room is there. Its characters leave out those that are easy to mix up
 * (i, l, o, 0 and 1), and it is typed without caring about upper and lower case.
 */
export const JOIN_CODE_LENGTH = 6;
export const JOIN_CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
/**
 * How many codes that are not of a room an address can try in a while, before it is refused for the
 * rest of the while. A private online room is behind its code alone, so it must not be found by trying.
 */
export const MAX_WRONG_CODES = 5;
export const WRONG_CODES_PERIOD = 10 * 60 * 1000;
/** How often a client sends its aim at most, in milliseconds. Only the latest aim is sent. */
export const AIM_INTERVAL = 50;
/** The shortest time between the speech bubbles of a player, in milliseconds. */
export const SAY_INTERVAL = 2000;
/**
 * How long a player has for a turn in the classic mode, in milliseconds. After it the turn is skipped. In the
 * synchronous mode it is how long everyone has to get ready: those who are not ready by then do not fire.
 */
export const TURN_TIME = 45000;
/**
 * How long the Auto Defense turn at the start of a round is at most, in milliseconds: the owners of Auto Defense
 * put up their shields then, before the first shot. Our own value: the original has no clock for it.
 */
export const DEFENSE_TIME = 20000;
/** The energy of a new tank. A tank is destroyed when its energy is 0. */
export const MAX_ENERGY = 100;
/** How long the result of a round is shown before the next round starts, in milliseconds. */
export const ROUND_PAUSE = 5000;
/** How often those who show the field are told where the projectiles are, in milliseconds. */
export const SHOTS_INTERVAL = 50;

/** What rooms, tokens and keys look like: letters, digits, _ and -. They are used in addresses. */
const ID = /^[A-Za-z0-9_-]{1,64}$/;

// The state of a room

/**
 * How a room is played. Hotseat: one big screen shows the field, and the phones that join with its
 * QR code are the controllers. Online: every player has the field and the controls on a device of
 * its own, and joins from the list of public games or with a link.
 */
export type RoomMode = "hotseat" | "online";

/**
 * How long an online room waits for players in its lobby, in milliseconds. When the time is out the
 * game starts by itself with those who are there, or the room is closed if there are too few of them.
 */
export const LOBBY_TIME = 5 * 60 * 1000;

/**
 * How long the players of a hotseat game have, after it has finished, to choose to play again, in milliseconds.
 * When the time is out, or everyone has chosen, the next game starts with those who chose.
 */
export const AGAIN_TIME = 30000;

/** How long the host of an online room can be disconnected before another player becomes the host, in milliseconds. */
export const HOST_GRACE = 10000;

/**
 * Where a room is in a game: in the lobby before it, playing a round, in the shop between two
 * rounds, or finished, with the final results shown.
 */
export type RoomPhase = "lobby" | "playing" | "shop" | "finished";

/**
 * How the turns of a round go. Classic: one player at a time aims and fires, and the turn passes
 * when the shot is over (the Sequential mode of the original). Live: everyone fires whenever their
 * tank has reloaded. Synchronous: everyone sets a shot and gets ready, and when all are ready the shots
 * go off at the same time (the Synchronous mode of the original).
 */
export type TurnMode = "classic" | "live" | "synchronous";
export const TURN_MODES: readonly TurnMode[] = ["classic", "live", "synchronous"];

/**
 * What the edges of the field do to a projectile (the walls of the original, Effect of Walls):
 * - none: it flies out. Past a side it is followed for a while and then gone; above the field it comes back down.
 * - concrete: it goes off where it reaches a side or the top of the field.
 * - padded: it bounces back from the sides and from the top, slower than it came.
 * - rubber: it bounces back from the sides and from the top, as fast as it came.
 * - spring: it bounces back from the sides and from the top, faster than it came.
 * - wraparound: what leaves from one side comes in from the other.
 */
export const WALL_MODES = ["none", "concrete", "padded", "rubber", "spring", "wraparound"] as const;
export type WallMode = (typeof WALL_MODES)[number];

/**
 * The walls a room is set to: one of the walls for every round, or random, a wall drawn for each
 * round, or erratic, a wall drawn for each shot.
 */
export const WALL_SETTINGS = [...WALL_MODES, "random", "erratic"] as const;
export type WallSetting = (typeof WALL_SETTINGS)[number];

/**
 * How large the explosions are (the Scale of the original, `EXPLOSION_SCALE`): at Normal of the radius
 * of the weapon, at Medium twice and at Large three times as large, as measured from the original.
 */
export const EXPLOSION_SCALES = ["normal", "medium", "large"] as const;
export type ExplosionScale = (typeof EXPLOSION_SCALES)[number];

/**
 * The order of the turns in the classic mode (the Play Order of the original): random draws who goes first and the
 * turn passes from the left to the right, losers-first lets the last of the ranking go first and the best last,
 * winners-first the other way, and round-robin passes the first turn of each round from one player to the next.
 */
export const PLAY_ORDERS = ["random", "losers-first", "winners-first", "round-robin"] as const;
export type PlayOrder = (typeof PLAY_ORDERS)[number];

/**
 * How the game is scored (the Scoring Mode of the original, `SCORING`): basic pays only for kills and
 * for surviving a round, standard also for the damage done to tanks and shields, and greedy pays as
 * standard but ranks the players by their net worth instead of the rounds they have won.
 */
export const SCORING_MODES = ["basic", "standard", "greedy"] as const;
export type ScoringMode = (typeof SCORING_MODES)[number];

/**
 * The teams of a game (the Teams of the original, `TEAM_MODE`): none, everyone against everyone; standard, teams
 * against each other; corporate, as standard, but a team has one bank account; vicious, as standard until one
 * team is left, and then everyone against everyone. See shared/teams.ts.
 */
export const TEAM_MODES = ["none", "standard", "corporate", "vicious"] as const;
export type TeamMode = (typeof TEAM_MODES)[number];
/** How many teams a game has: a player is of one of them, from 0. Our own number. */
export const TEAMS = 2;

/**
 * Which tanks say a line by themselves in a speech bubble when they fire and when they are destroyed (the
 * Talking Tanks of the original): none, those of the computer players, or all. Only single player has
 * computer players. The lines are our own (shared/talk.ts).
 */
export const TALKING_TANKS = ["off", "computers", "all"] as const;
export type TalkingTanks = (typeof TALKING_TANKS)[number];
/** How often a tank that talks says its line, in per cent: the range and the default of the original (Talk Probability). */
export const MAX_TALK_PROBABILITY = 100;
export const DEFAULT_TALK_PROBABILITY = 100;

export interface RoomSettings {
  /** The room is full, and in the lobby the game starts by itself, when this many have joined. */
  maxPlayers: number;
  /**
   * How large the playing field is (FIELD_SIZES; the size itself is in shared/sim/field.ts). Only the room there
   * is changes: the tanks, the explosions and the speeds are the same on every field.
   */
  fieldSize: FieldSize;
  /** How many rounds the game has. */
  rounds: number;
  turns: TurnMode;
  /** The strongest wind a round can have. The wind of each round is drawn from none to this, either way: mostly much less. */
  maxWind: number;
  /** The money each player has at the start of a game (Cash at Start). */
  cash: number;
  /** The interest that money which is not spent earns between two rounds, in per cent (Interest Rate). */
  interest: number;
  /** The weapons of a higher level than this are not sold (Arms Level, shared/weapons.ts). */
  armsLevel: number;
  /**
   * Whether every projectile leaves a trace of its path on the field for the rest of the round, as
   * a Tracer always does (Trace Paths).
   */
  traces: boolean;
  /** Whether the wind changes a little after every shot of a round (Changing Wind). */
  changingWind: boolean;
  /**
   * The chance, in per cent, that the dirt an explosion leaves with nothing under it stays hanging
   * in the air instead of falling (Suspend Dirt). 0: all dirt always falls.
   */
  suspendDirt: number;
  /** What the edges of the field do (Effect of Walls). */
  walls: WallSetting;
  /** How large the explosions are (Scale). */
  scale: ExplosionScale;
  /**
   * Whether a projectile that lands in the dirt burrows into it before it explodes, as in the original
   * (Tunneling): the faster it comes, the deeper. A Contact Trigger makes it explode where it lands.
   */
  tunnelling: boolean;
  /**
   * How viscous the air is (Air Viscosity), from 0 to MAX_VISCOSITY: the more, the more it slows down
   * everything that flies. 0: not at all.
   */
  viscosity: number;
  /** How hard gravity pulls what flies (Gravity), as the number of the original: one of GRAVITIES. */
  gravity: number;
  /**
   * How far past the sides of the field a projectile is followed before it counts as a miss (Borders Extend), in
   * pixels of the original, from 0 to MAX_BORDERS. With 0 nothing that leaves by a side comes back.
   */
  borders: number;
  /** How the game is scored and the players ranked (Scoring Mode). */
  scoring: ScoringMode;
  /** The order of the turns in the classic mode (Play Order). It means nothing in the live mode. */
  playOrder: PlayOrder;
  /** The sky of the rounds (Sky): one of the skies for every round, or random, a sky drawn for each round. */
  sky: SkySetting;
  /** How bumpy the land is, from 0 to MAX_LAND (Bumpiness). */
  bumpiness: number;
  /** How steep the hills and the valleys are, from 0 to MAX_LAND (Slope). */
  slope: number;
  /** Whether the hills are kept from getting too steep (Flatten Peaks). */
  flattenPeaks: boolean;
  /** Whether the bumpiness, the slope and the flattening are drawn by chance for each round instead (Random Land). */
  randomLand: boolean;
  /**
   * How often a round has a mountain of rock, ice or snow in place of the random land, in per cent, from 0 to 100
   * (Percent Scanned Mountains). The original has photographs of mountains; ours are drawn by the game.
   */
  scannedMountains: number;
  /**
   * Whether the sky can hurt (Hostile Environment). Off, the skies act the same but do no damage: the
   * lightning of a storm strikes and takes no energy.
   */
  hostile: boolean;
  /** How a projectile looks in flight (Bomb Icon): the same for everyone, as an invisible one is harder to follow. */
  bombIcon: BombIcon;
  /**
   * Whether the shop also shows what the other settings make useless (Useless Items): off, it hides
   * them (isUseless in shared/economy.ts).
   */
  uselessItems: boolean;
  /** Whether a Dirt Charge lets out more dirt (Extra Dirt): EXTRA_DIRT in shared/sim/shots.ts. */
  extraDirt: boolean;
  /** Which tanks say a line by themselves when they fire and when they are destroyed (Talking Tanks). */
  talkingTanks: TalkingTanks;
  /** How often a tank that talks says its line, in per cent, from 0 to MAX_TALK_PROBABILITY (Talk Probability). */
  talkProbability: number;
  /** Whether the players are in teams, and how (Teams). */
  teams: TeamMode;
  /**
   * Whether the prices of the shop follow the demand (Free Market): what is bought a lot gets more
   * expensive and what nobody buys gets cheaper (shared/market.ts). Off, as in the original by
   * default, everything costs its list price.
   */
  freeMarket: boolean;
}

/**
 * The looks of a tank, which a player chooses when joining. As in the original there are seven, and
 * they differ only in looks, with two exceptions: the bunker has no wheels or treads, so it is a fixed
 * emplacement, which cannot buy or use fuel, and the triple turret is for computer players only:
 * it fires three Missiles or Baby Missiles at a time. The shapes are our own drawings; how wide each
 * is, and so how wide it is hit, follows the tanks of the original (TANK_WIDTHS in shared/sim/field.ts).
 */
export const TANK_TYPES = ["tank", "heavy", "car", "halftrack", "hover", "bunker", "triple"] as const;
export type TankType = (typeof TANK_TYPES)[number];
/** The types a player can choose: all but the triple turret. */
export const PLAYER_TANK_TYPES: readonly TankType[] = TANK_TYPES.filter((type) => type !== "triple");
export const DEFAULT_TANK: TankType = "tank";
/** Whether a tank of a type moves with fuel: all but the bunker, a fixed emplacement. */
export const canMove = (type: TankType) => type !== "bunker";

/**
 * What is shown of the name of a player who is muted (issue 417), by the host for everyone or by a player on its
 * own device: a name says as much as a speech bubble can, so it is hidden too. The number is that of the colour.
 */
export const mutedName = (id: number) => `Player ${id + 1}`;

export interface PlayerInfo {
  /** The number of the player in the room, from 0. It also picks the colour of the tank. */
  id: number;
  name: string;
  /** Whether the device of the player is connected right now. */
  connected: boolean;
  /** How many rounds of the game the player has won: its tank was the last one left. */
  wins: number;
  /** The money of the player in dollars. It can be below zero. */
  money: number;
  /**
   * What the rankings show of the player, as in the original: with Basic and Standard scoring the
   * points it has scored in the game, which are the money it has earned (not what it was given at the
   * start, the interest or what it bought or sold); with Greedy scoring its net worth, the money and
   * what its items are worth, which the players are ranked by.
   */
  score: number;
  /** The interest the money of the player has earned since the start of the game, in dollars. */
  interest: number;
  /** The looks of the tank of the player. */
  tank: TankType;
  /**
   * The team of the player, from 0 to TEAMS - 1. Every player has one, also when the game has no teams:
   * it means something only with a team mode (shared/teams.ts).
   */
  team: number;
  /**
   * Whether the host of an online room has muted the player (issue 417): its speech bubbles are not shown, and its
   * name is the stand-in of mutedName. Added in version 53; absent when the player is not muted.
   */
  muted?: boolean;
}

/** The settings of a new room: those of the original where it has them. */
export const defaultSettings = (): RoomSettings => ({
  maxPlayers: DEFAULT_MAX_PLAYERS,
  fieldSize: "large",
  rounds: DEFAULT_ROUNDS,
  turns: "classic",
  maxWind: DEFAULT_MAX_WIND,
  cash: 0,
  interest: DEFAULT_INTEREST,
  armsLevel: MAX_ARMS_LEVEL,
  traces: false,
  changingWind: false,
  suspendDirt: 0,
  walls: "none",
  scale: "normal",
  scoring: "standard",
  tunnelling: true,
  viscosity: 0,
  gravity: DEFAULT_GRAVITY,
  borders: DEFAULT_BORDERS,
  playOrder: "random",
  sky: "random",
  bumpiness: DEFAULT_BUMPINESS,
  slope: DEFAULT_SLOPE,
  flattenPeaks: false,
  randomLand: false,
  scannedMountains: DEFAULT_SCANNED_MOUNTAINS,
  hostile: true,
  bombIcon: "big",
  uselessItems: false,
  extraDirt: false,
  talkingTanks: "off",
  talkProbability: DEFAULT_TALK_PROBABILITY,
  teams: "none",
  freeMarket: false
});

/** Everything about a room that everyone in it may know. There are no keys or tokens in it. */
export interface RoomState {
  room: string;
  mode: RoomMode;
  phase: RoomPhase;
  settings: RoomSettings;
  players: PlayerInfo[];
  /** Whether the screen of a hotseat room is connected. The game is paused while it is not. Always false in an online room. */
  screen: boolean;
  /**
   * The id of the player who is the host of an online room: the one who changes the settings, starts
   * the game and removes players. Null in a hotseat room, whose host is its screen.
   */
  host: number | null;
  /** Whether an online room is in the list of public games. False in a hotseat room. */
  public: boolean;
  /**
   * In the lobby of an online room: how long it is, in milliseconds, until the game starts by itself
   * with those who are there, or the room is closed if they are too few to play. Otherwise null.
   */
  startsIn: number | null;
  /** The number of the round that is being played, from 1. 0 before the game. */
  round: number;
  /**
   * In the classic mode, while a round is played: the id of the player whose turn it is, and how
   * long the player still has to fire, in milliseconds (0 once the shot has been fired). Otherwise null.
   */
  turn: { player: number; time: number } | null;
  /**
   * In the synchronous mode, while the players of a round set their shots: how long they still have, in
   * milliseconds, and the ids of the players who are ready, in the order they got ready. Null while the shots
   * of a volley are in the air, while the result of a round is shown, and in the other modes.
   */
  volley: { time: number; ready: number[] } | null;
  /**
   * The Auto Defense turn at the start of a round, before the first shot: how long it still is, in milliseconds,
   * the ids of the players who own Auto Defense and act in it, all at the same time, and the ids of those of them
   * who are done. Nobody fires and no turn runs while it is on. Null when there is none.
   */
  defense: { time: number; owners: number[]; done: number[] } | null;
  /**
   * The wind of the round that is being played: how hard it blows, with a sign for the way. Positive
   * blows to the right. It pushes everything in the air sideways (shared/sim/shots.ts). 0 outside a
   * round. With Changing Wind on it changes during the round, and the state is sent again when it does.
   */
  wind: number;
  /**
   * The walls in effect in the round that is being played, which the edge of the field is drawn in
   * the colour of. With Erratic walls they change after every shot, and the state is sent again when
   * they do. None outside a round.
   */
  walls: WallMode;
  /**
   * While a round is played: the ids of the players whose tanks are still in it, the targets that a guidance
   * system can be given. Empty outside a round.
   */
  alive: number[];
  /**
   * While the shop is open: how long it still is, in milliseconds, and the ids of the players who
   * have said they are ready. Otherwise null. With Free Market also the prices of the day: of a
   * bundle of each item whose price the market moves, in dollars, by the id of the item. They stay
   * the same while the shop is open. An item that is not there costs what it costs without a market.
   */
  shop: { time: number; ready: number[]; prices?: Record<string, number> } | null;
  /**
   * When a hotseat game has finished: how long the players still have to choose to play again, in milliseconds,
   * and the ids of those who have chosen, in the order they chose. When the time is out, or everyone has chosen,
   * the next game starts with them. Otherwise null, and always in an online room.
   *
   * New players can join the next game during the time, while it is not full (issue 264): they are among those who
   * chose, and also in joined, as they have no result in the game that finished. full: the next game has as many
   * players as it can have, so nobody more can join.
   */
  again: { time: number; chosen: number[]; joined: number[]; full: boolean } | null;
  /**
   * How many spectators watch the room (issue 419), so that the players know they are watched. Added in version 51.
   * The server always tells it; a state without it, as those written in tests, has none.
   */
  spectators?: number;
}

/** An online room in the list of public games. */
export interface PublicRoom {
  room: string;
  /** The token to join it with. */
  token: string;
  /** The name of its host. */
  host: string;
  players: number;
  settings: RoomSettings;
  /** How long it is until the game starts by itself, in milliseconds. */
  startsIn: number;
}

/** A tank on the playing field. */
export interface TankState {
  /** The id of the player. */
  id: number;
  /** The middle of the bottom of the tank, in pixels of the playing field. */
  x: number;
  y: number;
  angle: number;
  /** At most ten times the energy of the tank, as in the original. */
  power: number;
  /** From 100 down to 0. A tank with no energy is destroyed: it stays on the field as a wreck. */
  energy: number;
  /** How wide the tank is, by its type, in pixels: where it is hit. Without it, TANK_WIDTH. */
  width?: number;
  /**
   * How much damage the shield of the tank still takes, and how much it took when it was put up.
   * Both are 0 when the tank has no shield.
   */
  shield: number;
  shieldMax: number;
  /** Whether the shield the tank has throws back the projectiles of others (a Force Shield). Not there when it does not. */
  deflects?: boolean;
  /**
   * How hard the shield the tank has pushes away the projectiles of others above it, as a multiple of
   * gravity (a Mag Deflector or a Super Mag). Not there when it does not.
   */
  repels?: number;
  /** Whether a Laser does nothing to the tank while its shield is up (a Super Mag). Not there when it does. */
  laserproof?: boolean;
}

/** A point of the playing field, in its pixels: x from the left edge, y from the top down. */
export interface FieldPoint {
  x: number;
  y: number;
}

/** A projectile in the air, as it is shown. */
export interface ShotState {
  id: number;
  /** The id of the player who fired it. */
  owner: number;
  /** The id of the weapon (shared/weapons.ts), which tells what it looks like. */
  weapon: string;
  /** In pixels of the playing field. A projectile can be outside the field: above it, or past its sides. */
  x: number;
  y: number;
  /**
   * Of a bomb that a weapon threw from where it went off (a Funky Bomb): which of them it is, from 0.
   * Such a bomb is shown with a trace from where it was thrown, in a colour of its own.
   */
  part?: number;
  /**
   * It has come down and does its work on or in the ground: the head of a tunnel of a digger or a sandhog,
   * a roller that rolls, or what spills or pours out. Its path is not traced from there on: in the original the trace of a shot
   * ends where it lands.
   */
  landed?: true;
}

/**
 * A change to the dirt of the playing field. Those who show the field make the same changes to
 * their own copy of the terrain, with the code of shared/sim/terrain.ts.
 */
export type TerrainChange =
  /** The dirt inside a circle is destroyed. */
  | { op: "carve"; x: number; y: number; r: number }
  /** A ball of dirt is made. */
  | { op: "fill"; x: number; y: number; r: number }
  /** All the dirt that has nothing under it falls straight down. */
  | { op: "settle" }
  /** Liquid dirt is poured on the ground at a column: it flows downhill, fills the holes it reaches and sets. The amount is in pixels of dirt. */
  | { op: "pour"; x: number; amount: number }
  /**
   * Napalm burns on the ground and blackens the dirt it lies on: how deep it lies on each column from x to the
   * right, in pixels, as in the message burn. The dirt is marked in `burnt` of the field.
   */
  | { op: "scorch"; x: number; depths: number[] };

/**
 * The skies of a round. Black is only ever chosen: a random sky is any of the others, as in the original. Under the
 * Cavern a ceiling of dirt hangs over the field.
 */
export const SKIES = ["plain", "storm", "stars", "shaded", "sunset", "cavern", "black"] as const;
export type Sky = (typeof SKIES)[number];
export const RANDOM_SKIES: readonly Sky[] = SKIES.filter((sky) => sky !== "black");
/** The sky a room is set to: one of the skies for every round, or random, a sky drawn for each round. */
export const SKY_SETTINGS = ["random", ...SKIES] as const;
export type SkySetting = (typeof SKY_SETTINGS)[number];

/**
 * How a projectile looks in flight (the Bomb Icon of the original): nothing at all, a small dot or a
 * slightly larger one.
 */
export const BOMB_ICONS = ["invisible", "small", "big"] as const;
export type BombIcon = (typeof BOMB_ICONS)[number];

/** The sizes of the playing field, from the smallest. Large is the field the game always had. */
export const FIELD_SIZES = ["small", "medium", "large", "huge"] as const;
export type FieldSize = (typeof FIELD_SIZES)[number];
export const GROUND_PALETTES = ["earth", "sand", "grass", "snow", "rock"] as const;

/**
 * The kinds of the scanned mountains: the original has pictures of rock (ROCK*.MTN), of ice (ICE*.MTN) and of rock
 * under snow (SNOW*.MTN).
 */
export const MOUNTAINS = ["rock", "ice", "snow"] as const;
export type Mountain = (typeof MOUNTAINS)[number];

/**
 * The forms of the land (issue 467): the profile of the land of a round, drawn from the seed of its scenery. Classic
 * is the land SCORCH has always had, of the original's kind; the others are our own (docs/ORIGINAL.md, "The land").
 */
export const LAND_FORMS = ["classic", "gentle", "rolling", "ridges", "canyon", "mesas", "dunes"] as const;
export type LandForm = (typeof LAND_FORMS)[number];

export interface Scenery {
  sky: Sky;
  ground: (typeof GROUND_PALETTES)[number];
  /** Makes the sky details identical on every screen. */
  seed: number;
  /**
   * In a round with a scanned mountain, its kind: the land is a mountain, and its dirt is a picture of rock, ice or
   * snow, drawn from the seed. Not there in the other rounds.
   */
  mountain?: Mountain;
  /**
   * The form of the land of the round, which the dirt is drawn to suit: under the Cavern its ground and its ceiling.
   * Not there with a scanned mountain, and the land is Classic when it is not told.
   */
  form?: LandForm;
}

/** The playing field at the start of a round. */
export interface FieldState {
  width: number;
  height: number;
  /**
   * The dirt, column by column from the left. A column is a list of pairs of y coordinates, from
   * the top down: dirt from the first (inclusive) to the second (exclusive) of each pair.
   * A column of plain ground is one pair, e.g. [412, 720].
   */
  terrain: number[][];
  /**
   * The dirt that Napalm has blackened, in the form of the terrain: for each column the pairs of y coordinates
   * from which (inclusive) to which (exclusive) it is burnt, always inside the dirt. None is burnt when it is not
   * told. It is changed by the changes of the terrain: it goes with the dirt when that falls, and with it when it
   * is blown away.
   */
  burnt?: number[][];
  scenery?: Scenery;
  tanks: TankState[];
  /** The wind of the round, as in the state of the room. */
  wind: number;
  /** What the edges of the field do to a projectile, as in the settings of the room. */
  walls: WallMode;
  /** How large the explosions are, as in the settings of the room. Normal when it is not told. */
  scale?: ExplosionScale;
  /** Whether projectiles burrow into the dirt, as in the settings of the room. They do not when it is not told. */
  tunnelling?: boolean;
  /** How viscous the air is, as in the settings of the room. Not at all when it is not told. */
  viscosity?: number;
  /** How a projectile looks in flight, as in the settings of the room. Big when it is not told. */
  bombIcon?: BombIcon;
  /** How hard gravity pulls what flies, as in the settings of the room. DEFAULT_GRAVITY when it is not told. */
  gravity?: number;
  /** How far past its sides a projectile is followed, as in the settings of the room. DEFAULT_BORDERS when it is not told. */
  borders?: number;
  /** Whether a Dirt Charge lets out more dirt, as in the settings of the room. It does not when it is not told. */
  extraDirt?: boolean;
}

// The messages

export type ErrorCode =
  /** The client has another version of the API than the server. Nothing but a ping is answered. */
  | "wrong-version"
  /** The message was not a message of the API. */
  | "bad-message"
  /** The code of the room is not of a room (any more). */
  | "bad-token"
  /** The address has tried too many codes that were not of a room: it can try again later. */
  | "too-many-codes"
  /** There is no such room (any more). */
  | "no-room"
  /** The key does not open the room: not its host, or not a player of it. */
  | "no-session"
  | "room-full"
  /** The server has as many games as it takes, in all or from this address. */
  | "busy"
  /**
   * The name has a word that is not allowed in a public online game (issue 492, shared/wordFilter.ts). Sent since
   * version 54. A name that is too long or empty is a bad-message.
   */
  | "bad-name"
  /** The speech bubble has a word that is not allowed in a public online game (issue 492). Added in version 54. */
  | "bad-text"
  /** The client is not in a room, or its role may not do this. */
  | "not-allowed"
  /** The room is not in a phase where this can be done. */
  | "wrong-phase"
  | "rate-limited"
  /** The host of the online room has muted the player: what it says is not shown (issue 417). */
  | "muted"
  /** The tank is still reloading after its last shot. */
  | "reloading"
  /** There is no such weapon, or the player has none of it. */
  | "no-weapon"
  /** The player does not have the money for what it tried to buy. */
  | "no-money"
  /** The player would have more of an item than anyone can have. */
  | "too-many"
  /** The tank of the player has been destroyed. */
  | "destroyed"
  /**
   * In the classic mode: it is not the turn of the player, or the player has already fired on this turn. In the
   * synchronous mode: the player is ready, or the shots of the volley are in the air.
   */
  | "not-your-turn"
  /** Another connection took over this screen or this player. The server closes this one. */
  | "replaced"
  /** The next game of a hotseat room started without this player, who did not choose to play again. */
  | "left-out";

/** What a client sends to the server. */
export type ClientMessage =
  | { type: "ping" }
  /** A screen creates a hotseat room and becomes its host. Answered with "created". */
  | { type: "create"; mode: "hotseat" }
  /**
   * A player creates an online room, and is its first player and its host. A public room is in the
   * list of games anyone can join; a private one is joined only with its link. The settings of an
   * online room are given here and stay as they are: those who see the room choose it by them.
   * Answered with "joined".
   */
  | { type: "create"; mode: "online"; name: string; public: boolean; settings: RoomSettings; tank?: TankType }
  /** Asks for the public online rooms that can be joined. Answered with "rooms". */
  | { type: "list" }
  /** A screen returns to its room, e.g. after a reload. Answered with "created". */
  | { type: "host"; room: string; hostKey: string }
  /**
   * A controller joins the room of a code, from the QR code, a link or typed. Answered with "joined". Without
   * a team the player is put in the smaller of the two teams.
   */
  | { type: "join"; token: string; name: string; tank?: TankType; team?: number }
  /** A controller returns to its player, e.g. after the phone was locked. Answered with "joined". */
  | { type: "resume"; room: string; playerKey: string }
  /**
   * A device that has been a player somewhere asks, with a token of the QR code, whether it is a
   * player of that room. If it is, it returns to the player ("joined"); if not, the answer is the
   * error "no-session", and the device can join as a new player.
   */
  | { type: "rejoin"; token: string; playerKey: string }
  /**
   * A device watches the room of a code without playing in it (issue 419): it is not a player, takes no place and
   * cannot do anything in the game. Answered with "watching", then the state of the room and the field as the
   * screen of a hotseat room gets them. Also in the middle of a game, and again after a reload or a lost connection.
   */
  | { type: "watch"; token: string }
  /** A player leaves the room for good. A spectator stops watching. */
  | { type: "leave" }
  /** A player chooses its team, in the lobby. The team is in the state of the room. */
  | { type: "team"; team: number }
  /** The host changes the settings of a hotseat room, in the lobby. Those of an online room cannot be changed. */
  | { type: "settings"; settings: RoomSettings }
  /** The host removes a player. */
  | { type: "kick"; id: number }
  /**
   * The host of an online room mutes a player for everyone in the room, or unmutes it (issue 417). A muted player
   * still plays, but its speech bubbles are refused and its name is hidden. It lasts as long as the room.
   */
  | { type: "mute"; id: number; muted: boolean }
  /** The host starts the game. */
  | { type: "start" }
  /** The host takes a finished game back to the lobby, where a new one can be started and new players can join. */
  | { type: "lobby" }
  /**
   * A player of a hotseat game that has finished chooses to play again, while the time to choose runs (the state
   * of the room tells it: again). The next game starts with those who chose.
   */
  | { type: "again" }
  /** A player turns the turret or sets the power, or both. */
  | { type: "aim"; angle?: number; power?: number }
  /** A player chooses the weapon the tank fires next. Answered with "weapons". */
  | { type: "weapon"; weapon: string }
  /**
   * In the shop: a player buys a bundle of a weapon, or the part of one that still fits under the most a
   * player can have, for more per item (shared/economy.ts). Answered with "weapons"; the money is in the
   * state of the room.
   */
  | { type: "buy"; weapon: string }
  /**
   * In the shop: a player sells a bundle of a weapon back, or what it has left of one, for less than
   * it costs. Answered with "weapons"; the money is in the state of the room.
   */
  | { type: "sell"; weapon: string }
  /** In the shop: a player has bought what it wants. The next round starts when everyone has said so. */
  | { type: "ready" }
  /**
   * A player uses an accessory it has, during a round: a battery gives the tank energy, a shield is
   * put up around it. Also in the Auto Defense turn, by its owners. Answered with "energy" and "weapons".
   */
  | { type: "use"; item: string }
  /**
   * A player takes down the shield of its tank, as choosing no shield and engaging it does in the original. What
   * was left of the shield is gone for good. Answered with "energy".
   */
  | { type: "lower" }
  /**
   * A player who owns Auto Defense is done in the Auto Defense turn at the start of a round. The turn ends
   * when every owner who is connected is done, or when its time is out. The state of the room tells it.
   */
  | { type: "done" }
  /**
   * A player sets its parachutes: deployed, so that one opens when the tank falls, or passive, so that none
   * does; and the safety threshold, how much energy a fall has to take for one to open. During a round,
   * in the classic mode on its own turn before it fires. Answered with "weapons".
   */
  | { type: "parachutes"; deployed?: boolean; threshold?: number }
  /**
   * A player fires the tank, with the aim and the weapon it has. In the synchronous mode the shot goes off
   * when everyone is ready: until then the player is ready, and cannot change the shot. With a guidance system that the player has
   * (shared/accessories.ts), which steers the shot and is used up by it if it can steer the weapon; all but Heat
   * Guidance have a target, the id of the player whose tank they steer to, or a point of the field. The power
   * that Ballistic Guidance chooses is told with "aim", also to the player.
   */
  | { type: "fire"; guidance?: string; target?: number | FieldPoint; contact?: boolean }
  /**
   * A player moves the tank a step to the left (-1) or to the right (1) with its fuel: in the classic
   * mode on its own turn before it fires. Held, it is sent again every MOVE_INTERVAL (shared/sim/move.ts):
   * steps that come sooner are dropped. The tanks are told to those who show the field with "terrain",
   * and the fuel left to the player with "weapons".
   */
  | { type: "move"; direction: -1 | 1 }
  /**
   * A player retreats from the round, as with the R of the original: its tank is out of the round and blows
   * up, and nobody is paid for it or loses anything for it. In the classic mode on its own turn before it
   * fires, in the live mode at any time.
   */
  | { type: "retreat" }
  /**
   * The host ends the round with a Mass Kill, as in the System Menu of the original: every tank that is left
   * is destroyed, and what the last one would have got for surviving is shared evenly between them. Nobody
   * wins the round. For when those who are left cannot hit each other.
   */
  | { type: "massKill" }
  /** A player says something in a speech bubble above the tank. */
  | { type: "say"; text: string };

/** What the server sends to a client. */
export type ServerMessage =
  | { type: "hello"; protocol: number }
  | { type: "pong" }
  /** Something a client asked for was refused. "re" is the type of the message that was refused. */
  | { type: "error"; code: ErrorCode; re?: ClientMessage["type"] }
  /** To a screen: it is the host of the room. The key is a secret to keep on the device. */
  | { type: "created"; room: string; hostKey: string }
  /** To a controller: it is this player of the room. The key is a secret to keep on the device. */
  | { type: "joined"; room: string; id: number; playerKey: string }
  /** To a spectator: it watches this room. There is no key: it watches again with the code. */
  | { type: "watching"; room: string }
  /** The public online rooms that can be joined right now: those in the lobby that are not full. */
  | { type: "rooms"; rooms: PublicRoom[] }
  /**
   * The code of the room (JOIN_CODE_LENGTH characters), which does not change: to the screen, to show
   * with the QR code, and to a player of an online room, for the link to the room.
   */
  | { type: "token"; token: string }
  /** To everyone in the room: the state of the room, whenever something in it changes. */
  | { type: "room"; state: RoomState }
  /** To those who show the playing field: the field at the start of a round. */
  | { type: "field"; field: FieldState }
  /** To those who show the playing field: the aim of a tank changed. To a controller: the aim of its own tank, when it cannot know it. */
  | { type: "aim"; id: number; angle: number; power: number }
  /** To a player: the energy of its tank and what is left of its shield (0 when it has none), at first and whenever either changes. */
  | { type: "energy"; energy: number; shield: number }
  /**
   * To everyone in the room: the round ended. The winner is the id of the player whose tank is the only one
   * left, null if none or several are. When a team won the round (Standard and Corporate teams), the team is told.
   */
  | { type: "roundOver"; round: number; winner: number | null; team?: number }
  /** To a player: how long its tank still reloads, in milliseconds. 0 when it can fire. */
  | { type: "reload"; time: number }
  /** To those who show the playing field: all the projectiles in the air, while there are any, and once more when there are none. */
  | { type: "shots"; shots: ShotState[] }
  /**
   * To a player: the weapon its tank fires next, and how many it has of each weapon and accessory, by
   * the id of the item. A weapon there is no end of (the Baby Missile) is not among them, nor an item
   * the player has none of. And how its parachutes are set: whether they are deployed, and their safety threshold.
   */
  | {
      type: "weapons";
      selected: string;
      counts: Record<string, number>;
      parachutes: { deployed: boolean; threshold: number };
    }
  /** To those who show the playing field: a weapon went off. The id of the weapon tells what it looks and sounds like. */
  | { type: "explode"; x: number; y: number; radius: number; weapon: string; part?: number }
  /**
   * To those who show the playing field: something that burns lies on the ground (Napalm). How deep
   * it lies on each column, in pixels, from the column x to the right. It is told again with the
   * same id while it spreads: each telling is all of it. It burns for a moment after the last one.
   */
  | { type: "burn"; id: number; x: number; depths: number[]; weapon: string }
  /** To those who show the playing field: a beam went from one point to another (Laser or lightning). It is shown for a moment. */
  | { type: "beam"; x1: number; y1: number; x2: number; y2: number; weapon: string }
  /**
   * To those who show the playing field: the dirt changed, and the tanks are as they are after it: where,
   * and with what energy. The parachutes are the ids of the tanks whose parachute opened with this change:
   * such a tank is shown coming down under it, to where it now is.
   */
  | { type: "terrain"; changes: TerrainChange[]; tanks: TankState[]; parachutes?: number[] }
  /**
   * To those who show the playing field, and to the one who said it: a speech bubble. With Talking Tanks also
   * a line that a tank says by itself, when it fires or is destroyed.
   */
  | { type: "say"; id: number; text: string };

// Checking what a client sent. Nothing a client sends is trusted.

const isInteger = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

const isId = (value: unknown): value is string => typeof value === "string" && ID.test(value);

/**
 * A point whose two numbers are numbers: not NaN and not infinite. Whether it is on the field is for the server to
 * say, which knows the field.
 */
const isFieldPoint = (value: unknown): value is FieldPoint =>
  typeof value === "object" &&
  value !== null &&
  Number.isFinite((value as FieldPoint).x) &&
  Number.isFinite((value as FieldPoint).y);

/** A text of at most the given number of characters that is not empty or only spaces, and has no control characters. */
function isText(value: unknown, maxLength: number): value is string {
  if (typeof value !== "string") return false;
  const length = [...value].length;
  // eslint-disable-next-line no-control-regex
  return length > 0 && length <= maxLength && value.trim().length > 0 && !/[\u0000-\u001f\u007f]/.test(value);
}

/**
 * A code as a player typed it, in the form the server knows: in lower case, without the spaces and
 * dashes that the code is easier to read with. Null when it cannot be the code of a room.
 */
export function parseJoinCode(text: string): string | null {
  const code = text.toLowerCase().replace(/[\s-]/g, "");
  if (code.length !== JOIN_CODE_LENGTH || [...code].some((char) => !JOIN_CODE_ALPHABET.includes(char))) return null;
  return code;
}

export function isRoomSettings(value: unknown): value is RoomSettings {
  if (typeof value !== "object" || value === null) return false;
  const {
    maxPlayers,
    fieldSize,
    rounds,
    turns,
    maxWind,
    cash,
    interest,
    armsLevel,
    traces,
    changingWind,
    suspendDirt,
    walls,
    scale,
    scoring,
    tunnelling,
    viscosity,
    gravity,
    borders,
    playOrder,
    sky,
    bumpiness,
    slope,
    flattenPeaks,
    randomLand,
    scannedMountains,
    hostile,
    bombIcon,
    uselessItems,
    extraDirt,
    talkingTanks,
    talkProbability,
    teams,
    freeMarket
  } = value as RoomSettings;
  return (
    isInteger(maxPlayers, MIN_PLAYERS, MAX_PLAYERS) &&
    FIELD_SIZES.includes(fieldSize) &&
    isInteger(rounds, MIN_ROUNDS, MAX_ROUNDS) &&
    isInteger(maxWind, 0, MAX_WIND) &&
    isInteger(cash, 0, MAX_CASH) &&
    isInteger(interest, 0, MAX_INTEREST) &&
    isInteger(armsLevel, 0, MAX_ARMS_LEVEL) &&
    typeof traces === "boolean" &&
    typeof changingWind === "boolean" &&
    isInteger(suspendDirt, 0, 100) &&
    WALL_SETTINGS.includes(walls) &&
    EXPLOSION_SCALES.includes(scale) &&
    SCORING_MODES.includes(scoring) &&
    typeof tunnelling === "boolean" &&
    isInteger(viscosity, 0, MAX_VISCOSITY) &&
    GRAVITIES.includes(gravity) &&
    isInteger(borders, 0, MAX_BORDERS) &&
    PLAY_ORDERS.includes(playOrder) &&
    SKY_SETTINGS.includes(sky) &&
    isInteger(bumpiness, 0, MAX_LAND) &&
    isInteger(slope, 0, MAX_LAND) &&
    typeof flattenPeaks === "boolean" &&
    typeof randomLand === "boolean" &&
    isInteger(scannedMountains, 0, 100) &&
    typeof hostile === "boolean" &&
    BOMB_ICONS.includes(bombIcon) &&
    typeof uselessItems === "boolean" &&
    typeof extraDirt === "boolean" &&
    TALKING_TANKS.includes(talkingTanks) &&
    isInteger(talkProbability, 0, MAX_TALK_PROBABILITY) &&
    TEAM_MODES.includes(teams) &&
    typeof freeMarket === "boolean" &&
    TURN_MODES.includes(turns)
  );
}

/** Whether something received from a client is a message of the API. */
/** Whether a tank type can be chosen by a player: not given (the default), or one of PLAYER_TANK_TYPES. */
const isPlayerTank = (value: unknown) => value === undefined || PLAYER_TANK_TYPES.includes(value as TankType);

export function isClientMessage(value: unknown): value is ClientMessage {
  if (typeof value !== "object" || value === null) return false;
  const message = value as Record<string, unknown>;

  switch (message.type) {
    case "ping":
    case "list":
    case "leave":
    case "start":
    case "lobby":
    case "again":
    case "ready":
    case "lower":
    case "retreat":
    case "massKill":
    case "done":
      return true;
    case "fire":
      return (
        (message.guidance === undefined || isId(message.guidance)) &&
        (message.target === undefined ||
          isInteger(message.target, 0, MAX_PLAYERS - 1) ||
          isFieldPoint(message.target)) &&
        (message.contact === undefined || typeof message.contact === "boolean")
      );
    case "create":
      if (message.mode === "online") {
        return (
          isText(message.name, MAX_NAME_LENGTH) &&
          typeof message.public === "boolean" &&
          isRoomSettings(message.settings) &&
          isPlayerTank(message.tank)
        );
      }
      return message.mode === "hotseat";
    case "host":
      return isId(message.room) && isId(message.hostKey);
    case "join":
      return (
        isId(message.token) &&
        isText(message.name, MAX_NAME_LENGTH) &&
        isPlayerTank(message.tank) &&
        (message.team === undefined || isInteger(message.team, 0, TEAMS - 1))
      );
    case "team":
      return isInteger(message.team, 0, TEAMS - 1);
    case "resume":
      return isId(message.room) && isId(message.playerKey);
    case "rejoin":
      return isId(message.token) && isId(message.playerKey);
    case "watch":
      return isId(message.token);
    case "settings":
      return isRoomSettings(message.settings);
    case "kick":
      return isInteger(message.id, 0, MAX_PLAYERS - 1);
    case "mute":
      return isInteger(message.id, 0, MAX_PLAYERS - 1) && typeof message.muted === "boolean";
    case "aim": {
      const { angle, power } = message;
      if (angle === undefined && power === undefined) return false;
      return (
        (angle === undefined || isInteger(angle, MIN_ANGLE, MAX_ANGLE)) &&
        (power === undefined || isInteger(power, MIN_POWER, MAX_POWER))
      );
    }
    case "weapon":
    case "buy":
    case "sell":
      return isId(message.weapon);
    case "use":
      return isId(message.item);
    case "parachutes": {
      const { deployed, threshold } = message;
      if (deployed === undefined && threshold === undefined) return false;
      return (
        (deployed === undefined || typeof deployed === "boolean") &&
        (threshold === undefined || isInteger(threshold, MIN_PARACHUTE_THRESHOLD, MAX_PARACHUTE_THRESHOLD))
      );
    }
    case "move":
      return message.direction === -1 || message.direction === 1;
    case "say":
      return isText(message.text, MAX_SAY_LENGTH);
    default:
      return false;
  }
}
