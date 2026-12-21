import {
  AGAIN_TIME,
  ClientMessage,
  DEFAULT_TANK,
  canMove,
  TankType,
  DEFAULT_MAX_WIND,
  defaultSettings,
  HOST_GRACE,
  LOBBY_TIME,
  MAX_ENERGY,
  ErrorCode,
  FieldPoint,
  FieldState,
  JOIN_CODE_ALPHABET,
  JOIN_CODE_LENGTH,
  LandForm,
  MAX_WRONG_CODES,
  WRONG_CODES_PERIOD,
  MAX_NAME_LENGTH,
  MAX_SPECTATORS,
  MIN_PLAYERS,
  mutedName,
  PlayerInfo,
  DEFENSE_TIME,
  ROUND_PAUSE,
  SAY_INTERVAL,
  RoomMode,
  RoomPhase,
  RoomSettings,
  RoomState,
  Scenery,
  ServerMessage,
  SHOTS_INTERVAL,
  TankState,
  TerrainChange,
  TURN_TIME
} from "../shared/protocol";
import {
  burrows,
  canGuide,
  deathShot,
  dropShield,
  Guide,
  launch,
  SIDE_BARRELS,
  Shot,
  stepShots,
  STEPS_PER_SECOND
} from "../shared/sim/shots";
import { ballisticPower } from "../shared/sim/ballistic";
import { playOrder } from "../shared/sim/order";
import { changeWind, createField, drawWalls, removeTank, TANK_WIDTHS } from "../shared/sim/field";
import { applyMove, MOVE_INTERVAL, planMove } from "../shared/sim/move";
import { isOnMarket, Market, marketPrice, marketPrices, moveMarket, newMarket, trade } from "../shared/market";
import { createRandom, Random } from "../shared/sim/random";
import { drawLand } from "../shared/sim/terrain";
import { drawScenery, strikeLightning } from "../shared/sim/weather";
import { Accessory, findAccessory, isTargeted, PARACHUTE_THRESHOLD } from "../shared/accessories";
import {
  damageReward,
  Item,
  netWorth,
  priceNow,
  survivalReward,
  findItem,
  isForSale,
  ITEMS,
  buyOffer,
  sellCount,
  sellPrice,
  SHOP_TIME,
  withInterest
} from "../shared/economy";
import { DEATH_LINES, FIRE_LINES, pickLine, TALK_INTERVAL, talks } from "../shared/talk";
import { areAllies, isRoundOver, mayChangeTeam, movedToEven, smallerTeam, teamsInPlay } from "../shared/teams";
import { batteriesFor, DEFAULT_WEAPON, findWeapon, starterKit, TRIPLE_WEAPONS } from "../shared/weapons";
import { hasRefusedWord } from "../shared/wordFilter";

/** How long a room is kept when its screen is away, in milliseconds. */
export const ROOM_TIMEOUT = 5 * 60 * 1000;

/** How many rooms the server has at most: its memory is small. */
export const MAX_ROOMS = 200;
/** How many of them can be online rooms. */
export const MAX_ONLINE_ROOMS = 50;
/** How many online rooms can be created from one address at a time: one game at a time is what a player needs. */
export const MAX_ONLINE_ROOMS_PER_ADDRESS = 1;
/** How many rooms can be created from one address at a time. A home has one address, so this is for many screens, not for many phones. */
export const MAX_ROOMS_PER_ADDRESS = 5;

export const ROOM_ID_LENGTH = 8;

/** The characters of room ids and codes: no i, l, o, 0 or 1, which are easy to mix up. */
const ALPHABET = JOIN_CODE_ALPHABET;

/** How many times the usual pace a round that is hurried goes at (`fastForward`). */
export const HURRIED_PACE = 4;

export interface RoomsOptions<Member = unknown> {
  /** Browser-local matches can speed up projectile simulation and reloads after the human is out. */
  fastForward?: (field: FieldState) => boolean;
  /** How long a room is kept when its screen is away, in milliseconds. */
  roomTimeout?: number;
  /** The seed of what is random in the games, for tests. Without it each game is different. */
  seed?: number;
  /** The strongest wind of a new room, for tests that need a shot to land where it is aimed. */
  maxWind?: number;
  /** Whether everyone starts a game with a bundle of each weapon, for tests that fire them. Otherwise weapons are bought. */
  kit?: boolean;
  /**
   * The form of the land of every round that has a form (not a scanned mountain), for tests and the scenes of the
   * reference that were made on one land. Without it the form is drawn for each round with its scenery.
   */
  form?: LandForm;
  /** How long the shop is open between two rounds at most, in milliseconds. 0: there is no shop, for tests of other things. */
  shopTime?: number;
  /** How long the players of a hotseat game have to choose to play again after it, in milliseconds. */
  againTime?: number;
  /** How many rooms there can be in all, how many of them online rooms, and how many from one address. */
  maxRooms?: number;
  maxOnlineRooms?: number;
  /** How many online rooms can be created from one address. */
  maxOnlineRoomsPerAddress?: number;
  /** How long an online room waits for players in its lobby before it starts by itself or is closed, in milliseconds. */
  lobbyTime?: number;
  maxRoomsPerAddress?: number;
  /** Tells the address a member connected from, for the limit of rooms from one address. Without it there is no such limit. */
  addressOf?: (member: Member) => string | undefined;
  /** How long the host of an online room can be disconnected before another player becomes the host, in milliseconds. */
  hostGrace?: number;
  /**
   * Tells whether a member is a computer player, for Talking Tanks set to Computers. Only single player, which
   * runs these rules in the browser and drives its computer players itself, gives it: the server does not, and
   * nothing a client sends says so, so in its rooms nobody is a computer.
   */
  isComputer?: (member: Member) => boolean;
  /**
   * Sets up the field of each new round, after it has been made: the land, where the tanks stand and the wind. Only
   * the tutorial (client/tutorial) gives it, for scenes that are the same every time; the rooms of the server do not.
   */
  scene?: (field: FieldState, round: number) => void;
}

/** Money in the bank: that of a player, or with Corporate teams that of a whole team. */
interface Account {
  money: number;
  /** The interest the money has earned since the start of the game. */
  interest: number;
}

interface Player<Member> {
  id: number;
  name: string;
  /** The secret with which the device of the player returns to the player. */
  key: string;
  /** The connection of the player, null while there is none. */
  member: Member | null;
  /** When the player last said something in a speech bubble. */
  saidAt: number;
  /** Whether the host of an online room has muted the player: its speech bubbles are refused and its name hidden. */
  muted: boolean;
  /** When the tank of the player last said a line by itself as it fired (Talking Tanks). */
  talkedAt: number;
  /** Whether the player is a computer player: told by the one who runs the rules when the player joins. */
  computer: boolean;
  /** When the tank of the player can fire again. */
  reloadedAt: number;
  /** When the tank of the player last took a step with fuel. */
  movedAt: number;
  /** The order in which the players came into the room: the one with the smallest has been there the longest. */
  joined: number;
  /** How many rounds of the game the player has won. */
  wins: number;
  /** Where the money of the player is: an account of its own, or with Corporate teams the one its team shares. */
  account: Account;
  /** The money of the player in dollars, which is that of its account. It can be below zero. */
  money: number;
  /** The team of the player, from 0. It means something only with a team mode. */
  team: number;
  /** The points the player has scored in the game: the money it has earned with its shots and by surviving. */
  points: number;
  /** How many the player has of each weapon, by its id. The weapons there is no end of are not here. */
  weapons: Record<string, number>;
  /** Whether the parachutes of the player open when its tank falls (deployed), and from how much damage of a fall on. */
  parachutes: { deployed: boolean; threshold: number };
  /** The interest the money of the player has earned since the start of the game: that of its account. */
  interest: number;
  /** The id of the weapon the tank fires next. */
  weapon: string;
  /** The looks of the tank. A triple turret fires three Missiles or Baby Missiles at a time. */
  tank: TankType;
  /**
   * The player left after the game had finished: it is still among the players, so that the result
   * of the game stays as it was, until the room goes back to the lobby.
   */
  gone?: boolean;
}

interface Room<Member> {
  id: string;
  /** The secret with which the screen returns to the room. */
  hostKey: string;
  mode: RoomMode;
  phase: RoomPhase;
  settings: RoomSettings;
  /** In the order of their ids. */
  players: Player<Member>[];
  /** How many players have come into the room in all. */
  joins: number;
  /** The order in which the rooms were created. */
  created: number;
  /** The address the room was created from, if it is known. */
  creator: string | undefined;
  /** Whether the original host explicitly left after finishing a match. */
  creatorLeftFinished: boolean;
  /** In an online room: the id of the player who is the host, and whether the room is in the list of public games. */
  hostId: number | null;
  public: boolean;
  /** In the lobby of an online room: when the game starts by itself or the room is closed, and the timer that does it. */
  lobbyEndsAt: number;
  lobbyTimer: ReturnType<typeof setTimeout> | null;
  /** In an online room: passes the host on, when the host has been disconnected for too long. */
  hostTimer: ReturnType<typeof setTimeout> | null;
  /** The connection of the screen, null while there is none. */
  screen: Member | null;
  /**
   * The connections of those who watch the room without playing (issue 419). They are shown the field as the screen
   * is, and are told nothing that only a player or the host is told. They do not keep the room from being removed.
   */
  spectators: Set<Member>;
  /** The playing field, once the game has started. */
  field: FieldState | null;
  /** What is random in the round that is being played is drawn from this. */
  random: Random;
  weather: Random;
  /**
   * Whether a tank talks and what it says is drawn from this (Talking Tanks): a generator of its own, so that
   * the talk changes nothing else that is random in the round.
   */
  talk: Random;
  /** The projectiles in the air. */
  shots: Shot[];
  nextShot: number;
  /** The number of the round that is being played, from 1. 0 before the game. */
  round: number;
  /** Starts the next round, when a round has ended and its result is being shown. */
  nextRoundTimer: ReturnType<typeof setTimeout> | null;
  /** While the shop is open: the ids of the players who are ready, when it closes at the latest, and the timer that closes it. */
  ready: Set<number>;
  shopEndsAt: number;
  /** With Free Market: the market of the game that is being played, which is new for each game. Otherwise null. */
  market: Market | null;
  shopTimer: ReturnType<typeof setTimeout> | null;
  /** In the classic mode: the ids of the players in the order of their turns in this round. */
  order: number[];
  /** In the classic mode: the id of the player whose turn it is, null when it is nobody's. */
  turn: number | null;
  /** Whether the player whose turn it is has fired. The turn passes when the shot is over. */
  turnFired: boolean;
  /** When the turn is skipped if the player has not fired by then, and the timer that skips it. */
  turnEndsAt: number;
  turnTimer: ReturnType<typeof setTimeout> | null;
  /**
   * In the synchronous mode, while the players set their shots: the shot of each player who is ready, by the id
   * of the player, in the order they got ready. Null while the shots of a volley are in the air and between the
   * rounds. Its clock is that of the turn (turnEndsAt and turnTimer).
   */
  volley: Map<number, VolleyShot> | null;
  /**
   * The Auto Defense turn at the start of a round, before the first shot, null when there is none: the ids of the
   * players who own Auto Defense and act in it, those of them who are done, when it ends at the latest, and the
   * timer that ends it.
   */
  defense: { owners: number[]; done: Set<number>; endsAt: number; timer: ReturnType<typeof setTimeout> } | null;
  /** The code to join the room with. It does not change, so that it can be read aloud and typed. */
  token: string;
  /** Removes the room, when the screen has been away for too long. */
  removeTimer: ReturnType<typeof setTimeout> | null;
  /**
   * After a hotseat game has finished: the ids of the players who chose to play again, when the next game starts
   * at the latest, and the timer that starts it. Those who joined during the time (issue 264) are among those who
   * chose, and also in joined: they have no result in the game that finished. Null otherwise.
   */
  again: { chosen: Set<number>; joined: Set<number>; endsAt: number; timer: ReturnType<typeof setTimeout> } | null;
}

/** What a player who is ready in the synchronous mode fires with, as its "fire" told. */
interface VolleyShot {
  guidance?: Accessory;
  /** The id of the player whose tank the guidance steers to, or the point of the field it steers to. */
  target?: number | FieldPoint;
  contact?: boolean;
}

/** What a connection is: the screen of a room (no player), a player of it, or a spectator of it. */
interface Session<Member> {
  room: Room<Member>;
  player: Player<Member> | null;
  /** A spectator has no player either, and is not the screen: it may do nothing in the room. */
  spectator?: boolean;
}

/** The name of a player as others see it: that of a muted player is hidden (issue 417). */
const shownName = (player: { id: number; name: string; muted: boolean } | undefined) =>
  player === undefined ? "" : player.muted ? mutedName(player.id) : player.name;

function randomInt(max: number) {
  const values = new Uint32Array(1);
  const limit = 2 ** 32 - (2 ** 32 % max);
  do crypto.getRandomValues(values);
  while (values[0] >= limit);
  return values[0] % max;
}

function randomId(length: number) {
  let id = "";
  for (let i = 0; i < length; i++) id += ALPHABET[randomInt(ALPHABET.length)];
  return id;
}

const randomKey = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

/**
 * The rooms of the game: who is in them and in what role. See docs/PROTOCOL.md.
 *
 * A member is a connection. The class does not know what a connection is: it is given a function
 * that sends a message to a member and one that closes a member, so it can be tested without sockets.
 */
/** Only what is known of the settings is kept: a client may send more. */
function knownSettings(settings: RoomSettings): RoomSettings {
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
  } = settings;
  return {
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
  };
}

/** A shield goes up around a tank, in place of the one it may have had. */
function raiseShield(tank: TankState, accessory: Accessory) {
  tank.shield = accessory.strength;
  tank.shieldMax = accessory.strength;
  // What the shield does beside taking damage is that of the new one only
  delete tank.deflects;
  delete tank.repels;
  delete tank.laserproof;
  if (accessory.deflects) tank.deflects = true;
  if (accessory.repels) tank.repels = accessory.repels;
  if (accessory.laserproof) tank.laserproof = true;
}

class Rooms<Member> {
  private readonly fastForward: RoomsOptions<Member>["fastForward"];
  private readonly rooms = new Map<string, Room<Member>>();
  private readonly tokens = new Map<string, Room<Member>>();
  private readonly sessions = new Map<Member, Session<Member>>();
  /** When each address lately tried a code that was not of a room. */
  private readonly wrongCodes = new Map<string, number[]>();
  private readonly roomTimeout: number;
  private readonly seed: number | undefined;
  private readonly maxWind: number;
  private readonly kit: boolean;
  private readonly form: LandForm | undefined;
  private readonly shopTime: number;
  private readonly hostGrace: number;
  private readonly maxRooms: number;
  /** How many rooms have been created in all. */
  private created = 0;
  private readonly maxRoomsPerAddress: number;
  private readonly maxOnlineRooms: number;
  private readonly maxOnlineRoomsPerAddress: number;
  private readonly lobbyTime: number;
  private readonly againTime: number;
  private readonly addressOf: (member: Member) => string | undefined;
  private readonly isComputer: (member: Member) => boolean;
  private readonly scene: RoomsOptions<Member>["scene"];
  /**
   * Whether the rooms can have computer players: only those of single player, which tells who is one. Elsewhere
   * every tank is played by a person, who talks for itself, and the tanks do not talk by themselves (Talking Tanks).
   */
  private readonly computers: boolean;
  /** Moves the projectiles of all the rooms, while there are any in the air. */
  private ticker: ReturnType<typeof setInterval> | null = null;

  /**
   * @param send Sends a message to a member.
   * @param close Closes the connection of a member, after what was sent to it has gone.
   */
  constructor(
    private readonly send: (member: Member, message: ServerMessage) => void,
    private readonly close: (member: Member) => void,
    options: RoomsOptions<Member> = {}
  ) {
    this.fastForward = options.fastForward;
    this.roomTimeout = options.roomTimeout ?? ROOM_TIMEOUT;
    this.seed = options.seed;
    this.maxWind = options.maxWind ?? DEFAULT_MAX_WIND;
    this.kit = options.kit ?? false;
    this.form = options.form;
    this.shopTime = options.shopTime ?? SHOP_TIME;
    this.hostGrace = options.hostGrace ?? HOST_GRACE;
    this.maxRooms = options.maxRooms ?? MAX_ROOMS;
    this.maxRoomsPerAddress = options.maxRoomsPerAddress ?? MAX_ROOMS_PER_ADDRESS;
    this.maxOnlineRooms = options.maxOnlineRooms ?? MAX_ONLINE_ROOMS;
    this.maxOnlineRoomsPerAddress = options.maxOnlineRoomsPerAddress ?? MAX_ONLINE_ROOMS_PER_ADDRESS;
    this.lobbyTime = options.lobbyTime ?? LOBBY_TIME;
    this.againTime = options.againTime ?? AGAIN_TIME;
    this.addressOf = options.addressOf ?? (() => undefined);
    this.isComputer = options.isComputer ?? (() => false);
    this.scene = options.scene;
    this.computers = options.isComputer !== undefined;
  }

  /** How many rooms there are. */
  get size() {
    return this.rooms.size;
  }

  /** Handles a message of a member. Returns false if the message is not about the rooms. */
  handle(member: Member, message: ClientMessage) {
    switch (message.type) {
      case "create":
        if (message.mode === "online")
          this.createOnline(member, message.name, message.public, message.settings, message.tank);
        else this.create(member);
        return true;
      case "list":
        this.list(member);
        return true;
      case "host":
        this.host(member, message.room, message.hostKey);
        return true;
      case "join":
        this.join(member, message.token, message.name, message.tank, message.team);
        return true;
      case "team":
        this.chooseTeam(member, message.team);
        return true;
      case "resume":
        this.resume(member, message.room, message.playerKey);
        return true;
      case "rejoin":
        this.rejoin(member, message.token, message.playerKey);
        return true;
      case "watch":
        this.watch(member, message.token);
        return true;
      case "leave":
        this.leave(member);
        return true;
      case "settings":
        this.changeSettings(member, message.settings);
        return true;
      case "kick":
        this.kick(member, message.id);
        return true;
      case "mute":
        this.mute(member, message.id, message.muted);
        return true;
      case "start":
        this.start(member);
        return true;
      case "lobby":
        this.backToLobby(member);
        return true;
      case "again":
        this.chooseAgain(member);
        return true;
      case "aim":
        this.aim(member, message.angle, message.power);
        return true;
      case "weapon":
        this.chooseWeapon(member, message.weapon);
        return true;
      case "buy":
        this.buy(member, message.weapon);
        return true;
      case "sell":
        this.sell(member, message.weapon);
        return true;
      case "use":
        this.useItem(member, message.item);
        return true;
      case "lower":
        this.lowerShield(member);
        return true;
      case "done":
        this.defended(member);
        return true;
      case "parachutes":
        this.setParachutes(member, message.deployed, message.threshold);
        return true;
      case "ready":
        this.ready(member);
        return true;
      case "fire":
        this.fire(member, message.guidance, message.target, message.contact);
        return true;
      case "move":
        this.move(member, message.direction);
        return true;
      case "retreat":
        this.retreat(member);
        return true;
      case "massKill":
        this.massKill(member);
        return true;
      case "say":
        this.say(member, message.text);
        return true;
      default:
        return false;
    }
  }

  /** The connection of a member was lost. The screen or the player it was stays in the room. */
  disconnect(member: Member) {
    const session = this.sessions.get(member);
    if (!session) return;
    this.sessions.delete(member);

    const { room, player } = session;
    if (session.spectator) {
      room.spectators.delete(member);
      this.announce(room);
      return;
    }
    if (player) {
      player.member = null;
      if (room.mode === "online") {
        // The host is waited for a moment, in case it comes back; then another player becomes the host
        if (player.id === room.hostId && !room.hostTimer) {
          room.hostTimer = setTimeout(() => {
            room.hostTimer = null;
            this.passHost(room);
          }, this.hostGrace);
        }
        // An online room that nobody is connected to is kept for a while, as a hotseat room without its screen
        if (!room.removeTimer && room.players.every((candidate) => !candidate.member)) {
          room.removeTimer = setTimeout(() => this.remove(room), this.roomTimeout);
        }
      }
    } else {
      room.screen = null;
      room.removeTimer = setTimeout(() => this.remove(room), this.roomTimeout);
    }
    this.announce(room);
    // The shop does not wait for a player who is away, nor does the Auto Defense turn
    this.closeShopIfReady(room);
    this.endDefenseIfDone(room);
  }

  /** Removes all the rooms and stops their timers, when the server is closed. */
  shutdown() {
    for (const room of [...this.rooms.values()]) this.remove(room);
    this.stopTicker();
  }

  /** Whether there is room for one more room, from the address of a member. If not, the member is told so. */
  private hasRoomFor(member: Member, mode: RoomMode) {
    const address = this.addressOf(member);
    const all = [...this.rooms.values()];
    const own = address === undefined ? [] : all.filter((room) => room.creator === address);
    const fits =
      this.rooms.size < this.maxRooms &&
      own.length < this.maxRoomsPerAddress &&
      (mode !== "online" ||
        (all.filter((room) => room.mode === "online").length < this.maxOnlineRooms &&
          own.filter((room) => room.mode === "online" && !room.creatorLeftFinished).length <
            this.maxOnlineRoomsPerAddress));
    if (fits) return true;
    this.refuse(member, "busy", "create");
    return false;
  }

  /** A hotseat room, whose host is the screen that creates it. */
  private create(member: Member) {
    if (!this.hasRoomFor(member, "hotseat")) return;
    this.disconnect(member);
    const room = this.newRoom("hotseat", member);
    room.screen = member;
    this.sessions.set(member, { room, player: null });
    this.welcomeScreen(room, member);
  }

  /**
   * An online room, whose first player and host is the one who creates it. Its settings are given
   * when it is created and stay as they are, so that those who see the room can choose it by them.
   */
  private createOnline(member: Member, name: string, open: boolean, settings: RoomSettings, tank?: TankType) {
    // The name of the host is in the list of public games, for everyone to read (issue 492)
    if (open && hasRefusedWord(name)) return this.refuse(member, "bad-name", "create");
    if (!this.hasRoomFor(member, "online")) return;
    this.disconnect(member);
    const room = this.newRoom("online", member);
    room.public = open;
    room.settings = knownSettings(settings);
    const player = this.addPlayer(room, member, name, tank);
    room.hostId = player.id;
    this.openLobby(room);
    this.send(member, { type: "joined", room: room.id, id: player.id, playerKey: player.key });
    this.announce(room);
    this.sendToken(room, member);
  }

  /**
   * The lobby of an online room is open for a limited time, so that a room nobody comes to does not
   * stay in the list. When the time is out the game starts with those who are there; if they are too
   * few to play, the room is closed.
   */
  private openLobby(room: Room<Member>) {
    if (room.lobbyTimer) clearTimeout(room.lobbyTimer);
    room.lobbyEndsAt = Date.now() + this.lobbyTime;
    room.lobbyTimer = setTimeout(() => {
      room.lobbyTimer = null;
      if (room.phase !== "lobby") return;
      if (room.players.length >= MIN_PLAYERS) this.newGame(room);
      else this.remove(room);
    }, this.lobbyTime);
  }

  /** The public online rooms that can be joined: those in the lobby that are not full. */
  private list(member: Member) {
    const rooms = [...this.rooms.values()]
      .filter((room) => room.public && room.phase === "lobby" && room.players.length < room.settings.maxPlayers)
      // Those with the most players first: they are the nearest to starting. The older of two with as many is first.
      .sort((a, b) => b.players.length - a.players.length || a.created - b.created)
      .map((room) => ({
        room: room.id,
        token: room.token,
        host: shownName(room.players.find((player) => player.id === room.hostId)),
        players: room.players.length,
        settings: room.settings,
        startsIn: Math.max(0, room.lobbyEndsAt - Date.now())
      }));
    this.send(member, { type: "rooms", rooms });
  }

  private newRoom(mode: RoomMode, creator: Member) {
    let id = randomId(ROOM_ID_LENGTH);
    while (this.rooms.has(id)) id = randomId(ROOM_ID_LENGTH);

    const room: Room<Member> = {
      id,
      hostKey: randomKey(),
      mode,
      phase: "lobby",
      settings: { ...defaultSettings(), maxWind: this.maxWind },
      players: [],
      joins: 0,
      created: this.created++,
      creator: this.addressOf(creator),
      creatorLeftFinished: false,
      hostId: null,
      public: false,
      hostTimer: null,
      lobbyEndsAt: 0,
      lobbyTimer: null,
      screen: null,
      spectators: new Set(),
      field: null,
      random: Math.random,
      weather: Math.random,
      talk: Math.random,
      shots: [],
      nextShot: 1,
      round: 0,
      nextRoundTimer: null,
      order: [],
      turn: null,
      turnFired: false,
      turnEndsAt: 0,
      turnTimer: null,
      volley: null,
      defense: null,
      token: this.newToken(),
      removeTimer: null,
      ready: new Set(),
      market: null,
      shopEndsAt: 0,
      shopTimer: null,
      again: null
    };
    this.rooms.set(id, room);
    this.tokens.set(room.token, room);
    return room;
  }

  private host(member: Member, id: string, hostKey: string) {
    const room = this.rooms.get(id);
    if (!room) return this.refuse(member, "no-room", "host");
    if (room.hostKey !== hostKey) return this.refuse(member, "no-session", "host");

    if (room.screen !== member) {
      this.disconnect(member);
      if (room.screen) this.replace(room.screen);
      if (room.removeTimer) clearTimeout(room.removeTimer);
      room.removeTimer = null;
      room.screen = member;
      this.sessions.set(member, { room, player: null });
    }
    this.welcomeScreen(room, member);
  }

  /**
   * The room of a code, or undefined after telling the member why there is none. An address that has
   * lately tried too many codes that were not of a room is not told, so that rooms are not found by trying.
   */
  private roomOfCode(member: Member, code: string, re: "join" | "rejoin" | "watch") {
    const address = this.addressOf(member);
    // Without an address (a game in the browser alone) nothing is counted
    const since = Date.now() - WRONG_CODES_PERIOD;
    const wrong = address === undefined ? [] : (this.wrongCodes.get(address) ?? []).filter((at) => at > since);
    if (wrong.length >= MAX_WRONG_CODES) {
      this.refuse(member, "too-many-codes", re);
      return undefined;
    }
    const room = this.tokens.get(code.toLowerCase());
    if (room) return room;
    if (address !== undefined) {
      // The old tries of other addresses are forgotten here too, so that the map does not grow
      for (const [other, times] of this.wrongCodes) if (!times.some((at) => at > since)) this.wrongCodes.delete(other);
      this.wrongCodes.set(address, [...wrong, Date.now()]);
    }
    this.refuse(member, "bad-token", re);
    return undefined;
  }

  private join(member: Member, token: string, name: string, tank?: TankType, team?: number) {
    const room = this.roomOfCode(member, token, "join");
    if (!room) return;
    // Nobody new comes in once the game has started: not during a round, and not in the shop between two. After a
    // hotseat game, new players can join the next one while its players choose to play again (issue 264)
    const again = room.phase === "finished" ? room.again : null;
    if (room.phase !== "lobby" && !again) return this.refuse(member, "wrong-phase", "join");
    if (this.places(room) >= room.settings.maxPlayers) return this.refuse(member, "room-full", "join");
    // Anyone can come into a public game, so its names are filtered (issue 492). A private room, a hotseat game and
    // single player are among people who know each other, and are not
    if (room.public && hasRefusedWord(name)) return this.refuse(member, "bad-name", "join");
    this.disconnect(member);

    const player = this.addPlayer(room, member, name, tank, team);
    this.send(member, { type: "joined", room: room.id, id: player.id, playerKey: player.key });
    if (again) {
      // One who joins now has chosen to play the next game, and starts it as everyone else does: the countdown goes
      // on as it was, and the game starts at once if everyone else has chosen too
      again.chosen.add(player.id);
      again.joined.add(player.id);
      if (!this.playAgainIfAllChose(room)) this.announce(room);
      return;
    }
    if (room.mode === "online") this.sendToken(room, member);
    this.startIfFull(room);
    this.announce(room);
    this.sendField(room);
  }

  /**
   * How many places of the room are taken: by its players, but not by those who left a finished game, who are kept
   * only for its result.
   */
  private places(room: Room<Member>) {
    return room.players.filter((player) => !player.gone).length;
  }

  /** Makes a member a new player of a room. */
  private addPlayer(room: Room<Member>, member: Member, name: string, tank: TankType = DEFAULT_TANK, wanted?: number) {
    // One who does not choose evens out the teams. One who does gets its team while the team has less than
    // half of the places of the room: so the teams can still be even when the room is full
    const half = Math.ceil(room.settings.maxPlayers / 2);
    const team =
      wanted !== undefined && room.players.filter((player) => player.team === wanted).length < half
        ? wanted
        : wanted === undefined
          ? smallerTeam(room.players)
          : 1 - wanted;
    // The lowest free number, so that the colours of those who left are used again
    let id = 0;
    while (room.players.some((player) => player.id === id)) id += 1;

    const player: Player<Member> = {
      id,
      name: this.uniqueName(room, name),
      key: randomKey(),
      member,
      saidAt: -Infinity,
      muted: false,
      talkedAt: -Infinity,
      computer: this.isComputer(member),
      reloadedAt: 0,
      movedAt: 0,
      joined: room.joins++,
      wins: 0,
      // The money and its interest are those of the account, which a team may share
      account: { money: 0, interest: 0 },
      get money() {
        return this.account.money;
      },
      set money(money: number) {
        this.account.money = money;
      },
      get interest() {
        return this.account.interest;
      },
      set interest(interest: number) {
        this.account.interest = interest;
      },
      team,
      points: 0,
      parachutes: { deployed: true, threshold: PARACHUTE_THRESHOLD },
      weapons: {},
      weapon: DEFAULT_WEAPON,
      tank
    };
    room.players.push(player);
    room.players.sort((a, b) => a.id - b.id);
    this.sessions.set(member, { room, player });
    return player;
  }

  private resume(member: Member, id: string, playerKey: string) {
    const room = this.rooms.get(id);
    if (!room) return this.refuse(member, "no-room", "resume");
    const player = room.players.find((candidate) => candidate.key === playerKey && !candidate.gone);
    if (!player) return this.refuse(member, "no-session", "resume");
    this.returnPlayer(member, room, player);
  }

  private rejoin(member: Member, token: string, playerKey: string) {
    const room = this.roomOfCode(member, token, "rejoin");
    if (!room) return;
    const player = room.players.find((candidate) => candidate.key === playerKey && !candidate.gone);
    if (!player) return this.refuse(member, "no-session", "rejoin");
    this.returnPlayer(member, room, player);
  }

  /** Gives a player of a room, whose key a member has shown, to the member, and tells it what it needs. */
  private returnPlayer(member: Member, room: Room<Member>, player: Player<Member>) {
    if (player.member !== member) {
      this.disconnect(member);
      if (player.member) this.replace(player.member);
      player.member = member;
      this.sessions.set(member, { room, player });
      // Someone is in the room again, and a host that came back in time stays the host
      if (room.mode === "online") {
        if (room.removeTimer) clearTimeout(room.removeTimer);
        room.removeTimer = null;
        if (player.id === room.hostId && room.hostTimer) {
          clearTimeout(room.hostTimer);
          room.hostTimer = null;
        }
      }
    }
    this.send(member, { type: "joined", room: room.id, id: player.id, playerKey: player.key });
    this.announce(room);
    if (room.mode === "online") {
      // An online player shows the field itself: it gets the link of the room and the field as it is now
      this.sendToken(room, member);
      if (room.field) this.send(member, { type: "field", field: room.field });
    }
    this.sendOwnAim(room, player);
    if (room.phase !== "lobby") this.sendWeapons(player);
  }

  /**
   * A member watches the room of a code (issue 419), in any phase and in a room of either mode: knowing the code
   * already lets anyone join the room before its game, so watching with it shows nothing that the room keeps from
   * those who have the code, and a private room stays out of the list. A spectator takes no place of a player and
   * cannot be the host. It is sent what the screen of a hotseat room is, but not the code, the keys or what only a
   * player is told (its weapons, its energy, how long it reloads).
   */
  private watch(member: Member, token: string) {
    const room = this.roomOfCode(member, token, "watch");
    if (!room) return;
    if (!room.spectators.has(member)) {
      if (room.spectators.size >= MAX_SPECTATORS) return this.refuse(member, "room-full", "watch");
      // A connection has one role: one that was a player or a screen somewhere stops being it here
      this.disconnect(member);
      room.spectators.add(member);
      this.sessions.set(member, { room, player: null, spectator: true });
    }
    this.send(member, { type: "watching", room: room.id });
    // Everyone is told that one more watches; the spectator gets the state with it
    this.announce(room);
    if (room.field) this.send(member, { type: "field", field: room.field });
  }

  private leave(member: Member) {
    const session = this.sessions.get(member);
    if (session?.spectator) {
      // A spectator only stops watching: there is no answer, as for a player
      this.disconnect(member);
      return;
    }
    if (!session?.player) return this.refuse(member, "not-allowed", "leave");

    this.sessions.delete(member);
    this.removePlayer(session.room, session.player);
  }

  /**
   * The host of an online room has gone, or has been disconnected for too long: the player who has
   * been in the room the longest becomes the host, one who is connected if there is one.
   */
  private passHost(room: Room<Member>) {
    const old = room.players.find((player) => player.id === room.hostId);
    if (old?.member) return;
    const others = room.players.filter((player) => player !== old && !player.gone).sort((a, b) => a.joined - b.joined);
    const next = others.find((player) => player.member) ?? (old ? null : others[0]);
    if (!next) return;
    room.hostId = next.id;
    this.announce(room);
  }

  private changeSettings(member: Member, settings: RoomSettings) {
    const room = this.roomOfHost(member, "settings");
    if (!room) return;
    if (room.phase !== "lobby") return this.refuse(member, "wrong-phase", "settings");
    // The settings of an online room were given when it was created, and others may have chosen it by them
    if (room.mode === "online") return this.refuse(member, "not-allowed", "settings");
    if (settings.maxPlayers < room.players.length) return this.refuse(member, "not-allowed", "settings");

    room.settings = knownSettings(settings);
    this.startIfFull(room);
    this.announce(room);
    this.sendField(room);
  }

  /** A player chooses its team, while the game has not started. */
  private chooseTeam(member: Member, team: number) {
    const session = this.sessions.get(member);
    if (!session?.player) return this.refuse(member, "not-allowed", "team");
    const { room, player } = session;
    if (room.phase !== "lobby") return this.refuse(member, "wrong-phase", "team");
    // The teams stay even: as many players in both, or one more in one of them
    if (!mayChangeTeam(room.players, player.team, team)) return this.refuse(member, "not-allowed", "team");
    player.team = team;
    this.announce(room);
  }

  /** The team mode the game of a room is played in: none while its players are all of one team. */
  private teams(room: Room<Member>) {
    return teamsInPlay(room.settings.teams, room.players);
  }

  /** The team of each player of a room, by its id. */
  private teamsOf(room: Room<Member>): Record<number, number> {
    return Object.fromEntries(room.players.map((player) => [player.id, player.team]));
  }

  private kick(member: Member, id: number) {
    const room = this.roomOfHost(member, "kick");
    if (!room) return;
    const player = room.players.find((candidate) => candidate.id === id);
    // The host of an online room leaves as anyone does, with "leave"
    if (!player || player.member === member) return this.refuse(member, "not-allowed", "kick");

    if (player.member) {
      this.sessions.delete(player.member);
      // Tells the controller that it is not a player of the room any more
      this.send(player.member, { type: "error", code: "no-session" });
    }
    this.removePlayer(room, player);
  }

  /**
   * The host of an online room mutes a player for everyone, or unmutes it (issue 417). Not in hotseat, where the
   * players are in one room together. It touches nothing of the game: only what the player says and its name.
   */
  private mute(member: Member, id: number, muted: boolean) {
    const room = this.roomOfHost(member, "mute");
    if (!room) return;
    if (room.mode !== "online") return this.refuse(member, "not-allowed", "mute");
    const player = room.players.find((candidate) => candidate.id === id && !candidate.gone);
    // The host does not mute itself
    if (!player || player.member === member) return this.refuse(member, "not-allowed", "mute");
    if (player.muted === muted) return;
    player.muted = muted;
    this.announce(room);
  }

  private start(member: Member) {
    const room = this.roomOfHost(member, "start");
    if (!room) return;
    if (room.phase !== "lobby") return this.refuse(member, "wrong-phase", "start");
    if (room.players.length < MIN_PLAYERS) return this.refuse(member, "not-allowed", "start");

    this.newGame(room);
  }

  /** After a game has finished: back to the lobby, where a new game can be started and new players can join. */
  private backToLobby(member: Member) {
    const room = this.roomOfHost(member, "lobby");
    if (!room) return;
    if (room.phase !== "finished") return this.refuse(member, "wrong-phase", "lobby");

    // Everyone who is still in the room goes to the lobby, whether they chose to play again or not
    room.players = room.players.filter((player) => !player.gone);
    this.toLobby(room);
  }

  /**
   * A finished game is cleared away: the room is in the lobby with its players, as before the first game. Those who
   * are not to be in the room any more have been taken from its players first.
   */
  private toLobby(room: Room<Member>) {
    this.stopAgain(room);
    room.phase = "lobby";
    room.field = null;
    room.round = 0;
    room.shots = [];
    room.nextShot = 1;
    room.ready.clear();
    // The market is that of one game
    room.market = null;
    room.shopEndsAt = 0;
    room.order = [];
    this.setTurn(room, null);
    this.resetPlayers(room);
    if (room.mode === "online") this.openLobby(room);
    this.announce(room);
    this.startIfFull(room);
  }

  /**
   * A hotseat game has finished: its players have a while to choose to play again (issue 263). The screen, the TV it
   * may be cast to and the phones all count down the same time, which is the server's.
   */
  private startAgain(room: Room<Member>) {
    this.stopAgain(room);
    const endsAt = Date.now() + this.againTime;
    room.again = {
      chosen: new Set(),
      joined: new Set(),
      endsAt,
      timer: setTimeout(() => this.playAgain(room), this.againTime)
    };
  }

  private stopAgain(room: Room<Member>) {
    if (room.again) clearTimeout(room.again.timer);
    room.again = null;
  }

  /** A player chooses to play the next game. It starts at once when everyone who is still in the room has chosen. */
  private chooseAgain(member: Member) {
    const session = this.sessions.get(member);
    if (!session?.player) return this.refuse(member, "not-allowed", "again");
    const { room, player } = session;
    if (room.phase !== "finished" || !room.again || player.gone) return this.refuse(member, "wrong-phase", "again");
    room.again.chosen.add(player.id);
    if (!this.playAgainIfAllChose(room)) this.announce(room);
  }

  private playAgainIfAllChose(room: Room<Member>) {
    if (!room.again) return false;
    const chosen = room.again.chosen;
    const left = room.players.filter((player) => !player.gone);
    if (left.length === 0 || !left.every((player) => chosen.has(player.id))) return false;
    this.playAgain(room);
    return true;
  }

  /**
   * The time to choose is out, or everyone has chosen: the next game starts with those who chose, fresh, with the
   * settings of the last. The others are taken from the room and told so. With fewer than two the room goes back to
   * its lobby, where more can join.
   */
  private playAgain(room: Room<Member>) {
    if (!room.again) return;
    const chosen = room.again.chosen;
    this.stopAgain(room);
    for (const player of room.players) {
      if (player.gone || chosen.has(player.id) || !player.member) continue;
      this.sessions.delete(player.member);
      this.send(player.member, { type: "error", code: "left-out" });
    }
    room.players = room.players.filter((player) => !player.gone && chosen.has(player.id));
    this.toLobby(room);
    if (room.phase === "lobby" && room.players.length >= MIN_PLAYERS) this.newGame(room);
  }

  private aim(member: Member, angle: number | undefined, power: number | undefined) {
    const session = this.sessions.get(member);
    if (!session?.player) return this.refuse(member, "not-allowed", "aim");
    const { room, player } = session;
    const tank = room.phase === "playing" && room.field?.tanks.find((candidate) => candidate.id === player.id);
    if (!tank) return this.refuse(member, "wrong-phase", "aim");
    if (tank.energy <= 0) return this.refuse(member, "destroyed", "aim");
    // In the synchronous mode a shot that is set stays as it is
    if (room.volley?.has(player.id)) return this.refuse(member, "not-your-turn", "aim");

    if (angle !== undefined) tank.angle = angle;
    // A tank cannot fire harder than its energy allows
    if (power !== undefined) tank.power = Math.min(power, tank.energy * 10);
    // Not back to the controller: it already shows what the player did
    this.show(room, { type: "aim", id: tank.id, angle: tank.angle, power: tank.power }, member);
  }

  /** Whether a player has a weapon to fire: at least one of it, or there is no end of it. */
  private hasWeapon(player: Player<Member>, id: string) {
    const weapon = findWeapon(id);
    return weapon !== undefined && (!Number.isFinite(weapon.bundle) || player.weapons[id] > 0);
  }

  private sendWeapons(player: Player<Member>) {
    if (player.member) {
      this.send(player.member, {
        type: "weapons",
        selected: player.weapon,
        counts: player.weapons,
        parachutes: player.parachutes
      });
    }
  }

  private chooseWeapon(member: Member, id: string) {
    const session = this.sessions.get(member);
    if (!session?.player) return this.refuse(member, "not-allowed", "weapon");
    const { room, player } = session;
    if (room.phase !== "playing") return this.refuse(member, "wrong-phase", "weapon");
    // In the synchronous mode a shot that is set stays as it is
    if (room.volley?.has(player.id)) this.refuse(member, "not-your-turn", "weapon");
    else if (this.hasWeapon(player, id)) player.weapon = id;
    else this.refuse(member, "no-weapon", "weapon");
    // Also after a refusal: the controller shows what the tank really has
    this.sendWeapons(player);
  }

  /** Takes the weapon a tank fires from what the player has. When it was the last one, the tank goes back to the Baby Missile. */
  private useWeapon(player: Player<Member>) {
    const weapon = findWeapon(player.weapon) ?? findWeapon(DEFAULT_WEAPON)!;
    if (Number.isFinite(weapon.bundle)) {
      player.weapons[weapon.id] -= 1;
      if (player.weapons[weapon.id] <= 0) {
        delete player.weapons[weapon.id];
        player.weapon = DEFAULT_WEAPON;
      }
    }
    this.sendWeapons(player);
    return weapon;
  }

  /**
   * A tank fires the weapon its player has chosen: the weapon is used up, and so are the batteries
   * that an energy weapon takes. The power of the shot chooses how many of them. A guidance system
   * steers the shot, and is used up, when it can steer the weapon: otherwise it stays, as in the original.
   */
  private launch(
    room: Room<Member>,
    player: Player<Member>,
    tank: TankState,
    guidance?: Accessory,
    target?: TankState | FieldPoint,
    contact?: boolean
  ) {
    const chosen = findWeapon(player.weapon);
    let batteries = 0;
    if (chosen?.kind === "plasma" || chosen?.kind === "laser") {
      batteries = batteriesFor(tank.power, player.weapons.battery ?? 0);
      if (batteries > 0) {
        player.weapons.battery -= batteries;
        if (player.weapons.battery <= 0) delete player.weapons.battery;
      }
    }
    const weapon = this.useWeapon(player);
    const guided = guidance?.guidance && canGuide(weapon) ? guidance.guidance : undefined;
    if (guidance && guided) {
      player.weapons[guidance.id] -= 1;
      if (player.weapons[guidance.id] <= 0) delete player.weapons[guidance.id];
      this.sendWeapons(player);
    }
    if (guided === "ballistic" && target) {
      // Ballistic Guidance chooses the power, which everyone sees, the player too
      const power = ballisticPower(room.field!, tank, target);
      if (power !== null) {
        tank.power = power;
        const aim: ServerMessage = { type: "aim", id: tank.id, angle: tank.angle, power };
        this.show(room, aim, player.member ?? undefined);
        if (player.member) this.send(player.member, aim);
      }
    }
    const guide: Guide | undefined =
      guided && guided !== "ballistic"
        ? { kind: guided, ...(!target ? {} : "energy" in target ? { target: target.id } : { point: target }) }
        : undefined;
    const shot = launch(tank, room.nextShot++, weapon.id, batteries);
    // A Contact Trigger is used up only by a shot that would burrow: one covers all of its projectiles
    const triggered = contact === true && burrows(room.field!, shot, weapon);
    if (triggered) {
      player.weapons["contact-trigger"] -= 1;
      if (player.weapons["contact-trigger"] <= 0) delete player.weapons["contact-trigger"];
      this.sendWeapons(player);
    }
    const fired = (shot: Shot): Shot => ({
      ...shot,
      ...(guide ? { guide } : {}),
      ...(triggered ? { contact: true } : {})
    });
    room.shots.push(fired(shot));
    // A triple turret fires two more of a missile, each from the tip of its own turret, turned a little to each side,
    // for the one it uses up
    if (player.tank === "triple" && TRIPLE_WEAPONS.includes(weapon.id)) {
      for (const barrel of SIDE_BARRELS) room.shots.push(fired(launch(tank, room.nextShot++, weapon.id, 0, barrel)));
    }
    return weapon;
  }

  private fire(member: Member, guidanceId?: string, targetAt?: number | FieldPoint, contact?: boolean) {
    const session = this.sessions.get(member);
    if (!session?.player) return this.refuse(member, "not-allowed", "fire");
    const { room, player } = session;
    const tank = room.phase === "playing" && room.field?.tanks.find((candidate) => candidate.id === player.id);
    if (!tank) return this.refuse(member, "wrong-phase", "fire");
    if (tank.energy <= 0) return this.refuse(member, "destroyed", "fire");
    // A guidance system the player has, and the target it needs: the tank of another player that is still there,
    // or a point of the field
    const guidance = guidanceId === undefined ? undefined : findAccessory(guidanceId);
    if (guidanceId !== undefined && (guidance?.kind !== "guidance" || !(player.weapons[guidanceId] > 0))) {
      return this.refuse(member, "no-weapon", "fire");
    }
    const { width, height } = room.field!;
    const target: TankState | FieldPoint | undefined =
      !guidance || !isTargeted(guidance)
        ? undefined
        : typeof targetAt === "object"
          ? targetAt.x >= 0 && targetAt.x <= width && targetAt.y >= 0 && targetAt.y <= height
            ? { x: targetAt.x, y: targetAt.y }
            : undefined
          : room.field!.tanks.find(
              (candidate) => candidate.id === targetAt && candidate.id !== player.id && candidate.energy > 0
            );
    if (guidance && isTargeted(guidance) && !target) return this.refuse(member, "not-allowed", "fire");
    if (contact && !(player.weapons["contact-trigger"] > 0)) return this.refuse(member, "no-weapon", "fire");
    // Nobody fires while the result of a round is shown
    if (room.nextRoundTimer) return this.refuse(member, "wrong-phase", "fire");
    // Nor before the shields of the Auto Defense turn are up, in any mode
    if (room.defense) return this.refuse(member, "not-your-turn", "fire");
    if (room.settings.turns === "classic") {
      // One shot on one's own turn. The turn passes when the shot is over, not by the clock any more.
      if (room.turn !== player.id || room.turnFired) return this.refuse(member, "not-your-turn", "fire");
      room.turnFired = true;
      room.turnEndsAt = Date.now();
      if (room.turnTimer) clearTimeout(room.turnTimer);
      room.turnTimer = null;
      this.launch(room, player, tank, guidance, target, contact);
      this.talk(room, player, FIRE_LINES);
      this.announce(room);
    } else if (room.settings.turns === "synchronous") {
      // The shot is set: it goes off with those of the others, when everyone who is left is ready
      if (!room.volley || room.volley.has(player.id)) return this.refuse(member, "not-your-turn", "fire");
      room.volley.set(player.id, {
        ...(guidance ? { guidance } : {}),
        ...(target ? { target: "energy" in target ? target.id : target } : {}),
        ...(contact ? { contact } : {})
      });
      this.announce(room);
      this.fireVolleyIfReady(room);
      return;
    } else {
      if (Date.now() < player.reloadedAt) return this.refuse(member, "reloading", "fire");
      // The bigger the weapon, the longer the tank reloads after it
      const weapon = this.launch(room, player, tank, guidance, target, contact);
      const time = (weapon.reload * 1000) / this.speed(room.field);
      player.reloadedAt = Date.now() + time;
      this.send(member, { type: "reload", time });
      this.talk(room, player, FIRE_LINES);
    }
    this.startTicker();
  }

  /**
   * Whether a player may now do what is done on one's own turn in the classic mode (use an accessory, move,
   * retreat): there on its own turn before it has fired, in the synchronous mode while the shots are set and
   * before it is ready, in the live mode at any time.
   */
  private mayAct(room: Room<Member>, player: Player<Member>) {
    // In the Auto Defense turn nobody does what is done on a turn: its owners only put up their defences
    if (room.defense) return false;
    if (room.settings.turns === "classic") return room.turn === player.id && !room.turnFired;
    if (room.settings.turns === "synchronous") return room.volley !== null && !room.volley.has(player.id);
    return true;
  }

  /**
   * Whether a player may now use its defences (a shield, a battery, the parachutes) in the Auto Defense turn: an
   * owner of Auto Defense who is not done yet.
   */
  private mayDefend(room: Room<Member>, player: Player<Member>) {
    return room.defense !== null && room.defense.owners.includes(player.id) && !room.defense.done.has(player.id);
  }

  /**
   * A tank takes a step to the left or to the right with its fuel: in the classic mode on its own turn
   * before it fires, in the synchronous mode before it is ready, in the live mode at any time. A step that
   * the ground does not let it take costs nothing and is not refused: the player may hold the button
   * against a wall. A tank that slips falls, and the fall hurts it as a fall with the ground does.
   */
  private move(member: Member, direction: -1 | 1) {
    const session = this.sessions.get(member);
    if (!session?.player) return this.refuse(member, "not-allowed", "move");
    const { room, player } = session;
    const tank = room.phase === "playing" && room.field?.tanks.find((candidate) => candidate.id === player.id);
    if (!tank || room.nextRoundTimer) return this.refuse(member, "wrong-phase", "move");
    if (tank.energy <= 0) return this.refuse(member, "destroyed", "move");
    if (!canMove(player.tank)) return this.refuse(member, "not-allowed", "move");
    if (!this.mayAct(room, player)) {
      return this.refuse(member, "not-your-turn", "move");
    }
    // A held button sends steps as fast as the tank takes them: those that come sooner are dropped
    const now = Date.now();
    if (now - player.movedAt < MOVE_INTERVAL) return;
    const step = planMove(room.field!, tank, direction);
    if (!step) return;
    const fuel = player.weapons.fuel ?? 0;
    if (fuel < step.cost) return this.refuse(member, "no-weapon", "move");
    player.movedAt = now;

    player.weapons.fuel = fuel - step.cost;
    if (player.weapons.fuel <= 0) delete player.weapons.fuel;
    const { hurt, parachute } = applyMove(tank, step, this.parachutesOf(player), player.parachutes.threshold);
    if (parachute) {
      player.weapons.parachute -= 1;
      if (player.weapons.parachute <= 0) delete player.weapons.parachute;
    }
    this.sendWeapons(player);
    if (hurt > 0 || parachute) this.send(member, { type: "energy", energy: tank.energy, shield: tank.shield });
    this.show(room, {
      type: "terrain",
      changes: [],
      tanks: room.field!.tanks,
      ...(parachute ? { parachutes: [player.id] } : {})
    });
    if (tank.energy <= 0) {
      this.talk(room, player, DEATH_LINES);
      // It explodes a moment later, as a tank that a shot destroyed does
      room.shots.push(deathShot(tank, player.id, room.nextShot++));
      this.startTicker();
      // A tank that fell to pieces on its own turn has no turn left
      this.endRoundIfOver(room);
      if (room.turn === player.id && !room.nextRoundTimer) this.passTurn(room);
      // In the synchronous mode the others may all be ready already
      this.fireVolleyIfReady(room);
    }
  }

  /**
   * A tank is out of the round without anyone having shot it: it has no energy or shield left, and it blows
   * up a moment later as a tank that was destroyed does. What that explosion does is in its own name.
   */
  private destroy(room: Room<Member>, tank: TankState) {
    tank.energy = 0;
    tank.power = 0;
    tank.shield = 0;
    const player = room.players.find(({ id }) => id === tank.id);
    if (player?.member) this.send(player.member, { type: "energy", energy: 0, shield: 0 });
    room.shots.push(deathShot(tank, tank.id, room.nextShot++));
  }

  /**
   * A player retreats from the round, as in the original: the tank is gone and blows up behind the player.
   * Nobody is paid for it, and it does not cost what destroying one's own tank does. In the classic mode it is
   * done on the player's own turn before the shot, as everything else a player does there.
   */
  private retreat(member: Member) {
    const session = this.sessions.get(member);
    if (!session?.player) return this.refuse(member, "not-allowed", "retreat");
    const { room, player } = session;
    const tank = room.phase === "playing" && room.field?.tanks.find((candidate) => candidate.id === player.id);
    if (!tank || room.nextRoundTimer) return this.refuse(member, "wrong-phase", "retreat");
    if (tank.energy <= 0) return this.refuse(member, "destroyed", "retreat");
    if (!this.mayAct(room, player)) {
      return this.refuse(member, "not-your-turn", "retreat");
    }
    this.destroy(room, tank);
    this.show(room, { type: "terrain", changes: [], tanks: room.field!.tanks });
    this.startTicker();
    if (room.turn === player.id) this.passTurn(room);
    else this.announce(room);
    // In the synchronous mode the others may all be ready already
    this.fireVolleyIfReady(room);
  }

  /**
   * The host ends the round with a Mass Kill, as in the original: every tank that is left is destroyed, and
   * they share evenly what the last one left would have got for surviving. Nobody wins the round.
   */
  private massKill(member: Member) {
    const room = this.roomOfHost(member, "massKill");
    if (!room) return;
    const left =
      room.phase === "playing" && !room.nextRoundTimer && room.field?.tanks.filter((tank) => tank.energy > 0);
    if (!left || left.length === 0) return this.refuse(member, "wrong-phase", "massKill");
    const share = Math.floor(survivalReward(room.settings.scoring, room.field!.tanks.length) / left.length);
    for (const tank of left) {
      const player = room.players.find(({ id }) => id === tank.id);
      if (player) this.pay(player, share);
      this.destroy(room, tank);
    }
    this.setTurn(room, null);
    room.volley = null;
    this.stopDefense(room);
    this.show(room, { type: "terrain", changes: [], tanks: room.field!.tanks });
    this.announce(room);
    this.startTicker();
  }

  /**
   * A round is over when at most one tank is left, or with Standard and Corporate teams when those left are
   * all of one team, and nothing is in the air any more. Its result is told to everyone and shown for a
   * while, and then the next round starts.
   */
  private endRoundIfOver(room: Room<Member>) {
    if (!room.field || room.nextRoundTimer || room.shots.length > 0) return;
    const left = room.field.tanks.filter((tank) => tank.energy > 0);
    const mode = this.teams(room);
    const teams = this.teamsOf(room);
    const alive = left.map((tank) => tank.id);
    if (!isRoundOver(mode, teams, alive)) return;

    this.setTurn(room, null);
    room.volley = null;
    this.stopDefense(room);
    const reward = survivalReward(room.settings.scoring, room.field.tanks.length);
    const winner = left.length === 1 ? room.players.find((player) => player.id === left[0].id) : undefined;
    // With Standard and Corporate teams a team wins the round: each of its players has won it, and its tanks
    // that are left share what the last one left gets. In a Vicious game only the last tank wins.
    const team = left.length > 0 && (mode === "standard" || mode === "corporate") ? teams[left[0].id] : undefined;
    if (team !== undefined) {
      for (const player of room.players) if (player.team === team) player.wins += 1;
      const share = Math.floor(reward / left.length);
      for (const tank of left) {
        const survivor = room.players.find((player) => player.id === tank.id);
        if (survivor) this.pay(survivor, share);
      }
    } else if (winner) {
      winner.wins += 1;
      this.pay(winner, reward);
    }
    const message: ServerMessage = {
      type: "roundOver",
      round: room.round,
      winner: winner?.id ?? null,
      ...(team === undefined ? {} : { team })
    };
    for (const member of this.everyone(room)) this.send(member, message);
    // The wins and the money of the players are in the state of the room
    this.announce(room);

    room.nextRoundTimer = setTimeout(() => {
      room.nextRoundTimer = null;
      // After the last round the game is finished: the final results stay on the screen
      if (room.round >= room.settings.rounds) {
        room.phase = "finished";
        // In a hotseat game the players choose on their phones whether to play again. An online room goes back to
        // its lobby by its host, as single player does by its own page
        if (room.mode === "hotseat") this.startAgain(room);
        this.announce(room);
        return;
      }
      // Money that was not spent earns interest between the rounds
      // Once for each account: with Corporate teams a team has one
      for (const account of new Set(room.players.map((player) => player.account))) {
        const money = withInterest(account.money, room.settings.interest);
        account.interest += money - account.money;
        account.money = money;
      }
      // With Free Market the prices move by what was bought and sold before the round
      if (room.market) moveMarket(room.market, ITEMS, room.players.length);
      this.nextRound(room);
    }, ROUND_PAUSE);
  }

  /** Points that a player scores, or loses, are money. */
  private pay(player: Player<Member>, amount: number) {
    player.money += amount;
    player.points += amount;
  }

  /** A new game starts: everyone gets the money of the start, and no weapons but the one everyone always has. */
  private newGame(room: Room<Member>) {
    if (room.lobbyTimer) clearTimeout(room.lobbyTimer);
    room.lobbyTimer = null;
    // Players may have left the lobby, or chosen their teams before the room was full: the teams are made even
    for (const player of movedToEven(room.players)) player.team = 1 - player.team;
    this.resetPlayers(room);
    // Each game has a market of its own: nothing of it is kept for the next
    room.market = room.settings.freeMarket ? newMarket() : null;
    this.nextRound(room);
  }

  private resetPlayers(room: Room<Member>) {
    // With Corporate teams a team has one account, which starts with the money of all of its players
    const corporate = this.teams(room) === "corporate";
    const shared = new Map<number, Account>();
    for (const player of room.players) {
      player.account = (corporate && shared.get(player.team)) || { money: 0, interest: 0 };
      shared.set(player.team, player.account);
      player.wins = 0;
      player.points = 0;
      player.reloadedAt = 0;
      player.saidAt = -Infinity;
      player.talkedAt = -Infinity;
      player.money += room.settings.cash;
      player.weapons = this.kit ? starterKit() : {};
      player.parachutes = { deployed: true, threshold: PARACHUTE_THRESHOLD };
      player.weapon = DEFAULT_WEAPON;
    }
  }

  /** Before each round the shop opens, if anyone has the money to buy anything. Otherwise the round starts at once. */
  private nextRound(room: Room<Member>) {
    const prices = ITEMS.filter((item) => isForSale(item, room.settings.armsLevel)).map((item) =>
      room.market ? marketPrice(room.market, item) : item.price
    );
    const cheapest = Math.min(...prices);
    if (this.shopTime > 0 && room.players.some((player) => player.money >= cheapest)) {
      room.phase = "shop";
      room.ready = new Set();
      room.shopEndsAt = Date.now() + this.shopTime;
      room.shopTimer = setTimeout(() => this.closeShop(room), this.shopTime);
      for (const player of room.players) this.sendWeapons(player);
      this.announce(room);
    } else {
      this.closeShop(room);
    }
  }

  /** The shop closes and the next round starts. */
  private closeShop(room: Room<Member>) {
    if (room.shopTimer) clearTimeout(room.shopTimer);
    room.shopTimer = null;
    this.begin(room);
    this.announce(room);
    this.sendField(room);
    // Lightning may strike before the first turn: after the Auto Defense turn, if there is one
    if (!room.defense) this.lightning(room);
  }

  /** What an item costs in the shop of a room now: Auto Defense by the rounds that are left, the rest by the market, if there is one. */
  private priceNow(room: Room<Member>, item: Item) {
    if (room.market && isOnMarket(item)) return marketPrice(room.market, item);
    return priceNow(item, room.settings.rounds - room.round, room.settings.interest);
  }

  /** The shop closes when every player who is connected is ready. */
  private closeShopIfReady(room: Room<Member>) {
    if (room.phase !== "shop") return;
    const present = room.players.filter((player) => player.member);
    if (present.length > 0 && present.every((player) => room.ready.has(player.id))) this.closeShop(room);
  }

  private buy(member: Member, id: string) {
    const session = this.sessions.get(member);
    if (!session?.player) return this.refuse(member, "not-allowed", "buy");
    const { room, player } = session;
    if (room.phase !== "shop") return this.refuse(member, "wrong-phase", "buy");
    const weapon = findItem(id);
    if (!weapon || !isForSale(weapon, room.settings.armsLevel)) return this.refuse(member, "no-weapon", "buy");
    // A fixed emplacement has no wheels or treads to use fuel with
    if (id === "fuel" && !canMove(player.tank)) return this.refuse(member, "not-allowed", "buy");
    // A bundle that does not fit under the most a player can have is sold in part, for more per item
    const owned = player.weapons[id] ?? 0;
    const offer = buyOffer(weapon, owned, this.priceNow(room, weapon));
    if (!offer) return this.refuse(member, "too-many", "buy");
    if (player.money < offer.price) return this.refuse(member, "no-money", "buy");

    player.money -= offer.price;
    player.weapons[id] = owned + offer.count;
    if (room.market) trade(room.market, weapon, offer.count);
    this.sendWeapons(player);
    this.announce(room);
  }

  private sell(member: Member, id: string) {
    const session = this.sessions.get(member);
    if (!session?.player) return this.refuse(member, "not-allowed", "sell");
    const { room, player } = session;
    if (room.phase !== "shop") return this.refuse(member, "wrong-phase", "sell");
    const weapon = findItem(id);
    const owned = player.weapons[id] ?? 0;
    if (!weapon || owned <= 0) return this.refuse(member, "no-weapon", "sell");

    const count = sellCount(weapon, owned);
    player.money += sellPrice(weapon, count, this.priceNow(room, weapon));
    if (room.market) trade(room.market, weapon, -count);
    if (owned > count) player.weapons[id] = owned - count;
    else {
      delete player.weapons[id];
      if (player.weapon === id) player.weapon = DEFAULT_WEAPON;
    }
    this.sendWeapons(player);
    this.announce(room);
  }

  /**
   * A player uses an accessory during a round: a battery gives energy back to the tank, a shield is
   * put up around it in place of the one it may have had. A parachute is not used: it opens by itself.
   */
  private useItem(member: Member, id: string) {
    const session = this.sessions.get(member);
    if (!session?.player) return this.refuse(member, "not-allowed", "use");
    const { room, player } = session;
    const tank = room.phase === "playing" && room.field?.tanks.find((candidate) => candidate.id === player.id);
    if (!tank || room.nextRoundTimer) return this.refuse(member, "wrong-phase", "use");
    if (tank.energy <= 0) return this.refuse(member, "destroyed", "use");
    // In the original the inventory opens only for the tank whose turn it is: a shield cannot be put up
    // just before someone else's shot lands. The live mode has no turns, so there it is at any time.
    if (!this.mayAct(room, player) && !this.mayDefend(room, player)) {
      return this.refuse(member, "not-your-turn", "use");
    }
    const accessory = findAccessory(id);
    if (!accessory || accessory.kind === "parachute" || !(player.weapons[id] > 0)) {
      return this.refuse(member, "no-weapon", "use");
    }
    if (accessory.kind === "battery") {
      // A battery is of no use to a tank that has all of its energy
      if (tank.energy >= MAX_ENERGY) return this.refuse(member, "not-allowed", "use");
      tank.energy = Math.min(MAX_ENERGY, tank.energy + accessory.strength);
    } else if (accessory.kind === "shield") {
      raiseShield(tank, accessory);
    } else {
      return this.refuse(member, "no-weapon", "use");
    }
    player.weapons[id] -= 1;
    if (player.weapons[id] <= 0) delete player.weapons[id];
    this.send(member, { type: "energy", energy: tank.energy, shield: tank.shield });
    this.sendWeapons(player);
    // Those who show the field see the energy and the shield of the tank
    this.show(room, { type: "terrain", changes: [], tanks: room.field!.tanks });
    // In the Auto Defense turn an owner who has put up its last shield has nothing more to decide: it is done
    if (room.defense?.owners.includes(player.id) && !this.hasShield(player)) {
      room.defense.done.add(player.id);
      this.announce(room);
      this.endDefenseIfDone(room);
    }
  }

  /** How many parachutes of a player may open when its tank falls: none when they are passive. */
  private parachutesOf(player: Player<Member>) {
    return player.parachutes.deployed ? (player.weapons.parachute ?? 0) : 0;
  }

  /**
   * A player sets its parachutes deployed or passive, or their safety threshold, when it may use its
   * accessories: in the classic mode on its own turn before it has fired, as in the original, where they
   * are set in the Tank Control Panel. They stay as they are set for the rest of the game.
   */
  private setParachutes(member: Member, deployed: boolean | undefined, threshold: number | undefined) {
    const session = this.sessions.get(member);
    if (!session?.player) return this.refuse(member, "not-allowed", "parachutes");
    const { room, player } = session;
    const tank = room.phase === "playing" && room.field?.tanks.find((candidate) => candidate.id === player.id);
    if (!tank || room.nextRoundTimer) return this.refuse(member, "wrong-phase", "parachutes");
    if (tank.energy <= 0) return this.refuse(member, "destroyed", "parachutes");
    if (!this.mayAct(room, player) && !this.mayDefend(room, player)) {
      return this.refuse(member, "not-your-turn", "parachutes");
    }
    player.parachutes = {
      deployed: deployed ?? player.parachutes.deployed,
      threshold: threshold ?? player.parachutes.threshold
    };
    this.sendWeapons(player);
  }

  /**
   * A player takes down the shield of its tank, when it may use its accessories: in the classic mode on its own
   * turn before it has fired. What was left of the shield is not given back.
   */
  private lowerShield(member: Member) {
    const session = this.sessions.get(member);
    if (!session?.player) return this.refuse(member, "not-allowed", "lower");
    const { room, player } = session;
    const tank = room.phase === "playing" && room.field?.tanks.find((candidate) => candidate.id === player.id);
    if (!tank || room.nextRoundTimer) return this.refuse(member, "wrong-phase", "lower");
    if (tank.energy <= 0) return this.refuse(member, "destroyed", "lower");
    if (!this.mayAct(room, player) && !this.mayDefend(room, player)) {
      return this.refuse(member, "not-your-turn", "lower");
    }
    if (tank.shield <= 0) return this.refuse(member, "not-allowed", "lower");
    dropShield(tank);
    this.send(member, { type: "energy", energy: tank.energy, shield: tank.shield });
    // Those who show the field see that the shield is gone
    this.show(room, { type: "terrain", changes: [], tanks: room.field!.tanks });
  }

  private ready(member: Member) {
    const session = this.sessions.get(member);
    if (!session?.player) return this.refuse(member, "not-allowed", "ready");
    const { room, player } = session;
    if (room.phase !== "shop") return this.refuse(member, "wrong-phase", "ready");
    room.ready.add(player.id);
    this.announce(room);
    this.closeShopIfReady(room);
  }

  /**
   * An owner of Auto Defense is done in the Auto Defense turn: it uses its defences no more in it. The turn ends
   * when every owner who is connected is done.
   */
  private defended(member: Member) {
    const session = this.sessions.get(member);
    if (!session?.player) return this.refuse(member, "not-allowed", "done");
    const { room, player } = session;
    if (room.phase !== "playing" || !room.defense) return this.refuse(member, "wrong-phase", "done");
    if (!room.defense.owners.includes(player.id)) return this.refuse(member, "not-allowed", "done");
    room.defense.done.add(player.id);
    this.announce(room);
    this.endDefenseIfDone(room);
  }

  /**
   * The Auto Defense turn at the start of a round: every player who owns Auto Defense puts up its defences, all at
   * the same time, while the others wait. As in the original, it is before combat begins.
   */
  private startDefense(room: Room<Member>, owners: number[]) {
    this.setTurn(room, null);
    room.volley = null;
    room.defense = {
      owners,
      done: new Set(),
      endsAt: Date.now() + DEFENSE_TIME,
      timer: setTimeout(() => this.endDefense(room), DEFENSE_TIME)
    };
  }

  private hasShield(player: Player<Member>) {
    return Object.keys(player.weapons).some((id) => player.weapons[id] > 0 && findAccessory(id)?.kind === "shield");
  }

  /** The Auto Defense turn ends when every owner who is connected and has a tank in the round is done. */
  private endDefenseIfDone(room: Room<Member>) {
    const { defense, field } = room;
    if (!defense || !field) return;
    const present = room.players.filter(
      (player) =>
        player.member &&
        defense.owners.includes(player.id) &&
        field.tanks.some((tank) => tank.id === player.id && tank.energy > 0)
    );
    if (present.length > 0 && present.every((player) => defense.done.has(player.id))) this.endDefense(room);
  }

  /** The Auto Defense turn is over, and the turns of shooting begin as in a round without it. */
  private endDefense(room: Room<Member>) {
    if (!room.defense || room.phase !== "playing" || room.nextRoundTimer) return;
    this.stopDefense(room);
    this.startTurns(room);
    this.lightning(room);
    this.announce(room);
  }

  private stopDefense(room: Room<Member>) {
    if (room.defense) clearTimeout(room.defense.timer);
    room.defense = null;
  }

  /** The turns of shooting begin: the first turn of the classic mode, or the time to set the shots of the synchronous mode. */
  private startTurns(room: Room<Member>) {
    if (room.settings.turns === "classic") this.setTurn(room, room.order[0] ?? null);
    else this.setTurn(room, null);
    if (room.settings.turns === "synchronous") this.startVolley(room);
    else room.volley = null;
  }

  /** Gives the turn to a player, who has a limited time to fire. Null takes the turn from everyone. */
  private setTurn(room: Room<Member>, id: number | null) {
    if (room.turnTimer) clearTimeout(room.turnTimer);
    room.turn = id;
    room.turnFired = false;
    room.turnEndsAt = Date.now() + TURN_TIME;
    room.turnTimer = id === null ? null : setTimeout(() => this.passTurn(room), TURN_TIME);
  }

  /** Passes the turn to the next player in the order of the round whose tank is still there, and tells everyone. */
  private passTurn(room: Room<Member>) {
    const alive = new Set(room.field?.tanks.filter((tank) => tank.energy > 0).map((tank) => tank.id));
    const from = room.turn === null ? -1 : room.order.indexOf(room.turn);
    let next: number | null = null;
    for (let step = 1; step <= room.order.length && next === null; step++) {
      const id = room.order[(from + step) % room.order.length];
      if (alive.has(id)) next = id;
    }
    this.setTurn(room, next);
    if (next !== null) this.lightning(room);
    this.announce(room);
  }

  /**
   * In the synchronous mode everyone who is left starts to set a shot, and has the time of a turn for it, one
   * time for all. Lightning may strike once before it, as before a turn of the classic mode.
   */
  private openVolley(room: Room<Member>) {
    this.startVolley(room);
    this.lightning(room);
    this.announce(room);
  }

  /** Nobody is ready any more, and the time to get ready starts. */
  private startVolley(room: Room<Member>) {
    if (room.turnTimer) clearTimeout(room.turnTimer);
    room.volley = new Map();
    room.turnEndsAt = Date.now() + TURN_TIME;
    room.turnTimer = setTimeout(() => this.fireVolley(room), TURN_TIME);
  }

  /** The shots of a volley go off when every player whose tank is left is ready. */
  private fireVolleyIfReady(room: Room<Member>) {
    const { volley, field } = room;
    if (!volley || !field || room.nextRoundTimer) return;
    const left = field.tanks.filter((tank) => tank.energy > 0);
    if (left.length > 0 && left.every((tank) => volley.has(tank.id))) this.fireVolley(room);
  }

  /**
   * The shots of those who are ready go off at the same time, in the order of the ids of the players. Those who
   * were not ready when the time ended do not fire, as a turn of the classic mode is skipped when its time ends.
   */
  private fireVolley(room: Room<Member>) {
    const { volley, field } = room;
    if (!volley || !field || room.phase !== "playing" || room.nextRoundTimer) return;
    const left = field.tanks.filter((tank) => tank.energy > 0);
    // The round is ending: the last tank left, or the last team, does not fire at the wreck that is still blowing up
    const over = isRoundOver(
      this.teams(room),
      this.teamsOf(room),
      left.map((tank) => tank.id)
    );
    if (over && room.shots.length > 0) return;
    if (room.turnTimer) clearTimeout(room.turnTimer);
    room.turnTimer = null;
    room.turnEndsAt = Date.now();
    room.volley = null;
    let fired = false;
    for (const tank of left) {
      const shot = volley.get(tank.id);
      const player = room.players.find(({ id }) => id === tank.id);
      if (!shot || !player) continue;
      // A guidance system whose target has gone since stays unused, and the shot flies without it; a point stays
      const target =
        typeof shot.target === "object"
          ? shot.target
          : field.tanks.find((candidate) => candidate.id === shot.target && candidate.energy > 0);
      const guidance = shot.guidance && isTargeted(shot.guidance) && !target ? undefined : shot.guidance;
      this.launch(room, player, tank, guidance, target, shot.contact);
      this.talk(room, player, FIRE_LINES);
      fired = true;
    }
    if (fired) {
      this.announce(room);
      this.startTicker();
    } else if (room.shots.length === 0) {
      // Nobody was ready: the time starts again
      this.openVolley(room);
    } else {
      // Something is still in the air (a tank that blows up): the shots are set again when it is over
      this.announce(room);
    }
  }

  private lightning(room: Room<Member>) {
    if (!room.field) return;
    const strike = strikeLightning(room.field, room.weather, room.settings.hostile);
    if (!strike) return;
    const { x, y, tank } = strike;
    this.show(room, { type: "beam", x1: x, y1: 0, x2: x, y2: y, weapon: "lightning" });
    if (!tank) return;
    const player = room.players.find(({ id }) => id === tank.id);
    if (player?.member) this.send(player.member, { type: "energy", energy: tank.energy, shield: tank.shield });
    this.show(room, { type: "terrain", changes: [], tanks: room.field.tanks });
  }

  /** Starts moving the projectiles, if they are not moving already. */
  private startTicker() {
    this.ticker ??= setInterval(() => this.tick(), SHOTS_INTERVAL);
  }

  private stopTicker() {
    if (this.ticker) clearInterval(this.ticker);
    this.ticker = null;
  }

  private speed(field: FieldState | null) {
    return field && this.fastForward?.(field) ? HURRIED_PACE : 1;
  }

  /**
   * Moves the projectiles of all the rooms forward by the time of a tick, and tells the screens what happened.
   * A round that is hurried plays the ticks of the usual pace one after another, each told as it would be at that
   * pace: what the computers learn from a shot, and when a turn passes, fall on the same steps, so that the round
   * goes as it would have, only sooner.
   */
  private tick() {
    let flying = false;
    for (const room of this.rooms.values()) {
      if (!room.field || room.shots.length === 0) continue;

      const speed = this.speed(room.field);
      for (let part = 0; part < speed; part++) {
        // Once the air is clear the turn has passed, and the next shot is fired in its own time. What an explosion,
        // the beam of a destroyed tank or falling dirt keeps of the turn is hurried with the rest: it is counted in
        // steps, as the flights are, so the round goes as it would have.
        if (part > 0 && (!room.field || room.shots.length === 0 || this.speed(room.field) === 1)) break;
        this.advance(room);
      }
      // When fast-forward starts, shorten live reloads that were already running.
      const nextSpeed = this.speed(room.field);
      if (nextSpeed !== speed && room.settings.turns === "live") {
        const now = Date.now();
        for (const player of room.players) {
          const left = player.reloadedAt - now;
          if (left <= 0) continue;
          const time = Math.ceil((left * speed) / nextSpeed);
          player.reloadedAt = now + time;
          if (player.member) this.send(player.member, { type: "reload", time });
        }
      }
      flying ||= room.shots.length > 0;
    }
    if (!flying) this.stopTicker();
  }

  /** Moves the projectiles of a room forward by the time of a tick at the usual pace, and tells what happened. */
  private advance(room: Room<Member>) {
    if (!room.field) return;
    let paid = false;
    // The changes to the dirt during a tick are told together: what digs changes it at every step
    const changes: TerrainChange[] = [];
    // The tanks are told with the dirt, also when only they changed: what burns them does not change the dirt
    let told = false;
    // The tanks whose parachute opened during the tick: they are shown coming down under it
    const opened: number[] = [];
    const stepsPerTick = (STEPS_PER_SECOND * SHOTS_INTERVAL) / 1000;
    const mode = this.teams(room);
    const teams = this.teamsOf(room);
    for (let step = 0; step < stepsPerTick; step++) {
      // The parachutes of the players are among what they have: one that opens is used up
      const parachutes = Object.fromEntries(room.players.map((player) => [player.id, this.parachutesOf(player)]));
      const thresholds = Object.fromEntries(room.players.map((player) => [player.id, player.parachutes.threshold]));
      // With Suspend Dirt the dirt an explosion leaves in the air stays there, as often as the room is set to
      const { settings, random } = room;
      const hangs = () => random() * 100 < settings.suspendDirt;
      // The tanks that were left before the step: in a Vicious game they tell whether teammates are still allies
      const alive = room.field.tanks.filter((tank) => tank.energy > 0).map((tank) => tank.id);
      const { shots, events } = stepShots(room.field, room.shots, () => room.nextShot++, parachutes, hangs, thresholds);
      room.shots = shots;
      for (const event of events) {
        if (event.event === "damage") {
          told = true;
          // The one who fired is paid for the damage to others, and pays for the damage to itself and,
          // in a team game, to a teammate, which costs what damage to itself does
          const shooter = room.players.find((player) => player.id === event.by);
          if (shooter) {
            const own = event.by === event.id || areAllies(mode, teams, alive, event.by, event.id);
            this.pay(shooter, damageReward(settings.scoring, own, event.amount, event.energy === 0));
          }
          paid = true;
          // The player is told the energy of its own tank; the screen gets it with the tanks below
          const hit = room.players.find((player) => player.id === event.id);
          const shield = room.field.tanks.find((tank) => tank.id === event.id)?.shield ?? 0;
          if (hit?.member) this.send(hit.member, { type: "energy", energy: event.energy, shield });
          if (hit && event.energy === 0) this.talk(room, hit, DEATH_LINES);
        } else if (event.event === "shield") {
          // Damage to a shield pays as damage to the tank would have, and costs as much when it is a teammate's
          const shooter = room.players.find((player) => player.id === event.by);
          if (shooter) {
            const own = areAllies(mode, teams, alive, event.by, event.id);
            this.pay(shooter, damageReward(settings.scoring, own, event.amount, false));
          }
          paid = true;
          const owner = room.players.find((player) => player.id === event.id);
          const tank = room.field.tanks.find((candidate) => candidate.id === event.id);
          if (owner?.member && tank) {
            this.send(owner.member, { type: "energy", energy: tank.energy, shield: tank.shield });
          }
          // Those who show the field are told at once too: the dirt may settle only when other blasts are over
          told = true;
        } else if (event.event === "deflect") {
          // The shield lost some of itself: its owner is told, and so are those who show the field
          const owner = room.players.find((player) => player.id === event.id);
          const tank = room.field.tanks.find((candidate) => candidate.id === event.id);
          if (owner?.member && tank) {
            this.send(owner.member, { type: "energy", energy: tank.energy, shield: tank.shield });
          }
          told = true;
        } else if (event.event === "parachute") {
          opened.push(event.id);
          told = true;
          const owner = room.players.find((player) => player.id === event.id);
          if (owner) {
            owner.weapons.parachute = (owner.weapons.parachute ?? 1) - 1;
            if (owner.weapons.parachute <= 0) delete owner.weapons.parachute;
            this.sendWeapons(owner);
          }
        } else if (event.event === "beam") {
          const { x1, y1, x2, y2, weapon } = event;
          this.show(room, { type: "beam", x1, y1, x2, y2, weapon });
        } else if (event.event === "burn") {
          const { id, x, depths, weapon } = event;
          this.show(room, { type: "burn", id, x, depths, weapon });
        } else if (event.event === "explode") {
          const { x, y, radius, weapon, part } = event;
          this.show(room, { type: "explode", x, y, radius, weapon, ...(part === undefined ? {} : { part }) });
        } else {
          changes.push(...event.ops);
          told = true;
        }
      }
    }
    if (told) {
      this.show(room, {
        type: "terrain",
        changes,
        tanks: room.field.tanks,
        ...(opened.length > 0 ? { parachutes: opened } : {})
      });
    }
    // The money of the players is in the state of the room
    if (paid) this.announce(room);
    // Also when the last one has gone: an empty list tells that nothing is in the air any more
    if (this.viewers(room).length > 0) {
      const shots = room.shots
        // What waits to land, to settle, to be thrown or to go off is not in the air
        .filter((shot) => !shot.landing && !shot.settlement && !shot.wait && !shot.last)
        .map(({ id, owner, weapon, x, y, part, walk, spill, pour, roll }) => ({
          id,
          owner,
          weapon,
          x: Math.round(x),
          y: Math.round(y),
          ...(part === undefined ? {} : { part }),
          // What digs, rolls, spills or pours has landed: its path is not traced from there on
          ...(walk || roll || spill || pour ? { landed: true as const } : {})
        }));
      this.show(room, { type: "shots", shots });
    }
    this.endRoundIfOver(room);
    // With Changing Wind the wind moves a little whenever the air has cleared after a shot
    if (room.settings.changingWind && room.shots.length === 0 && !room.nextRoundTimer) {
      room.field.wind = changeWind(room.field.wind, room.settings.maxWind, room.random);
      this.announce(room);
    }
    // With Erratic walls other walls are drawn for the next shot, as in the original before each shot
    if (room.settings.walls === "erratic" && room.shots.length === 0 && !room.nextRoundTimer) {
      room.field.walls = drawWalls("erratic", room.random);
      this.announce(room);
    }
    // In the classic mode the turn passes when the shot of the turn is over
    if (room.turnFired && room.shots.length === 0 && !room.nextRoundTimer) this.passTurn(room);
    // In the synchronous mode the shots are set again when everything of the volley has landed
    if (
      room.settings.turns === "synchronous" &&
      room.phase === "playing" &&
      !room.volley &&
      room.shots.length === 0 &&
      !room.nextRoundTimer
    ) {
      this.openVolley(room);
    }
  }

  private say(member: Member, text: string) {
    const session = this.sessions.get(member);
    if (!session?.player) return this.refuse(member, "not-allowed", "say");
    const { room, player } = session;
    // A speech bubble is above a tank, so there are none before the game
    if (!room.field?.tanks.some((tank) => tank.id === player.id)) return this.refuse(member, "wrong-phase", "say");
    if (player.muted) return this.refuse(member, "muted", "say");
    // Refused, not covered with stars, and before the limit of time: the player can write something else at once
    if (room.public && hasRefusedWord(text)) return this.refuse(member, "bad-text", "say");
    if (Date.now() - player.saidAt < SAY_INTERVAL) return this.refuse(member, "rate-limited", "say");
    player.saidAt = Date.now();

    // The spaces at the ends are dropped, and those inside are single ones
    const message: ServerMessage = { type: "say", id: player.id, text: text.trim().replace(/\s+/g, " ") };
    this.show(room, message, member);
    // Also back to the one who said it, to show what was really shown
    this.send(member, message);
  }

  /**
   * Talking Tanks: the tank of a player says a line by itself in a speech bubble, when it fires or is destroyed,
   * if the room is set so that it talks and as often as Talk Probability says. Only in single player: in a room
   * that people join, the setting does nothing whatever it is. Everyone gets the same bubble as
   * for what a player writes. It does not count as something the player said: the limit of "say" is not touched.
   * What the player wrote a moment ago is left to be read, and in the live mode a tank says a line as it fires
   * only every TALK_INTERVAL: a tank that reloads fast would otherwise talk all the time.
   */
  private talk(room: Room<Member>, player: Player<Member>, lines: readonly string[]) {
    if (!this.computers || room.settings.talkingTanks === "off") return;
    const now = Date.now();
    if (now - player.saidAt < TALK_INTERVAL) return;
    const firing = lines === FIRE_LINES && room.settings.turns === "live";
    if (firing && now - player.talkedAt < TALK_INTERVAL) return;
    if (!talks(room.settings, player.computer, room.talk)) return;
    if (firing) player.talkedAt = now;
    const message: ServerMessage = { type: "say", id: player.id, text: pickLine(lines, room.talk) };
    this.show(room, message, player.member ?? undefined);
    if (player.member) this.send(player.member, message);
  }

  /**
   * Those who show the playing field of a room, and so are told what happens on it: the screen of a
   * hotseat room, and every connected player of an online room, each of whom has the field on its own device.
   */
  private viewers(room: Room<Member>): Member[] {
    const spectators = [...room.spectators];
    if (room.mode === "online") {
      return [...room.players.flatMap((player) => (player.member ? [player.member] : [])), ...spectators];
    }
    return room.screen ? [room.screen, ...spectators] : spectators;
  }

  /** Everyone connected to a room: its screen, its players and its spectators. */
  private everyone(room: Room<Member>): Member[] {
    return [
      ...(room.screen ? [room.screen] : []),
      ...room.players.flatMap((player) => (player.member ? [player.member] : [])),
      ...room.spectators
    ];
  }

  /** Tells those who show the playing field something, except the one it is about if it already knows. */
  private show(room: Room<Member>, message: ServerMessage, except?: Member) {
    for (const viewer of this.viewers(room)) if (viewer !== except) this.send(viewer, message);
  }

  /**
   * Whether a member is the host of its room: the one who changes the settings, starts the game and
   * removes players. In a hotseat room the host is the screen, in an online room one of the players.
   */
  private isHost(session: Session<Member>) {
    if (session.spectator) return false;
    if (session.room.mode === "online") return session.player !== null && session.player.id === session.room.hostId;
    return session.player === null;
  }

  /** The room a member is the host of. A member that is not a host is refused. */
  private roomOfHost(member: Member, re: ClientMessage["type"]) {
    const session = this.sessions.get(member);
    if (!session || !this.isHost(session)) {
      this.refuse(member, "not-allowed", re);
      return null;
    }
    return session.room;
  }

  private refuse(member: Member, code: ErrorCode, re: ClientMessage["type"]) {
    this.send(member, { type: "error", code, re });
  }

  /** Another connection took the place of a member: it is told so, and its connection is closed. */
  private replace(member: Member) {
    this.sessions.delete(member);
    this.send(member, { type: "error", code: "replaced" });
    this.close(member);
  }

  private removePlayer(room: Room<Member>, player: Player<Member>) {
    if (room.phase === "finished" && room.again?.joined.has(player.id)) {
      // One who joined after the game and leaves before the next has no result to keep: it is gone at once
      room.again.chosen.delete(player.id);
      room.again.joined.delete(player.id);
      room.players = room.players.filter((candidate) => candidate !== player);
      if (this.playAgainIfAllChose(room)) return;
      return this.announce(room);
    }
    if (room.phase === "finished") {
      // A game that is over stays as it ended: the one who leaves is not taken from its result
      player.gone = true;
      if (player.joined === 0) room.creatorLeftFinished = true;
      player.member = null;
      if (room.mode === "online") {
        if (room.players.every((candidate) => candidate.gone)) return this.remove(room);
        if (player.id === room.hostId) {
          if (room.hostTimer) clearTimeout(room.hostTimer);
          room.hostTimer = null;
          this.passHost(room);
        }
      }
      // The one who left may have been the last who had not chosen to play again
      if (this.playAgainIfAllChose(room)) return;
      return this.announce(room);
    }
    room.players = room.players.filter((candidate) => candidate !== player);
    if (room.mode === "online") {
      // An online game goes on to its end with those who are left; when the last one has gone, so has the room
      if (room.players.length === 0) return this.remove(room);
      if (player.id === room.hostId) {
        if (room.hostTimer) clearTimeout(room.hostTimer);
        room.hostTimer = null;
        this.passHost(room);
      }
    }
    if (room.field) removeTank(room.field, player.id);
    room.volley?.delete(player.id);
    // The turn of a player who went passes on, unless a shot of that turn is still in the air
    if (room.turn === player.id && !room.turnFired) this.passTurn(room);
    else this.announce(room);
    this.sendField(room);
    this.closeShopIfReady(room);
    // The one who went may have been the last one in the way of the end of the round
    if (room.phase === "playing") this.endRoundIfOver(room);
    // Or of the Auto Defense turn
    this.endDefenseIfDone(room);
    // Or of the volley of the synchronous mode
    this.fireVolleyIfReady(room);
  }

  /** The game starts by itself when the room is full. */
  private startIfFull(room: Room<Member>) {
    if (room.phase === "lobby" && room.players.length >= room.settings.maxPlayers) this.newGame(room);
  }

  /** The scenery of a round as drawn, with the form of the land of these rules when they have one. */
  private sceneryOf(scenery: Scenery): Scenery {
    return this.form && scenery.form ? { ...scenery, form: this.form } : scenery;
  }

  /** Starts the game: makes the playing field and tells each player the aim of its tank. */
  private begin(room: Room<Member>) {
    // Each round has a terrain of its own, also when the seed is fixed for a test
    const seed = (this.seed ?? randomInt(2 ** 32)) + room.round;
    const random = createRandom(seed);
    room.weather = createRandom(seed ^ 0x9e3779b9);
    room.talk = createRandom(seed ^ 0x7a1c7a1c);
    room.random = random;
    room.phase = "playing";
    room.round += 1;
    room.shots = [];
    for (const player of room.players) {
      player.reloadedAt = 0;
      player.talkedAt = -Infinity;
    }
    // Who goes first in the classic mode is drawn before the field is made, where the tanks get their places
    const first = room.settings.turns === "classic" ? random() : 0;
    room.field = createField(
      room.players.map((player) => player.id),
      random,
      room.settings.maxWind,
      "none",
      Object.fromEntries(room.players.map((player) => [player.id, TANK_WIDTHS[player.tank]])),
      room.settings.fieldSize,
      // With Random Land the land is drawn for the round; only then, so that a fixed land draws the rest the same
      room.settings.randomLand ? drawLand(random) : room.settings,
      // The scenery comes from a generator of its own, and is drawn first: the land of a cavern has a ceiling
      this.sceneryOf(drawScenery(room.weather, room.settings.sky, room.settings.scannedMountains))
    );
    room.field.bombIcon = room.settings.bombIcon;
    room.field.scale = room.settings.scale;
    room.field.tunnelling = room.settings.tunnelling;
    room.field.viscosity = room.settings.viscosity;
    room.field.gravity = room.settings.gravity;
    room.field.borders = room.settings.borders;
    room.field.extraDirt = room.settings.extraDirt;
    room.field.walls = drawWalls(room.settings.walls, random);
    // The scene of a mission of the tutorial, before anything is told of the field or the order of the turns
    this.scene?.(room.field, room.round);
    if (room.settings.turns === "classic") {
      const greedy = room.settings.scoring === "greedy";
      room.order = playOrder(
        room.settings.playOrder,
        {
          players: room.players.map(({ id, wins, money, weapons }) => ({
            id,
            // What the players are ranked by: the rounds won, or the net worth with Greedy scoring
            rank: greedy ? netWorth(money, weapons, (item) => this.priceNow(room, item)) : wins
          })),
          tanks: room.field.tanks,
          round: room.round
        },
        () => first
      );
    } else {
      room.order = [];
    }
    // Those who own Auto Defense put up their defences before the first shot, in a turn of their own. Without
    // them the turns of shooting begin at once: in the synchronous mode everyone sets a shot from the start
    this.stopDefense(room);
    // An owner who has no shield has nothing to decide in it, and is not waited for
    const owners = room.players
      .filter(
        (player) =>
          player.weapons["auto-defense"] > 0 &&
          this.hasShield(player) &&
          room.field!.tanks.some((tank) => tank.id === player.id)
      )
      .map((player) => player.id);
    if (owners.length > 0) this.startDefense(room, owners);
    else this.startTurns(room);
    for (const player of room.players) {
      this.sendOwnAim(room, player);
      this.sendWeapons(player);
    }
  }

  /** Sends the playing field to the screen, which shows it. Nothing is sent before the game has started. */
  private sendField(room: Room<Member>) {
    if (room.field) this.show(room, { type: "field", field: room.field });
  }

  /**
   * Tells a player what only the server knows about its tank, when the player cannot know it, at
   * the start of a round and after returning: the aim, how long the tank still reloads, its energy
   * and its weapons.
   */
  private sendOwnAim(room: Room<Member>, player: Player<Member>) {
    const tank = room.field?.tanks.find((candidate) => candidate.id === player.id);
    if (tank && player.member) {
      this.send(player.member, { type: "aim", id: tank.id, angle: tank.angle, power: tank.power });
      this.send(player.member, { type: "reload", time: Math.max(0, player.reloadedAt - Date.now()) });
      this.send(player.member, { type: "energy", energy: tank.energy, shield: tank.shield });
    }
  }

  /** A name that nobody else in the room has: a number is added to a name that is taken. */
  private uniqueName(room: Room<Member>, wanted: string) {
    const taken = new Set(room.players.map((player) => player.name.toLowerCase()));
    const base = wanted.trim();
    let name = base;
    for (let number = 2; taken.has(name.toLowerCase()); number++) {
      const suffix = ` ${number}`;
      name = [...base].slice(0, MAX_NAME_LENGTH - suffix.length).join("") + suffix;
    }
    return name;
  }

  private newToken() {
    let token = randomId(JOIN_CODE_LENGTH);
    while (this.tokens.has(token)) token = randomId(JOIN_CODE_LENGTH);
    return token;
  }

  private sendToken(room: Room<Member>, member: Member) {
    this.send(member, { type: "token", token: room.token });
  }

  /** What a screen is told when it gets its room: the key, the state and the code of the QR code. */
  private welcomeScreen(room: Room<Member>, screen: Member) {
    this.send(screen, { type: "created", room: room.id, hostKey: room.hostKey });
    this.announce(room);
    this.sendToken(room, screen);
    this.sendField(room);
  }

  private state(room: Room<Member>): RoomState {
    const greedy = room.settings.scoring === "greedy";
    const players: PlayerInfo[] = room.players.map(
      ({ id, name, muted, member, wins, money, points, interest, weapons, tank, team }) => ({
        id,
        name: muted ? mutedName(id) : name,
        ...(muted && { muted }),
        connected: member !== null,
        wins,
        money,
        score: greedy ? netWorth(money, weapons, (item) => this.priceNow(room, item)) : points,
        interest,
        tank,
        team
      })
    );
    return {
      room: room.id,
      mode: room.mode,
      phase: room.phase,
      settings: room.settings,
      players,
      screen: room.screen !== null,
      host: room.hostId,
      public: room.public,
      startsIn: room.lobbyTimer && room.phase === "lobby" ? Math.max(0, room.lobbyEndsAt - Date.now()) : null,
      round: room.round,
      turn: room.turn === null ? null : { player: room.turn, time: Math.max(0, room.turnEndsAt - Date.now()) },
      wind: room.phase === "playing" && room.field ? room.field.wind : 0,
      walls: room.phase === "playing" && room.field ? room.field.walls : "none",
      defense:
        room.phase === "playing" && room.defense
          ? {
              time: Math.max(0, room.defense.endsAt - Date.now()),
              owners: room.defense.owners,
              done: [...room.defense.done]
            }
          : null,
      volley:
        room.phase === "playing" && room.volley
          ? { time: Math.max(0, room.turnEndsAt - Date.now()), ready: [...room.volley.keys()] }
          : null,
      alive:
        room.phase === "playing" && room.field
          ? room.field.tanks.filter((tank) => tank.energy > 0).map((tank) => tank.id)
          : [],
      shop:
        room.phase === "shop"
          ? {
              time: Math.max(0, room.shopEndsAt - Date.now()),
              ready: [...room.ready],
              ...(room.market ? { prices: marketPrices(room.market, ITEMS) } : {})
            }
          : null,
      again:
        room.phase === "finished" && room.again
          ? {
              time: Math.max(0, room.again.endsAt - Date.now()),
              chosen: [...room.again.chosen],
              joined: [...room.again.joined],
              full: this.places(room) >= room.settings.maxPlayers
            }
          : null,
      spectators: room.spectators.size
    };
  }

  /** Tells everyone in the room its state. */
  private announce(room: Room<Member>) {
    const message: ServerMessage = { type: "room", state: this.state(room) };
    for (const member of this.everyone(room)) this.send(member, message);
  }

  private remove(room: Room<Member>) {
    if (room.hostTimer) clearTimeout(room.hostTimer);
    if (room.lobbyTimer) clearTimeout(room.lobbyTimer);
    if (room.removeTimer) clearTimeout(room.removeTimer);
    if (room.nextRoundTimer) clearTimeout(room.nextRoundTimer);
    if (room.turnTimer) clearTimeout(room.turnTimer);
    if (room.shopTimer) clearTimeout(room.shopTimer);
    this.stopDefense(room);
    this.stopAgain(room);
    this.tokens.delete(room.token);
    this.rooms.delete(room.id);

    if (room.screen) this.sessions.delete(room.screen);
    for (const player of room.players) {
      if (!player.member) continue;
      this.sessions.delete(player.member);
      this.send(player.member, { type: "error", code: "no-room" });
    }
    for (const spectator of room.spectators) {
      this.sessions.delete(spectator);
      this.send(spectator, { type: "error", code: "no-room" });
    }
    room.spectators.clear();
  }
}

export default Rooms;
