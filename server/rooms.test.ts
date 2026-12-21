// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AGAIN_TIME,
  DEFAULT_MAX_PLAYERS,
  FieldState,
  LandForm,
  JOIN_CODE_LENGTH,
  MAX_NAME_LENGTH,
  MAX_SPECTATORS,
  MAX_WRONG_CODES,
  ROUND_PAUSE,
  RoomState,
  ServerMessage,
  SHOTS_INTERVAL,
  TankType,
  TURN_TIME,
  DEFENSE_TIME,
  WALL_MODES,
  WRONG_CODES_PERIOD,
  defaultSettings
} from "../shared/protocol";
import Rooms, { ROOM_ID_LENGTH, RoomsOptions } from "./rooms";
import { TANK_WIDTHS, widthOf } from "../shared/sim/field";
import { MOVE_INTERVAL, planMove } from "../shared/sim/move";
import { DEATH_LINES, FIRE_LINES, TALK_INTERVAL } from "../shared/talk";
import { mayChangeTeam } from "../shared/teams";

/** A connection of a test: it collects what the rooms send to it. */
interface Member {
  name: string;
  messages: ServerMessage[];
  closed: boolean;
  /** Where the connection comes from. Without one, tries of wrong codes are not counted. */
  address?: string;
}

const ROOM_TIMEOUT = 300000;

describe("Rooms", () => {
  let rooms: Rooms<Member>;

  const member = (name: string): Member => ({ name, messages: [], closed: false });

  /** The last message of a type that a member has got. */
  const last = <Type extends ServerMessage["type"]>(of: Member, type: Type) => {
    const message = of.messages.filter((candidate) => candidate.type === type).pop();
    if (!message) throw new Error(`${of.name} has not got a "${type}" message`);
    return message as Extract<ServerMessage, { type: Type }>;
  };
  /** All the messages of a type that a member has got. */
  const all = <Type extends ServerMessage["type"]>(of: Member, type: Type) =>
    of.messages.filter((candidate) => candidate.type === type) as Extract<ServerMessage, { type: Type }>[];
  const state = (of: Member): RoomState => last(of, "room").state;
  const errors = (of: Member) => of.messages.filter((message) => message.type === "error");
  /**
   * Lets the time go on until nothing is in the air in any room any more: a tank that is destroyed
   * explodes a while later, and the round is over only then.
   */
  const untilStill = () => {
    const all = (rooms as unknown as { rooms: Map<string, { shots: unknown[] }> }).rooms;
    for (let ms = 0; ms < 20000 && [...all.values()].some((room) => room.shots.length > 0); ms += 100) {
      vi.advanceTimersByTime(100);
    }
  };

  /** A screen with a room of its own. */
  const createRoom = () => {
    const screen = member("screen");
    rooms.handle(screen, { type: "create", mode: "hotseat" });
    return screen;
  };

  /** A controller that joins the room of a screen with the newest token. */
  const joinRoom = (screen: Member, name: string) => {
    const controller = member(name);
    rooms.handle(controller, { type: "join", token: last(screen, "token").token, name });
    return controller;
  };

  /**
   * Rooms with no wind and the same terrains every time, so that a shot lands where it is aimed: of the Classic form,
   * on which the tests of the rules were made (the forms of the land are tested on their own).
   */
  const createRooms = (options: RoomsOptions<Member>) =>
    new Rooms<Member>(
      (to, message) => to.messages.push(message),
      (who) => (who.closed = true),
      { roomTimeout: ROOM_TIMEOUT, seed: 1, maxWind: 0, form: "classic", addressOf: (who) => who.address, ...options }
    );

  beforeEach(() => {
    vi.useFakeTimers();
    rooms = createRooms({ kit: true, shopTime: 0 });
  });

  afterEach(() => {
    rooms.shutdown();
    vi.useRealTimers();
  });

  describe("creating a room", () => {
    it("gives the screen the room, its key, its state and a token", () => {
      const screen = createRoom();

      const created = last(screen, "created");
      expect(created.room).toHaveLength(ROOM_ID_LENGTH);
      expect(created.hostKey).toHaveLength(22);
      expect(state(screen)).toEqual({
        room: created.room,
        mode: "hotseat",
        phase: "lobby",
        settings: {
          maxPlayers: DEFAULT_MAX_PLAYERS,
          rounds: 10,
          turns: "classic",
          maxWind: 0,
          cash: 0,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: true,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false
        },
        players: [],
        screen: true,
        round: 0,
        turn: null,
        volley: null,
        defense: null,
        wind: 0,
        walls: "none",
        alive: [],
        shop: null,
        host: null,
        public: false,
        startsIn: null,
        again: null,
        spectators: 0
      });
      expect(last(screen, "token")).toEqual({
        type: "token",
        token: expect.stringMatching(new RegExp(`^[a-km-np-z2-9]{${JOIN_CODE_LENGTH}}$`))
      });
      expect(rooms.size).toBe(1);
    });

    it("does not handle messages that are not about the rooms", () => {
      expect(rooms.handle(member("someone"), { type: "ping" })).toBe(false);
    });
  });

  describe("joining", () => {
    it("makes the controller a player and tells everyone", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      const bob = joinRoom(screen, "Bob");

      expect(last(ann, "joined")).toEqual({
        type: "joined",
        room: last(screen, "created").room,
        id: 0,
        playerKey: expect.stringMatching(/^[\w-]{22}$/)
      });
      expect(last(bob, "joined").id).toBe(1);
      const players = [
        { id: 0, name: "Ann", connected: true, wins: 0, money: 0, score: 0, interest: 0, tank: "tank", team: 0 },
        { id: 1, name: "Bob", connected: true, wins: 0, money: 0, score: 0, interest: 0, tank: "tank", team: 1 }
      ];
      for (const who of [screen, ann, bob]) expect(state(who).players).toEqual(players);
    });

    it("does not send the keys to the others", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      joinRoom(screen, "Bob");

      const secrets = [last(screen, "created").hostKey, last(ann, "joined").playerKey];
      expect(JSON.stringify(ann.messages)).not.toContain(secrets[0]);
      expect(JSON.stringify(screen.messages)).not.toContain(secrets[1]);
      expect(JSON.stringify(state(ann))).not.toMatch(/key|token/i);
    });

    it("refuses a token that is not of a room", () => {
      createRoom();
      const controller = member("controller");
      rooms.handle(controller, { type: "join", token: "nosuchtoken", name: "Ann" });
      expect(controller.messages).toEqual([{ type: "error", code: "bad-token", re: "join" }]);
    });

    it("adds a number to a name that is taken", () => {
      const screen = createRoom();
      joinRoom(screen, "Sprig");
      joinRoom(screen, " sprig ");
      joinRoom(screen, "SPRIG");
      const long = "a".repeat(MAX_NAME_LENGTH);
      joinRoom(screen, long);
      joinRoom(screen, long);

      const names = state(screen).players.map((player) => player.name);
      expect(names).toEqual(["Sprig", "sprig 2", "SPRIG 3", long, `${"a".repeat(MAX_NAME_LENGTH - 2)} 2`]);
    });

    it("refuses a player when the room is full: the game has started by itself", () => {
      const screen = createRoom();
      rooms.handle(screen, {
        type: "settings",
        settings: {
          maxPlayers: 2,
          rounds: 10,
          turns: "live",
          maxWind: 0,
          cash: 0,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: false,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false
        }
      });
      joinRoom(screen, "Ann");
      joinRoom(screen, "Bob");
      const cat = joinRoom(screen, "Cat");

      expect(cat.messages).toEqual([{ type: "error", code: "wrong-phase", re: "join" }]);
      expect(state(screen).players).toHaveLength(2);
    });

    it("gives the number of a player who left to the next one", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      joinRoom(screen, "Bob");
      rooms.handle(ann, { type: "leave" });
      const cat = joinRoom(screen, "Cat");

      expect(last(cat, "joined").id).toBe(0);
      expect(state(screen).players.map((player) => player.name)).toEqual(["Cat", "Bob"]);
    });
  });

  describe("the code of a room", () => {
    it("does not change, so that it can be read aloud and typed", () => {
      const screen = createRoom();
      const code = last(screen, "token").token;

      vi.advanceTimersByTime(ROOM_TIMEOUT);
      expect(all(screen, "token")).toHaveLength(1);
      const ann = member("Ann");
      rooms.handle(ann, { type: "join", token: code, name: "Ann" });
      expect(last(ann, "joined").id).toBe(0);
    });

    it("is the same for a screen that returns", () => {
      const screen = createRoom();
      const { room, hostKey } = last(screen, "created");

      const again = member("screen again");
      rooms.handle(again, { type: "host", room, hostKey });
      expect(last(again, "token")).toEqual({ type: "token", token: last(screen, "token").token });
    });

    it("can be typed in upper case", () => {
      const screen = createRoom();
      const ann = member("Ann");
      rooms.handle(ann, { type: "join", token: last(screen, "token").token.toUpperCase(), name: "Ann" });
      expect(last(ann, "joined").id).toBe(0);
    });

    it("cannot be found by trying: an address with too many wrong codes is refused for a while", () => {
      const screen = createRoom();
      const code = last(screen, "token").token;
      const guesser = () => ({ ...member("guesser"), address: "203.0.113.7" });

      for (let i = 0; i < MAX_WRONG_CODES; i++) {
        const tries = guesser();
        rooms.handle(tries, { type: "join", token: `wrong${i}`, name: "Guesser" });
        expect(tries.messages).toEqual([{ type: "error", code: "bad-token", re: "join" }]);
      }
      // Now not even the right code is let in, from this address, also when it asks to return
      const right = guesser();
      rooms.handle(right, { type: "join", token: code, name: "Guesser" });
      rooms.handle(right, { type: "rejoin", token: code, playerKey: "x" });
      expect(right.messages).toEqual([
        { type: "error", code: "too-many-codes", re: "join" },
        { type: "error", code: "too-many-codes", re: "rejoin" }
      ]);

      // Others are let in
      const ann = { ...member("Ann"), address: "198.51.100.1" };
      rooms.handle(ann, { type: "join", token: code, name: "Ann" });
      expect(last(ann, "joined").id).toBe(0);

      // When the oldest of the wrong tries is old enough, the address can try again
      vi.advanceTimersByTime(WRONG_CODES_PERIOD);
      const later = guesser();
      rooms.handle(later, { type: "join", token: code, name: "Guesser" });
      expect(last(later, "joined").id).toBe(1);
    });

    it("counts a wrong code of a returning device too", () => {
      createRoom();
      const someone = { ...member("someone"), address: "203.0.113.7" };
      for (let i = 0; i < MAX_WRONG_CODES; i++)
        rooms.handle(someone, { type: "rejoin", token: `wrong${i}`, playerKey: "x" });
      rooms.handle(someone, { type: "rejoin", token: "wrong", playerKey: "x" });
      expect(errors(someone).pop()).toEqual({ type: "error", code: "too-many-codes", re: "rejoin" });
    });
  });

  it("draws one round theme and rolls for storm lightning on each Classic turn", () => {
    rooms.shutdown();
    rooms = createRooms({ seed: 367, shopTime: 0 });
    const screen = createRoom();
    joinRoom(screen, "Ann");
    joinRoom(screen, "Bob");
    rooms.handle(screen, { type: "start" });
    expect(last(screen, "field").field.scenery?.sky).toBe("storm");
    expect(all(screen, "beam")).toHaveLength(1);
    expect(last(screen, "beam")).toMatchObject({ weapon: "lightning", y1: 0 });
    vi.advanceTimersByTime(TURN_TIME);
    expect(all(screen, "beam")).toHaveLength(2);
    expect(last(screen, "beam")).toMatchObject({ weapon: "lightning" });
  });

  describe("the lobby", () => {
    it("starts the game when the screen says so and there are two players", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");

      rooms.handle(screen, { type: "start" });
      expect(errors(screen)).toEqual([{ type: "error", code: "not-allowed", re: "start" }]);
      expect(state(screen).phase).toBe("lobby");

      joinRoom(screen, "Bob");
      rooms.handle(screen, { type: "start" });
      expect(state(screen).phase).toBe("playing");
      expect(state(ann).phase).toBe("playing");

      rooms.handle(screen, { type: "start" });
      expect(errors(screen).pop()).toEqual({ type: "error", code: "wrong-phase", re: "start" });
    });

    it("starts the game by itself when the room becomes full", () => {
      const screen = createRoom();
      rooms.handle(screen, {
        type: "settings",
        settings: {
          maxPlayers: 3,
          rounds: 10,
          turns: "live",
          maxWind: 0,
          cash: 0,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: false,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false
        }
      });
      joinRoom(screen, "Ann");
      joinRoom(screen, "Bob");
      expect(state(screen).phase).toBe("lobby");
      joinRoom(screen, "Cat");
      expect(state(screen).phase).toBe("playing");
    });

    it("starts the game when the maximum is lowered to the number of players", () => {
      const screen = createRoom();
      joinRoom(screen, "Ann");
      joinRoom(screen, "Bob");
      rooms.handle(screen, {
        type: "settings",
        settings: {
          maxPlayers: 2,
          rounds: 10,
          turns: "live",
          maxWind: 0,
          cash: 0,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: false,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false
        }
      });
      expect(state(screen).phase).toBe("playing");
    });

    it("lets the screen change the maximum number of players, but not below those in the room", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      joinRoom(screen, "Bob");
      joinRoom(screen, "Cat");

      rooms.handle(screen, {
        type: "settings",
        settings: {
          maxPlayers: 5,
          rounds: 10,
          turns: "live",
          maxWind: 0,
          cash: 0,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: false,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false
        }
      });
      expect(state(ann).settings).toEqual({
        maxPlayers: 5,
        rounds: 10,
        turns: "live",
        maxWind: 0,
        cash: 0,
        interest: 5,
        armsLevel: 4,
        traces: false,
        changingWind: false,
        suspendDirt: 0,
        walls: "none",
        scale: "normal",
        scoring: "standard",
        tunnelling: false,
        viscosity: 0,
        gravity: 0.2,
        borders: 75,
        playOrder: "random",
        sky: "random",
        bumpiness: 20,
        slope: 20,
        flattenPeaks: false,
        randomLand: false,
        scannedMountains: 20,
        hostile: true,
        bombIcon: "big",
        fieldSize: "large",
        uselessItems: false,
        extraDirt: false,
        talkingTanks: "off",
        talkProbability: 100,
        teams: "none",
        freeMarket: false
      });

      rooms.handle(screen, {
        type: "settings",
        settings: {
          maxPlayers: 2,
          rounds: 10,
          turns: "live",
          maxWind: 0,
          cash: 0,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: false,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false
        }
      });
      expect(errors(screen)).toEqual([{ type: "error", code: "not-allowed", re: "settings" }]);
      expect(state(ann).settings).toEqual({
        maxPlayers: 5,
        rounds: 10,
        turns: "live",
        maxWind: 0,
        cash: 0,
        interest: 5,
        armsLevel: 4,
        traces: false,
        changingWind: false,
        suspendDirt: 0,
        walls: "none",
        scale: "normal",
        scoring: "standard",
        tunnelling: false,
        viscosity: 0,
        gravity: 0.2,
        borders: 75,
        playOrder: "random",
        sky: "random",
        bumpiness: 20,
        slope: 20,
        flattenPeaks: false,
        randomLand: false,
        scannedMountains: 20,
        hostile: true,
        bombIcon: "big",
        fieldSize: "large",
        uselessItems: false,
        extraDirt: false,
        talkingTanks: "off",
        talkProbability: 100,
        teams: "none",
        freeMarket: false
      });
    });

    it("does not let the settings be changed after the game has started", () => {
      const screen = createRoom();
      joinRoom(screen, "Ann");
      joinRoom(screen, "Bob");
      rooms.handle(screen, { type: "start" });
      rooms.handle(screen, {
        type: "settings",
        settings: {
          maxPlayers: 5,
          rounds: 10,
          turns: "live",
          maxWind: 0,
          cash: 0,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: false,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false
        }
      });
      expect(errors(screen)).toEqual([{ type: "error", code: "wrong-phase", re: "settings" }]);
    });

    it("does not let a new player join after the game has started", () => {
      const screen = createRoom();
      joinRoom(screen, "Ann");
      joinRoom(screen, "Bob");
      rooms.handle(screen, { type: "start" });
      const cat = joinRoom(screen, "Cat");
      expect(cat.messages).toEqual([{ type: "error", code: "wrong-phase", re: "join" }]);
      expect(state(screen).players).toHaveLength(2);
    });

    it("lets only the screen do what the host does", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      joinRoom(screen, "Bob");
      const outsider = member("outsider");

      for (const who of [ann, outsider]) {
        rooms.handle(who, { type: "start" });
        rooms.handle(who, { type: "kick", id: 1 });
        rooms.handle(who, {
          type: "settings",
          settings: {
            maxPlayers: 2,
            rounds: 10,
            turns: "live",
            maxWind: 0,
            cash: 0,
            interest: 5,
            armsLevel: 4,
            traces: false,
            changingWind: false,
            suspendDirt: 0,
            walls: "none",
            scale: "normal",
            scoring: "standard",
            tunnelling: false,
            viscosity: 0,
            gravity: 0.2,
            borders: 75,
            playOrder: "random",
            sky: "random",
            bumpiness: 20,
            slope: 20,
            flattenPeaks: false,
            randomLand: false,
            scannedMountains: 20,
            hostile: true,
            bombIcon: "big",
            fieldSize: "large",
            uselessItems: false,
            extraDirt: false,
            talkingTanks: "off",
            talkProbability: 100,
            teams: "none",
            freeMarket: false
          }
        });
        expect(errors(who)).toEqual([
          { type: "error", code: "not-allowed", re: "start" },
          { type: "error", code: "not-allowed", re: "kick" },
          { type: "error", code: "not-allowed", re: "settings" }
        ]);
      }
      expect(state(screen)).toMatchObject({
        phase: "lobby",
        settings: {
          maxPlayers: DEFAULT_MAX_PLAYERS,
          rounds: 10,
          turns: "classic",
          maxWind: 0,
          cash: 0,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: true,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false
        }
      });
      expect(state(screen).players).toHaveLength(2);
    });

    it("does not let the screen mute a player: the players of hotseat are in one room together (issue 417)", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      rooms.handle(screen, { type: "mute", id: 0, muted: true });
      expect(errors(screen)).toEqual([{ type: "error", code: "not-allowed", re: "mute" }]);
      expect(state(ann).players[0]).toMatchObject({ name: "Ann" });
    });

    it("removes a player the screen kicks, and the key of the player stops working", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      const { room, playerKey } = last(ann, "joined");

      rooms.handle(screen, { type: "kick", id: 0 });
      expect(state(screen).players).toEqual([]);
      expect(errors(ann)).toEqual([{ type: "error", code: "no-session" }]);

      rooms.handle(ann, { type: "resume", room, playerKey });
      expect(errors(ann).pop()).toEqual({ type: "error", code: "no-session", re: "resume" });

      rooms.handle(screen, { type: "kick", id: 0 });
      expect(errors(screen)).toEqual([{ type: "error", code: "not-allowed", re: "kick" }]);
    });

    it("removes a player who leaves, and refuses a leave from others", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      const before = ann.messages.length;

      rooms.handle(ann, { type: "leave" });
      expect(state(screen).players).toEqual([]);
      expect(ann.messages).toHaveLength(before);

      rooms.handle(screen, { type: "leave" });
      expect(errors(screen)).toEqual([{ type: "error", code: "not-allowed", re: "leave" }]);
    });
  });

  describe("losing and regaining a connection", () => {
    it("keeps a player whose connection was lost, and lets the player return", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      const { room, playerKey } = last(ann, "joined");

      rooms.disconnect(ann);
      expect(state(screen).players).toEqual([
        { id: 0, name: "Ann", connected: false, wins: 0, money: 0, score: 0, interest: 0, tank: "tank", team: 0 }
      ]);

      const again = member("Ann again");
      rooms.handle(again, { type: "resume", room, playerKey });
      expect(last(again, "joined")).toEqual({ type: "joined", room, id: 0, playerKey });
      expect(state(screen).players).toEqual([
        { id: 0, name: "Ann", connected: true, wins: 0, money: 0, score: 0, interest: 0, tank: "tank", team: 0 }
      ]);
    });

    it("closes the old connection when a player returns on another one", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      const { room, playerKey } = last(ann, "joined");

      const again = member("Ann again");
      rooms.handle(again, { type: "resume", room, playerKey });
      expect(ann.messages.pop()).toEqual({ type: "error", code: "replaced" });
      expect(ann.closed).toBe(true);

      // The old connection going away does not take the player with it
      rooms.disconnect(ann);
      expect(state(screen).players).toEqual([
        { id: 0, name: "Ann", connected: true, wins: 0, money: 0, score: 0, interest: 0, tank: "tank", team: 0 }
      ]);
    });

    it("returns a device that scans the QR code again to the player it already is", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      joinRoom(screen, "Bob");
      const { room, playerKey } = last(ann, "joined");
      rooms.disconnect(ann);
      rooms.handle(screen, { type: "start" });

      // Also in the middle of the game, when nobody new can join
      const again = member("Ann again");
      rooms.handle(again, { type: "rejoin", token: last(screen, "token").token, playerKey });
      expect(last(again, "joined")).toEqual({ type: "joined", room, id: 0, playerKey });
      expect(last(again, "aim")).toMatchObject({ type: "aim", id: 0 });
      expect(state(screen).players).toEqual([
        { id: 0, name: "Ann", connected: true, wins: 0, money: 0, score: 0, interest: 0, tank: "tank", team: 0 },
        { id: 1, name: "Bob", connected: true, wins: 0, money: 0, score: 0, interest: 0, tank: "tank", team: 1 }
      ]);
    });

    it("tells a device that is not a player of the room of the QR code that it is not", () => {
      const first = createRoom();
      const second = createRoom();
      const ann = joinRoom(first, "Ann");
      const { playerKey } = last(ann, "joined");

      const someone = member("someone");
      rooms.handle(someone, { type: "rejoin", token: last(second, "token").token, playerKey });
      rooms.handle(someone, { type: "rejoin", token: "nosuchtoken", playerKey });
      expect(someone.messages).toEqual([
        { type: "error", code: "no-session", re: "rejoin" },
        { type: "error", code: "bad-token", re: "rejoin" }
      ]);
      expect(state(second).players).toEqual([]);
    });

    it("refuses a return to a room that is not there or with a key that is not of it", () => {
      const screen = createRoom();
      const { room } = last(screen, "created");
      const someone = member("someone");

      rooms.handle(someone, { type: "resume", room: "nosuchroom", playerKey: "x" });
      rooms.handle(someone, { type: "resume", room, playerKey: "x" });
      rooms.handle(someone, { type: "host", room: "nosuchroom", hostKey: "x" });
      rooms.handle(someone, { type: "host", room, hostKey: "x" });
      expect(someone.messages).toEqual([
        { type: "error", code: "no-room", re: "resume" },
        { type: "error", code: "no-session", re: "resume" },
        { type: "error", code: "no-room", re: "host" },
        { type: "error", code: "no-session", re: "host" }
      ]);
    });

    it("tells the players when the screen is away, and lets the screen return", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      const { room, hostKey } = last(screen, "created");

      rooms.disconnect(screen);
      expect(state(ann).screen).toBe(false);

      vi.advanceTimersByTime(ROOM_TIMEOUT - 1);
      const again = member("screen again");
      rooms.handle(again, { type: "host", room, hostKey });
      expect(state(ann).screen).toBe(true);
      expect(state(again).players).toHaveLength(1);

      vi.advanceTimersByTime(ROOM_TIMEOUT);
      expect(rooms.size).toBe(1);
    });

    it("closes the old connection when the screen returns on another one", () => {
      const screen = createRoom();
      const { room, hostKey } = last(screen, "created");

      const again = member("screen again");
      rooms.handle(again, { type: "host", room, hostKey });
      expect(screen.messages.pop()).toEqual({ type: "error", code: "replaced" });
      expect(screen.closed).toBe(true);
      expect(state(again).screen).toBe(true);
    });

    it("answers a screen that asks for its own room again", () => {
      const screen = createRoom();
      const { room, hostKey } = last(screen, "created");
      const before = screen.messages.length;

      rooms.handle(screen, { type: "host", room, hostKey });
      expect(screen.messages.slice(before).map((message) => message.type)).toEqual(["created", "room", "token"]);
      expect(screen.closed).toBe(false);
    });

    it("removes a room whose screen stays away, and tells its players", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      const { room, playerKey } = last(ann, "joined");
      const token = last(screen, "token").token;

      rooms.disconnect(screen);
      vi.advanceTimersByTime(ROOM_TIMEOUT);

      expect(rooms.size).toBe(0);
      expect(ann.messages.pop()).toEqual({ type: "error", code: "no-room" });
      rooms.handle(ann, { type: "resume", room, playerKey });
      expect(ann.messages.pop()).toEqual({ type: "error", code: "no-room", re: "resume" });
      const bob = member("Bob");
      rooms.handle(bob, { type: "join", token, name: "Bob" });
      expect(bob.messages).toEqual([{ type: "error", code: "bad-token", re: "join" }]);
    });

    it("lets a connection move from one room to another", () => {
      const first = createRoom();
      const second = createRoom();
      const ann = joinRoom(first, "Ann");

      rooms.handle(ann, { type: "join", token: last(second, "token").token, name: "Ann" });
      expect(state(first).players).toEqual([
        { id: 0, name: "Ann", connected: false, wins: 0, money: 0, score: 0, interest: 0, tank: "tank", team: 0 }
      ]);
      expect(state(second).players).toEqual([
        { id: 0, name: "Ann", connected: true, wins: 0, money: 0, score: 0, interest: 0, tank: "tank", team: 0 }
      ]);
    });
  });

  describe("the playing field", () => {
    /** A room with a game going on between Ann and Bob. */
    const startGame = () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      const bob = joinRoom(screen, "Bob");
      rooms.handle(screen, {
        type: "settings",
        settings: {
          maxPlayers: 8,
          rounds: 10,
          turns: "live",
          maxWind: 0,
          cash: 0,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: false,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false
        }
      });
      rooms.handle(screen, { type: "start" });
      return { screen, ann, bob };
    };
    const types = (of: Member) => of.messages.map((message) => message.type);

    it("is not sent before the game has started", () => {
      const screen = createRoom();
      joinRoom(screen, "Ann");
      expect(types(screen)).not.toContain("field");
    });

    it("is sent to the screen when the game starts, with a tank for each player", () => {
      const { screen, ann } = startGame();

      const { field } = last(screen, "field");
      expect(field.terrain).toHaveLength(field.width);
      expect(field.tanks.map((tank) => tank.id)).toEqual([0, 1]);
      // A controller does not show the field
      expect(types(ann)).not.toContain("field");
    });

    it("is set up by the scene of the tutorial, when one is given, before anything of it is told", () => {
      rooms.shutdown();
      const rounds: number[] = [];
      rooms = createRooms({
        kit: true,
        shopTime: 0,
        scene: (field, round) => {
          rounds.push(round);
          field.wind = 33;
          field.tanks.forEach((tank) => (tank.x = 100 + tank.id * 500));
        }
      });
      const { screen } = startGame();

      const { field } = last(screen, "field");
      expect(rounds).toEqual([1]);
      expect(field.wind).toBe(33);
      expect(field.tanks.map((tank) => tank.x)).toEqual([100, 600]);
      expect(state(screen).wind).toBe(33);
    });

    it("is also made when the game starts by itself", () => {
      const screen = createRoom();
      rooms.handle(screen, {
        type: "settings",
        settings: {
          maxPlayers: 2,
          rounds: 10,
          turns: "live",
          maxWind: 0,
          cash: 0,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: false,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false
        }
      });
      joinRoom(screen, "Ann");
      joinRoom(screen, "Bob");
      expect(last(screen, "field").field.tanks).toHaveLength(2);
    });

    it("tells each player the aim of its own tank, and not that of the others", () => {
      const { screen, ann, bob } = startGame();
      const [first, second] = last(screen, "field").field.tanks;

      const aims = (of: Member) => of.messages.filter((message) => message.type === "aim");
      expect(aims(ann)).toEqual([{ type: "aim", id: 0, angle: first.angle, power: first.power }]);
      expect(aims(bob)).toEqual([{ type: "aim", id: 1, angle: second.angle, power: second.power }]);
    });

    it("turns the turret of the tank of a player and tells the screen, not the player", () => {
      const { screen, ann, bob } = startGame();
      const before = ann.messages.length;

      rooms.handle(ann, { type: "aim", angle: 33 });
      expect(last(screen, "aim")).toEqual({ type: "aim", id: 0, angle: 33, power: 500 });
      rooms.handle(ann, { type: "aim", power: 720 });
      expect(last(screen, "aim")).toEqual({ type: "aim", id: 0, angle: 33, power: 720 });
      rooms.handle(bob, { type: "aim", angle: 100, power: 10 });
      expect(last(screen, "aim")).toEqual({ type: "aim", id: 1, angle: 100, power: 10 });

      expect(ann.messages).toHaveLength(before);
    });

    it("refuses an aim before the game, and from those who are not players", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      rooms.handle(ann, { type: "aim", angle: 33 });
      expect(errors(ann)).toEqual([{ type: "error", code: "wrong-phase", re: "aim" }]);

      rooms.handle(screen, { type: "aim", angle: 33 });
      expect(errors(screen)).toEqual([{ type: "error", code: "not-allowed", re: "aim" }]);
      const outsider = member("outsider");
      rooms.handle(outsider, { type: "aim", angle: 33 });
      expect(errors(outsider)).toEqual([{ type: "error", code: "not-allowed", re: "aim" }]);
    });

    it("gives a screen that returns the field as it is now", () => {
      const { screen, ann } = startGame();
      rooms.handle(ann, { type: "aim", angle: 33, power: 720 });
      const { room, hostKey } = last(screen, "created");
      rooms.disconnect(screen);

      // What happens while the screen is away is not lost
      rooms.handle(ann, { type: "aim", angle: 34 });
      const again = member("screen again");
      rooms.handle(again, { type: "host", room, hostKey });

      expect(types(again)).toEqual(["created", "room", "token", "field"]);
      expect(last(again, "field").field.tanks[0]).toMatchObject({ id: 0, angle: 34, power: 720 });
      expect(last(again, "field").field.terrain).toEqual(last(screen, "field").field.terrain);
    });

    it("gives a screen that returns the dirt that Napalm blackened while it was away", () => {
      const { screen, ann } = startGame();
      const { room, hostKey } = last(screen, "created");
      rooms.disconnect(screen);
      rooms.handle(ann, { type: "weapon", weapon: "napalm" });
      rooms.handle(ann, { type: "aim", angle: 85, power: 300 });
      rooms.handle(ann, { type: "fire" });
      vi.advanceTimersByTime(15000);

      const again = member("screen again");
      rooms.handle(again, { type: "host", room, hostKey });
      const burnt = last(again, "field").field.burnt;
      expect(burnt).toBeDefined();
      expect(burnt!.some((marks: number[]) => marks.length > 0)).toBe(true);
    });

    it("gives a controller that returns the aim of its tank", () => {
      const { ann } = startGame();
      rooms.handle(ann, { type: "aim", angle: 33, power: 720 });
      const { room, playerKey } = last(ann, "joined");
      rooms.disconnect(ann);

      const again = member("Ann again");
      rooms.handle(again, { type: "resume", room, playerKey });
      expect(types(again)).toEqual(["joined", "room", "aim", "reload", "energy", "weapons"]);
      expect(last(again, "aim")).toEqual({ type: "aim", id: 0, angle: 33, power: 720 });
    });

    it("takes away the tank of a player who leaves or is removed", () => {
      const { screen, ann } = startGame();
      rooms.handle(ann, { type: "leave" });
      expect(last(screen, "field").field.tanks.map((tank) => tank.id)).toEqual([1]);

      rooms.handle(screen, { type: "kick", id: 1 });
      expect(last(screen, "field").field.tanks).toEqual([]);
    });

    it("keeps the tank of a player whose connection is lost", () => {
      const { screen, ann } = startGame();
      const fields = screen.messages.filter((message) => message.type === "field").length;
      rooms.disconnect(ann);
      expect(screen.messages.filter((message) => message.type === "field")).toHaveLength(fields);
      expect(last(screen, "field").field.tanks).toHaveLength(2);
    });
  });

  describe("firing", () => {
    const startGame = () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      const bob = joinRoom(screen, "Bob");
      rooms.handle(screen, {
        type: "settings",
        settings: {
          maxPlayers: 8,
          rounds: 10,
          turns: "live",
          maxWind: 0,
          cash: 0,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: false,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false
        }
      });
      rooms.handle(screen, { type: "start" });
      return { screen, ann, bob };
    };
    const of = <Type extends ServerMessage["type"]>(member: Member, type: Type) =>
      member.messages.filter((message) => message.type === type) as Extract<ServerMessage, { type: Type }>[];
    /** Aims straight up at low power, so that the shot comes down on the tank that fires it and takes some of its energy. */
    const aimBeside = (who: Member) => {
      rooms.handle(who, { type: "aim", angle: 90, power: 100 });
    };

    it("sends a projectile into the air, which the screen is told about until it is gone", () => {
      const { screen, ann, bob } = startGame();
      const tank = last(screen, "field").field.tanks[0];
      rooms.handle(ann, { type: "fire" });

      vi.advanceTimersByTime(50);
      const [first] = of(screen, "shots");
      expect(first.shots).toEqual([
        { id: 1, owner: 0, weapon: "baby-missile", x: expect.any(Number), y: expect.any(Number) }
      ]);
      // It has left upwards from the tank
      expect(first.shots[0].y).toBeLessThan(tank.y);

      vi.advanceTimersByTime(60000);
      const snapshots = of(screen, "shots");
      expect(snapshots.length).toBeGreaterThan(10);
      expect(snapshots[snapshots.length - 1].shots).toEqual([]);
      // Only the last one is empty, and nothing is sent after it
      expect(snapshots.filter((snapshot) => snapshot.shots.length === 0)).toHaveLength(1);
      vi.advanceTimersByTime(60000);
      expect(of(screen, "shots")).toHaveLength(snapshots.length);

      // The controllers do not show the field
      for (const controller of [ann, bob]) {
        expect(of(controller, "shots")).toEqual([]);
        expect(of(controller, "explode")).toEqual([]);
        expect(of(controller, "terrain")).toEqual([]);
      }
    });

    it("tells the screen about the explosion and the change of the terrain", () => {
      const { screen, ann } = startGame();
      aimBeside(ann);
      rooms.handle(ann, { type: "fire" });
      vi.advanceTimersByTime(60000);

      const [explosion] = of(screen, "explode");
      const changes = of(screen, "terrain");
      const terrain = changes.find((message) => message.changes.some((op) => op.op === "carve"))!;
      const tank = terrain.tanks[0];
      expect(Math.abs(explosion.x - tank.x)).toBeLessThan(50);
      expect(terrain.changes).toEqual([{ op: "carve", x: explosion.x, y: explosion.y, r: explosion.radius }]);
      expect(changes.flatMap((message) => message.changes)).toEqual([...terrain.changes, { op: "settle" }]);
      // The tanks come with the change: the one beside the explosion has lost energy, the other has not
      expect(terrain.tanks.map((moved) => moved.id)).toEqual([0, 1]);
      expect(terrain.tanks[0].energy).toBeLessThan(100);
      expect(terrain.tanks[1].energy).toBe(100);
    });

    it("gives a screen that returns the terrain as it is after the explosions", () => {
      const { screen, ann } = startGame();
      aimBeside(ann);
      rooms.handle(ann, { type: "fire" });
      vi.advanceTimersByTime(60000);
      const [explosion] = of(screen, "explode");
      const { room, hostKey } = last(screen, "created");

      const again = member("screen again");
      rooms.handle(again, { type: "host", room, hostKey });
      const { field } = last(again, "field");
      // There is a crater where the explosion was
      expect(field.terrain[explosion.x][0]).toBeGreaterThan(explosion.y);
      expect(field.tanks[0].y).toBe(of(screen, "terrain")[0].tanks[0].y);
    });

    it("gives everyone a bundle of each weapon at the start of a game, and the Baby Missile to fire", () => {
      const { ann } = startGame();
      const weapons = last(ann, "weapons");
      expect(weapons.selected).toBe("baby-missile");
      expect(weapons.counts).toMatchObject({ missile: 5, nuke: 1, tracer: 20 });
      expect(weapons.counts["baby-missile"]).toBeUndefined();
    });

    it("lets a player choose a weapon it has, and fires it", () => {
      const { screen, ann } = startGame();
      rooms.handle(ann, { type: "weapon", weapon: "missile" });
      expect(last(ann, "weapons").selected).toBe("missile");

      aimBeside(ann);
      rooms.handle(ann, { type: "fire" });
      // One less, and the same weapon is still chosen
      expect(last(ann, "weapons")).toMatchObject({ selected: "missile", counts: { missile: 4 } });
      vi.advanceTimersByTime(50);
      expect(of(screen, "shots")[0].shots[0].weapon).toBe("missile");
      vi.advanceTimersByTime(5000);
      expect(last(screen, "explode")).toMatchObject({ radius: 40, weapon: "missile" });
    });

    it("fires three missiles at a time from a triple turret, for one of them, and one of anything else", () => {
      const screen = createRoom();
      const ann = member("Ann");
      rooms.handle(ann, { type: "join", token: last(screen, "token").token, name: "Ann", tank: "triple" });
      joinRoom(screen, "Bob");
      expect(state(screen).players.map((player) => player.tank)).toEqual(["triple", "tank"]);
      rooms.handle(screen, { type: "settings", settings: { ...state(screen).settings, turns: "live" } });
      rooms.handle(screen, { type: "start" });

      rooms.handle(ann, { type: "weapon", weapon: "missile" });
      rooms.handle(ann, { type: "aim", angle: 60, power: 500 });
      rooms.handle(ann, { type: "fire" });
      expect(last(ann, "weapons").counts.missile).toBe(4);
      vi.advanceTimersByTime(50);
      const shots = of(screen, "shots")[0].shots;
      expect(shots.map((shot) => shot.weapon)).toEqual(["missile", "missile", "missile"]);
      // The other two leave from the barrels to each side of the middle one, each from its own (issue 165)
      const [aimed, left, right] = shots;
      expect(left.x).toBeLessThan(aimed.x);
      expect(right.x).toBeGreaterThan(aimed.x);

      vi.advanceTimersByTime(10000);
      rooms.handle(ann, { type: "weapon", weapon: "nuke" });
      rooms.handle(ann, { type: "fire" });
      vi.advanceTimersByTime(50);
      expect(last(screen, "shots").shots.filter((shot) => shot.owner === 0)).toHaveLength(1);
    });

    it("puts each tank on the field as wide as its type", () => {
      const screen = createRoom();
      const ann = member("Ann");
      rooms.handle(ann, { type: "join", token: last(screen, "token").token, name: "Ann", tank: "bunker" });
      const bob = member("Bob");
      rooms.handle(bob, { type: "join", token: last(screen, "token").token, name: "Bob", tank: "heavy" });
      joinRoom(screen, "Cat");
      rooms.handle(screen, { type: "start" });
      expect(last(screen, "field").field.tanks.map((tank) => tank.width)).toEqual([
        TANK_WIDTHS.bunker,
        TANK_WIDTHS.heavy,
        TANK_WIDTHS.tank
      ]);
      expect(TANK_WIDTHS.bunker).toBeLessThan(TANK_WIDTHS.tank);
      expect(TANK_WIDTHS.heavy).toBeGreaterThan(TANK_WIDTHS.tank);
    });

    it("goes back to the Baby Missile when the last one of a weapon is fired", () => {
      const { ann } = startGame();
      rooms.handle(ann, { type: "weapon", weapon: "nuke" });
      rooms.handle(ann, { type: "aim", power: 0 });
      // Nothing was fired yet: the nuke is still there
      expect(last(ann, "weapons").counts.nuke).toBe(1);
      rooms.handle(ann, { type: "aim", angle: 90, power: 1000 });
      rooms.handle(ann, { type: "fire" });
      const weapons = last(ann, "weapons");
      expect(weapons.selected).toBe("baby-missile");
      expect(weapons.counts.nuke).toBeUndefined();

      rooms.handle(ann, { type: "weapon", weapon: "nuke" });
      expect(errors(ann)).toEqual([{ type: "error", code: "no-weapon", re: "weapon" }]);
      expect(last(ann, "weapons").selected).toBe("baby-missile");
    });

    it("refuses a weapon that does not exist or that the player has none of, and one chosen outside a game", () => {
      const { screen, ann } = startGame();
      rooms.handle(ann, { type: "weapon", weapon: "death-ray" });
      rooms.handle(ann, { type: "weapon", weapon: "tracer" });
      for (let shot = 0; shot < 20; shot++) {
        rooms.handle(ann, { type: "fire" });
        vi.advanceTimersByTime(1000);
      }
      rooms.handle(ann, { type: "weapon", weapon: "tracer" });
      rooms.handle(screen, { type: "weapon", weapon: "missile" });
      expect(errors(ann)).toEqual([
        { type: "error", code: "no-weapon", re: "weapon" },
        { type: "error", code: "no-weapon", re: "weapon" }
      ]);
      expect(errors(screen)).toEqual([{ type: "error", code: "not-allowed", re: "weapon" }]);

      const lobby = createRoom();
      const cid = joinRoom(lobby, "Cid");
      rooms.handle(cid, { type: "weapon", weapon: "missile" });
      expect(errors(cid)).toEqual([{ type: "error", code: "wrong-phase", re: "weapon" }]);
    });

    it("reloads longer after a bigger weapon", () => {
      const { ann } = startGame();
      // Dirt, which does not harm the tank it falls on
      rooms.handle(ann, { type: "weapon", weapon: "ton-of-dirt" });
      rooms.handle(ann, { type: "fire" });
      expect(last(ann, "reload")).toEqual({ type: "reload", time: 12000 });
      vi.advanceTimersByTime(11000);
      rooms.handle(ann, { type: "fire" });
      expect(errors(ann)).toEqual([{ type: "error", code: "reloading", re: "fire" }]);
    });

    it("tells a controller that returns its weapons, and keeps them over the rounds", () => {
      const { screen, ann } = startGame();
      rooms.handle(ann, { type: "weapon", weapon: "tracer" });
      rooms.handle(ann, { type: "fire" });
      rooms.disconnect(ann);
      const again = member("Ann again");
      rooms.handle(again, { type: "resume", room: state(screen).room, playerKey: last(ann, "joined").playerKey });
      expect(last(again, "weapons")).toMatchObject({ selected: "tracer", counts: { tracer: 19, missile: 5 } });
    });

    it("shows a digger eating its way into the dirt, and the bombs of a Funky Bomb as parts of it", () => {
      const { screen, ann } = startGame();
      rooms.handle(ann, { type: "weapon", weapon: "heavy-digger" });
      rooms.handle(ann, { type: "aim", angle: 80, power: 300 });
      rooms.handle(ann, { type: "fire" });
      vi.advanceTimersByTime(10000);
      // The tunnels are told as they are dug, in a tenth of a second, and the heads are among the shots
      const digs = all(screen, "terrain").filter((message) => message.changes.some((change) => change.op === "carve"));
      expect(digs.length).toBeGreaterThan(0);
      expect(all(screen, "shots").some((message) => message.shots.length === 7)).toBe(true);
      expect(last(screen, "shots").shots).toEqual([]);
      // The digger is told as flying until it lands, and what digs after that as landed: its path is not traced
      const told = all(screen, "shots").flatMap((message) => message.shots);
      const landing = told.findIndex((shot) => shot.landed);
      expect(landing).toBeGreaterThan(0);
      expect(told.slice(landing).every((shot) => shot.landed === true)).toBe(true);

      rooms.handle(ann, { type: "weapon", weapon: "funky-bomb" });
      rooms.handle(ann, { type: "aim", angle: 85, power: 300 });
      rooms.handle(ann, { type: "fire" });
      expect(errors(ann)).toEqual([]);
      vi.advanceTimersByTime(15000);
      const parts = all(screen, "shots").flatMap((message) => message.shots.flatMap((shot) => shot.part ?? []));
      // Five to ten bombs, as many as this one happens to throw
      const bombs = new Set(parts).size;
      expect(bombs).toBeGreaterThanOrEqual(5);
      expect(bombs).toBeLessThanOrEqual(10);
      const blasts = all(screen, "explode").filter((message) => message.weapon === "funky-bomb");
      expect(
        blasts
          .map((blast) => blast.part)
          .filter((part) => part !== undefined)
          .sort((a, b) => a - b)
      ).toEqual(Array.from({ length: bombs }, (_, part) => part));
      // The last, large ball is told as an explosion of the weapon, twice as large as the first. While it waits
      // for the bombs it is not in the air: only the Funky Bomb and its bombs are told as projectiles
      const whole = blasts.filter((blast) => blast.part === undefined);
      expect(whole.map((blast) => blast.radius)).toEqual([40, 80]);
      expect(blasts[blasts.length - 1]).toMatchObject({ x: whole[0].x, y: whole[0].y, radius: 80 });
      const funky = all(screen, "shots").flatMap((message) =>
        message.shots.filter((shot) => shot.weapon === "funky-bomb")
      );
      expect(new Set(funky.map((shot) => shot.id)).size).toBe(1 + bombs);
    });

    it("tells a roller as landed once it rolls, so that only its flight is traced", () => {
      const { screen, ann } = startGame();
      rooms.handle(ann, { type: "weapon", weapon: "baby-roller" });
      rooms.handle(ann, { type: "aim", angle: 80, power: 300 });
      rooms.handle(ann, { type: "fire" });
      vi.advanceTimersByTime(15000);
      const told = all(screen, "shots").flatMap((message) => message.shots);
      const landing = told.findIndex((shot) => shot.landed);
      // It flies first, and from where it lands on it is told as landed until it goes off
      expect(landing).toBeGreaterThan(0);
      expect(told.slice(landing).every((shot) => shot.landed === true)).toBe(true);
      expect(all(screen, "explode").some((message) => message.weapon === "baby-roller")).toBe(true);
    });

    it("tells where napalm burns and how deep, all at once, and pours liquid dirt a little at a time", () => {
      const { screen, ann } = startGame();
      rooms.handle(ann, { type: "weapon", weapon: "napalm" });
      rooms.handle(ann, { type: "aim", angle: 85, power: 300 });
      rooms.handle(ann, { type: "fire" });
      vi.advanceTimersByTime(15000);
      // All of it spills at once, as in the original
      expect(all(screen, "burn")).toHaveLength(1);
      // The tanks are told again when it has burned, with the dirt it blackened: their energy is shown from that
      const after = last(screen, "terrain");
      const burn = last(screen, "burn");
      expect(after.changes).toEqual([{ op: "scorch", x: burn.x, depths: burn.depths }]);
      expect(after.tanks).toHaveLength(2);
      expect(burn.weapon).toBe("napalm");
      expect(burn.depths.reduce((sum, depth) => sum + depth, 0)).toBeGreaterThan(0);
      expect(burn.depths[0]).toBeGreaterThan(0);
      expect(burn.depths[burn.depths.length - 1]).toBeGreaterThan(0);

      rooms.handle(ann, { type: "weapon", weapon: "liquid-dirt" });
      rooms.handle(ann, { type: "fire" });
      vi.advanceTimersByTime(15000);
      const pours = all(screen, "terrain").filter((message) => message.changes.some((change) => change.op === "pour"));
      expect(pours.length).toBeGreaterThan(10);
      expect(last(screen, "shots").shots).toEqual([]);
    });

    it("leaves dirt hanging in the air when the room is set to, until an Earth Disrupter brings it down", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      joinRoom(screen, "Bob");
      const settings = { ...state(screen).settings, turns: "live" as const, maxWind: 0 };
      rooms.handle(screen, { type: "settings", settings: { ...settings, suspendDirt: 100 } });
      rooms.handle(screen, { type: "start" });

      rooms.handle(ann, { type: "weapon", weapon: "riot-charge" });
      rooms.handle(ann, { type: "fire" });
      vi.advanceTimersByTime(4000);
      const dug = last(screen, "terrain").changes;
      expect(dug.length).toBeGreaterThan(1);
      expect(dug.every((change) => change.op === "carve")).toBe(true);

      rooms.handle(ann, { type: "weapon", weapon: "earth-disrupter" });
      rooms.handle(ann, { type: "aim", angle: 90, power: 100 });
      rooms.handle(ann, { type: "fire" });
      vi.advanceTimersByTime(8000);
      expect(last(screen, "explode").weapon).toBe("earth-disrupter");
      expect(last(screen, "terrain").changes).toEqual([{ op: "settle" }]);
    });

    it("changes the wind a little after every shot when the room is set to, and tells it to everyone", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      joinRoom(screen, "Bob");
      const settings = { ...state(screen).settings, turns: "live" as const, maxWind: 200 };
      rooms.handle(screen, { type: "settings", settings: { ...settings, changingWind: true } });
      rooms.handle(screen, { type: "start" });

      const winds = [state(ann).wind];
      for (let shot = 0; shot < 12; shot++) {
        // Tracers, which harm nobody
        rooms.handle(ann, { type: "weapon", weapon: "tracer" });
        rooms.handle(ann, { type: "aim", angle: 90, power: 200 });
        rooms.handle(ann, { type: "fire" });
        vi.advanceTimersByTime(8000);
        winds.push(state(ann).wind);
      }
      const changes = winds.slice(1).map((wind, index) => wind - winds[index]);
      expect(changes.some((change) => change !== 0)).toBe(true);
      for (const change of changes) expect(Math.abs(change)).toBeLessThanOrEqual(5);
      for (const wind of winds) expect(Math.abs(wind)).toBeLessThanOrEqual(200);
    });

    it("keeps the wind of a round as it is unless the room is set to change it", () => {
      const { screen, ann } = startGame();
      rooms.handle(screen, { type: "lobby" });
      const before = state(ann).wind;
      rooms.handle(ann, { type: "weapon", weapon: "tracer" });
      rooms.handle(ann, { type: "fire" });
      vi.advanceTimersByTime(8000);
      expect(state(ann).wind).toBe(before);
    });

    it("gives the field the walls the room is set to", () => {
      const screen = createRoom();
      joinRoom(screen, "Ann");
      joinRoom(screen, "Bob");
      rooms.handle(screen, { type: "settings", settings: { ...state(screen).settings, walls: "rubber" } });
      rooms.handle(screen, { type: "start" });
      expect(last(screen, "field").field.walls).toBe("rubber");
      expect(state(screen).walls).toBe("rubber");
    });

    it("draws the walls of each round with random walls, and the same as the field shows", () => {
      const screen = createRoom();
      joinRoom(screen, "Ann");
      joinRoom(screen, "Bob");
      rooms.handle(screen, { type: "settings", settings: { ...state(screen).settings, walls: "random" } });
      rooms.handle(screen, { type: "start" });
      const walls = last(screen, "field").field.walls;
      expect(WALL_MODES).toContain(walls);
      expect(state(screen).walls).toBe(walls);
    });

    it("draws other walls after every shot with erratic walls, and tells them", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      const bob = joinRoom(screen, "Bob");
      rooms.handle(screen, { type: "settings", settings: { ...state(screen).settings, walls: "erratic" } });
      rooms.handle(screen, { type: "start" });
      const seen = new Set([state(screen).walls]);
      for (let shot = 0; shot < 12; shot++) {
        const turn = state(screen).turn?.player;
        if (turn === undefined) break;
        const shooter = turn === state(ann).players.find((player) => player.name === "Ann")!.id ? ann : bob;
        rooms.handle(shooter, { type: "aim", angle: 90, power: 50 });
        rooms.handle(shooter, { type: "fire" });
        vi.advanceTimersByTime(8000);
        seen.add(state(screen).walls);
      }
      expect(seen.size).toBeGreaterThan(1);
      for (const walls of seen) expect(WALL_MODES).toContain(walls);
    });

    it("makes the field of the size the room is set to, with every tank on it", () => {
      for (const [fieldSize, width, height] of [
        ["small", 640, 360],
        ["medium", 960, 540],
        ["large", 1280, 720],
        ["huge", 1600, 900]
      ] as const) {
        const screen = createRoom();
        joinRoom(screen, "Ann");
        joinRoom(screen, "Bob");
        rooms.handle(screen, { type: "settings", settings: { ...state(screen).settings, fieldSize } });
        rooms.handle(screen, { type: "start" });
        const { field } = last(screen, "field");
        expect([field.width, field.height, field.terrain.length]).toEqual([width, height, width]);
        for (const tank of field.tanks) {
          expect(tank.x).toBeGreaterThanOrEqual(40);
          expect(tank.x).toBeLessThanOrEqual(width - 40);
          expect(tank.y).toBeLessThan(height);
        }
      }
    });

    it("makes the land from the bumpiness, the slope and Flatten Peaks of the room, or draws them with Random Land", () => {
      const landOf = (settings: Partial<RoomState["settings"]>) => {
        const screen = createRoom();
        joinRoom(screen, "Ann");
        joinRoom(screen, "Bob");
        rooms.handle(screen, { type: "settings", settings: { ...state(screen).settings, ...settings } });
        rooms.handle(screen, { type: "start" });
        return last(screen, "field").field.terrain.map((column) => column[0]);
      };
      const defaults = landOf({});
      // The same seed every time: only the settings make the land differ
      expect(landOf({})).toEqual(defaults);
      const flat = landOf({ bumpiness: 0, slope: 0 });
      expect(Math.max(...flat) - Math.min(...flat)).toBeLessThanOrEqual(1);
      const flattened = landOf({ slope: 100, flattenPeaks: true });
      // Steeper only at the edges of the level spots of the two tanks
      const steps = flattened.filter((top, x) => x > 0 && Math.abs(top - flattened[x - 1]) > 1);
      expect(steps.length).toBeLessThanOrEqual(4);
      // With Random Land the three are drawn, and what they are set to does not matter
      const random = landOf({ randomLand: true, bumpiness: 0, slope: 0 });
      expect(random).not.toEqual(defaults);
      expect(Math.max(...random) - Math.min(...random)).toBeGreaterThan(1);
    });

    it("makes a field with a ceiling under the Cavern sky, with the tanks on the ground under it", () => {
      const screen = createRoom();
      joinRoom(screen, "Ann");
      joinRoom(screen, "Bob");
      rooms.handle(screen, { type: "settings", settings: { ...state(screen).settings, sky: "cavern" } });
      rooms.handle(screen, { type: "start" });
      const { field } = last(screen, "field");
      expect(field.scenery?.sky).toBe("cavern");
      expect(field.terrain.every((column) => column[0] === 0 && column.length === 4)).toBe(true);
      for (const tank of field.tanks) expect(tank.y).toBe(field.terrain[tank.x][2]);
    });

    it("makes a scanned mountain of the land as often as the room is set to", () => {
      const sceneryOf = (scannedMountains: number) => {
        const screen = createRoom();
        joinRoom(screen, "Ann");
        joinRoom(screen, "Bob");
        rooms.handle(screen, {
          type: "settings",
          settings: { ...state(screen).settings, sky: "plain", scannedMountains }
        });
        rooms.handle(screen, { type: "start" });
        return last(screen, "field").field;
      };
      const always = sceneryOf(100);
      expect(always.scenery?.mountain).toBeDefined();
      // The steps of a pixel of the original that the outline of a mountain has
      const tops = always.terrain.map((column) => column[0]);
      expect(tops.filter((top, x) => x % 2 === 1 && top !== tops[x - 1]).length).toBeLessThan(10);
      expect(sceneryOf(0).scenery?.mountain).toBeUndefined();
    });

    it("draws the form of the land of each round with its scenery, and makes the land of that form (issue 467)", () => {
      rooms.shutdown();
      const fieldOf = (seed: number, form?: LandForm) => {
        rooms = createRooms({ kit: true, shopTime: 0, seed, form });
        const screen = createRoom();
        joinRoom(screen, "Ann");
        joinRoom(screen, "Bob");
        const settings = { ...state(screen).settings, sky: "plain" as const, scannedMountains: 0 };
        rooms.handle(screen, { type: "settings", settings });
        rooms.handle(screen, { type: "start" });
        const { field } = last(screen, "field");
        rooms.shutdown();
        return field;
      };
      const forms = new Set<LandForm | undefined>();
      for (let seed = 1; seed <= 40; seed++) {
        const field = fieldOf(seed);
        forms.add(field.scenery?.form);
        for (const tank of field.tanks) expect(tank.y).toBe(field.terrain[tank.x][0]);
      }
      expect(forms.size).toBeGreaterThan(4);
      expect(forms.has(undefined)).toBe(false);
      // The same seed with another form has another land
      const [classic, dunes] = [fieldOf(3, "classic"), fieldOf(3, "dunes")];
      expect(classic.scenery?.form).toBe("classic");
      expect(dunes.scenery?.form).toBe("dunes");
      expect(dunes.terrain).not.toEqual(classic.terrain);
      rooms = createRooms({ kit: true, shopTime: 0 });
    });

    it("gives the field the size of the explosions the room is set to", () => {
      const screen = createRoom();
      joinRoom(screen, "Ann");
      joinRoom(screen, "Bob");
      rooms.handle(screen, { type: "settings", settings: { ...state(screen).settings, scale: "large" } });
      rooms.handle(screen, { type: "start" });
      expect(last(screen, "field").field.scale).toBe("large");
    });

    it("gives the field the sky the room is set to, and tells how the projectiles look", () => {
      const screen = createRoom();
      joinRoom(screen, "Ann");
      joinRoom(screen, "Bob");
      rooms.handle(screen, {
        type: "settings",
        settings: { ...state(screen).settings, sky: "black", bombIcon: "small" }
      });
      rooms.handle(screen, { type: "start" });
      expect(last(screen, "field").field.scenery?.sky).toBe("black");
      expect(last(screen, "field").field.bombIcon).toBe("small");
    });

    it("draws a wind for each round, within what the room allows, and tells it to everyone", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      joinRoom(screen, "Bob");
      expect(state(screen).wind).toBe(0);
      rooms.handle(screen, {
        type: "settings",
        settings: {
          maxPlayers: 8,
          rounds: 10,
          turns: "live",
          maxWind: 500,
          cash: 0,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: false,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false
        }
      });
      rooms.handle(screen, { type: "start" });

      const { wind } = state(ann);
      expect(Number.isInteger(wind)).toBe(true);
      expect(wind).not.toBe(0);
      expect(Math.abs(wind)).toBeLessThanOrEqual(500);
      expect(state(screen).wind).toBe(wind);
      expect(last(screen, "field").field.wind).toBe(wind);
    });

    it("has a wind of at most 100 in a new room, half of the original, unless told otherwise", () => {
      const sent: ServerMessage[] = [];
      const other = new Rooms<string>(
        (_, message) => sent.push(message),
        () => {}
      );
      other.handle("screen", { type: "create", mode: "hotseat" });
      const room = sent.find((message) => message.type === "room") as Extract<ServerMessage, { type: "room" }>;
      expect(room.state.settings.maxWind).toBe(100);
      other.handle("screen", {
        type: "settings",
        settings: {
          ...room.state.settings,
          maxWind: 501,
          cash: 0,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: false,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false
        }
      } as never);
    });

    it("reloads for three seconds after a shot", () => {
      const { ann } = startGame();
      rooms.handle(ann, { type: "fire" });
      expect(last(ann, "reload")).toEqual({ type: "reload", time: 3000 });

      vi.advanceTimersByTime(2999);
      rooms.handle(ann, { type: "fire" });
      expect(errors(ann)).toEqual([{ type: "error", code: "reloading", re: "fire" }]);

      vi.advanceTimersByTime(1);
      rooms.handle(ann, { type: "fire" });
      expect(errors(ann)).toHaveLength(1);
      expect(of(ann, "reload")).toHaveLength(3);
    });

    it("lets every player have a projectile in the air at the same time", () => {
      const { screen, ann, bob } = startGame();
      rooms.handle(ann, { type: "fire" });
      rooms.handle(bob, { type: "fire" });
      vi.advanceTimersByTime(50);
      expect(last(screen, "shots").shots.map((shot) => [shot.id, shot.owner])).toEqual([
        [1, 0],
        [2, 1]
      ]);
    });

    it("tells a controller that returns how long its tank still reloads", () => {
      const { ann } = startGame();
      rooms.handle(ann, { type: "fire" });
      const { room, playerKey } = last(ann, "joined");
      rooms.disconnect(ann);
      vi.advanceTimersByTime(1000);

      const again = member("Ann again");
      rooms.handle(again, { type: "resume", room, playerKey });
      expect(last(again, "reload")).toEqual({ type: "reload", time: 2000 });

      vi.advanceTimersByTime(5000);
      const later = member("Ann later");
      rooms.handle(later, { type: "resume", room, playerKey });
      expect(last(later, "reload")).toEqual({ type: "reload", time: 0 });
    });

    it("keeps the projectiles flying while the screen is away", () => {
      const { screen, ann } = startGame();
      aimBeside(ann);
      rooms.handle(ann, { type: "fire" });
      const { room, hostKey } = last(screen, "created");
      const before = JSON.stringify(last(screen, "field").field.terrain);
      rooms.disconnect(screen);
      vi.advanceTimersByTime(60000);

      const again = member("screen again");
      rooms.handle(again, { type: "host", room, hostKey });
      // The shot has landed meanwhile: there is a crater, and the tank beside it has lost energy
      expect(JSON.stringify(last(again, "field").field.terrain)).not.toBe(before);
      expect(last(again, "field").field.tanks[0].energy).toBeLessThan(100);
      expect(of(again, "shots")).toEqual([]);
    });

    it("is refused before the game, and from those who are not players", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      rooms.handle(ann, { type: "fire" });
      rooms.handle(screen, { type: "fire" });
      expect(errors(ann)).toEqual([{ type: "error", code: "wrong-phase", re: "fire" }]);
      expect(errors(screen)).toEqual([{ type: "error", code: "not-allowed", re: "fire" }]);
    });
  });

  describe("damage and the rounds", () => {
    const startGame = () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      const bob = joinRoom(screen, "Bob");
      rooms.handle(screen, {
        type: "settings",
        settings: {
          maxPlayers: 8,
          rounds: 10,
          turns: "live",
          maxWind: 0,
          cash: 0,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: false,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false
        }
      });
      rooms.handle(screen, { type: "start" });
      return { screen, ann, bob };
    };
    const of = <Type extends ServerMessage["type"]>(member: Member, type: Type) =>
      member.messages.filter((message) => message.type === type) as Extract<ServerMessage, { type: Type }>[];
    /** Ann fires a Baby Missile straight up at low power: it comes down on her own tank and takes some of its energy. */
    const hitSelf = (ann: Member) => {
      rooms.handle(ann, { type: "aim", angle: 90, power: 100 });
      rooms.handle(ann, { type: "fire" });
      vi.advanceTimersByTime(3100);
    };
    /** Ann fires a Baby Nuke straight up at low power, so that it comes down on her own tank and destroys it. */
    const destroySelf = (ann: Member) => {
      rooms.handle(ann, { type: "weapon", weapon: "baby-nuke" });
      rooms.handle(ann, { type: "aim", angle: 90, power: 100 });
      rooms.handle(ann, { type: "fire" });
      untilStill();
    };

    it("tells the players the energy of their tanks at the start", () => {
      const { screen, ann, bob } = startGame();
      expect(of(ann, "energy")).toEqual([{ type: "energy", energy: 100, shield: 0 }]);
      expect(of(bob, "energy")).toEqual([{ type: "energy", energy: 100, shield: 0 }]);
      expect(last(screen, "field").field.tanks.map((tank) => tank.energy)).toEqual([100, 100]);
      expect(state(screen).round).toBe(1);
    });

    it("takes energy from a tank that is hit, and tells the player and the screen", () => {
      const { screen, ann, bob } = startGame();
      hitSelf(ann);

      const { energy } = last(ann, "energy");
      expect(energy).toBeLessThan(100);
      expect(energy).toBeGreaterThan(0);
      expect(last(screen, "terrain").tanks[0].energy).toBe(energy);
      expect(last(screen, "terrain").tanks[1].energy).toBe(100);
      expect(of(bob, "energy")).toHaveLength(1);
    });

    it("does not let a tank fire harder than its energy allows", () => {
      const { screen, ann } = startGame();
      hitSelf(ann);
      const { energy } = last(ann, "energy");

      rooms.handle(ann, { type: "aim", power: 1000 });
      expect(last(screen, "aim")).toMatchObject({ id: 0, power: energy * 10 });
    });

    it("ends the round when one tank is left, and starts the next one after a while", () => {
      const { screen, ann, bob } = startGame();
      destroySelf(ann);
      expect(last(ann, "energy").energy).toBe(0);

      const over = { type: "roundOver", round: 1, winner: 1 };
      for (const who of [screen, ann, bob]) expect(of(who, "roundOver")).toEqual([over]);

      // A destroyed tank does nothing, and nobody fires while the result is shown
      rooms.handle(ann, { type: "fire" });
      rooms.handle(ann, { type: "aim", angle: 10 });
      rooms.handle(bob, { type: "fire" });
      expect(errors(ann).slice(-2)).toEqual([
        { type: "error", code: "destroyed", re: "fire" },
        { type: "error", code: "destroyed", re: "aim" }
      ]);
      expect(errors(bob)).toEqual([{ type: "error", code: "wrong-phase", re: "fire" }]);

      // The result is shown for five seconds from the end of the round
      const fields = of(screen, "field").length;
      expect(state(screen).round).toBe(1);
      vi.advanceTimersByTime(5000);

      // A new round: a new terrain, and everyone is whole again
      expect(of(screen, "field")).toHaveLength(fields + 1);
      expect(state(screen).round).toBe(2);
      expect(last(screen, "field").field.tanks.map((tank) => tank.energy)).toEqual([100, 100]);
      expect(last(ann, "energy")).toEqual({ type: "energy", energy: 100, shield: 0 });
      expect(last(ann, "reload")).toEqual({ type: "reload", time: 0 });
      rooms.handle(ann, { type: "fire" });
      expect(errors(ann)).toHaveLength(2);
      expect(of(ann, "roundOver")).toHaveLength(1);
    });

    it("ends the round only when the destroyed tank has exploded", () => {
      const { screen, ann } = startGame();
      rooms.handle(ann, { type: "weapon", weapon: "baby-nuke" });
      rooms.handle(ann, { type: "aim", angle: 90, power: 100 });
      rooms.handle(ann, { type: "fire" });
      for (let ms = 0; ms < 10000 && last(ann, "energy").energy > 0; ms += 50) vi.advanceTimersByTime(50);
      expect(last(ann, "energy").energy).toBe(0);
      // Its turret spins for a while before it explodes, and the round goes on until then
      vi.advanceTimersByTime(1000);
      expect(all(screen, "roundOver")).toEqual([]);
      untilStill();
      expect(last(screen, "roundOver")).toMatchObject({ round: 1 });
    });

    it("counts the rounds each player has won", () => {
      const { screen, ann } = startGame();
      destroySelf(ann);
      expect(state(screen).players.map((player) => [player.name, player.wins])).toEqual([
        ["Ann", 0],
        ["Bob", 1]
      ]);
    });

    it("finishes the game after its last round, and goes back to the lobby when the screen says so", () => {
      const screen = createRoom();
      rooms.handle(screen, {
        type: "settings",
        settings: {
          maxPlayers: 8,
          rounds: 2,
          turns: "live",
          maxWind: 0,
          cash: 0,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: false,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false
        }
      });
      const ann = joinRoom(screen, "Ann");
      const bob = joinRoom(screen, "Bob");
      rooms.handle(screen, { type: "lobby" });
      expect(errors(screen)).toEqual([{ type: "error", code: "wrong-phase", re: "lobby" }]);
      rooms.handle(screen, { type: "start" });

      destroySelf(ann);
      vi.advanceTimersByTime(5000);
      expect(state(screen)).toMatchObject({ phase: "playing", round: 2 });
      destroySelf(bob);
      vi.advanceTimersByTime(5000);

      // No third round: the final results are shown, and nothing can be done on the field
      expect(state(ann)).toMatchObject({ phase: "finished", round: 2 });
      expect(state(ann).players.map((player) => player.wins)).toEqual([1, 1]);
      rooms.handle(ann, { type: "fire" });
      rooms.handle(ann, { type: "aim", angle: 10 });
      expect(errors(ann).slice(-2)).toEqual([
        { type: "error", code: "wrong-phase", re: "fire" },
        { type: "error", code: "wrong-phase", re: "aim" }
      ]);
      // The results stay while the players choose whether to play again (issue 263)
      vi.advanceTimersByTime(20000);
      expect(state(ann).phase).toBe("finished");

      rooms.handle(ann, { type: "lobby" });
      expect(errors(ann).pop()).toEqual({ type: "error", code: "not-allowed", re: "lobby" });
      rooms.handle(screen, { type: "lobby" });
      expect(state(ann)).toMatchObject({ phase: "lobby", round: 0 });
      expect(state(ann).players.map((player) => player.wins)).toEqual([0, 0]);

      // New players can join again, and a new game starts from the first round
      const cat = joinRoom(screen, "Cat");
      expect(last(cat, "joined").id).toBe(2);
      rooms.handle(screen, { type: "start" });
      expect(state(screen)).toMatchObject({ phase: "playing", round: 1 });
      expect(last(screen, "field").field.tanks).toHaveLength(3);
    });

    it("gives a controller that returns the energy of its tank", () => {
      const { ann } = startGame();
      hitSelf(ann);
      const { energy } = last(ann, "energy");
      const { room, playerKey } = last(ann, "joined");

      const again = member("Ann again");
      rooms.handle(again, { type: "resume", room, playerKey });
      expect(last(again, "energy")).toEqual({ type: "energy", energy, shield: 0 });
    });
  });

  describe("the turns of the classic mode", () => {
    /** A game of three in the classic mode, and its players in the order of their turns. */
    const startClassic = () => {
      const screen = createRoom();
      const players = ["Ann", "Bob", "Cat"].map((name) => joinRoom(screen, name));
      rooms.handle(screen, { type: "start" });
      const byId = (id: number) => players[id];
      return { screen, players, byId };
    };
    const whose = (screen: Member) => state(screen).turn?.player ?? null;
    /** Aims so that the shot lands far from every tank: steeply up at little power lands beside the tank itself. */
    const fireAway = (who: Member) => {
      rooms.handle(who, { type: "aim", angle: 90, power: 0 });
      rooms.handle(who, { type: "aim", angle: 45, power: 40 });
      rooms.handle(who, { type: "fire" });
    };

    it("is the mode of a new room, and gives the first turn to one of the players", () => {
      const { screen, players } = startClassic();
      expect(state(screen).settings.turns).toBe("classic");
      expect(state(screen).turn).toEqual({ player: expect.any(Number), time: 45000 });
      for (const player of players) expect(state(player).turn).toEqual(state(screen).turn);
    });

    it("lets only the player whose turn it is fire, once", () => {
      const { screen, players, byId } = startClassic();
      const first = whose(screen)!;
      for (const [id, player] of players.entries()) {
        if (id === first) continue;
        rooms.handle(player, { type: "fire" });
        expect(errors(player)).toEqual([{ type: "error", code: "not-your-turn", re: "fire" }]);
      }

      rooms.handle(byId(first), { type: "fire" });
      rooms.handle(byId(first), { type: "fire" });
      expect(errors(byId(first))).toEqual([{ type: "error", code: "not-your-turn", re: "fire" }]);
      // There is no reloading in the classic mode
      expect(byId(first).messages.filter((message) => message.type === "reload")).toHaveLength(1);
      // The clock of the turn stops when the shot is fired
      expect(state(screen).turn).toEqual({ player: first, time: 0 });
    });

    it("lets everyone turn their turret at any time", () => {
      const { screen, players } = startClassic();
      for (const player of players) rooms.handle(player, { type: "aim", angle: 33 });
      expect(last(screen, "field").field.tanks.map((tank) => tank.angle)).toEqual([33, 33, 33]);
    });

    it("passes the turn when the shot is over, to each player in an order that stays for the round", () => {
      const { screen, byId } = startClassic();
      const order: number[] = [];
      for (let turn = 0; turn < 6; turn++) {
        const player = whose(screen)!;
        order.push(player);
        fireAway(byId(player));
        // Not before the shot has landed
        expect(whose(screen)).toBe(player);
        vi.advanceTimersByTime(5000);
      }
      expect([...order.slice(0, 3)].sort()).toEqual([0, 1, 2]);
      expect(order.slice(3)).toEqual(order.slice(0, 3));
    });

    it("passes the turn from tank to tank from the left to the right, from the one drawn to go first, as in the original", () => {
      const { screen, byId } = startClassic();
      const across = [...last(screen, "field").field.tanks].sort((a, b) => a.x - b.x).map((tank) => tank.id);
      const order: number[] = [];
      for (let turn = 0; turn < 3; turn++) {
        const player = whose(screen)!;
        order.push(player);
        fireAway(byId(player));
        vi.advanceTimersByTime(5000);
      }
      const from = across.indexOf(order[0]);
      expect(order).toEqual([...across.slice(from), ...across.slice(0, from)]);
    });

    it("passes the turn after a riot charge too, which is not a projectile: the dirt changes at once", () => {
      const { screen, byId } = startClassic();
      const player = whose(screen)!;
      rooms.handle(byId(player), { type: "weapon", weapon: "riot-charge" });
      rooms.handle(byId(player), { type: "fire" });
      expect(last(byId(player), "weapons").counts["riot-charge"]).toBe(9);
      vi.advanceTimersByTime(500);
      expect(last(screen, "explode").weapon).toBe("riot-charge");
      expect(last(screen, "shots").shots).toEqual([]);
      expect(whose(screen)).not.toBe(player);
    });

    it("skips the turn of a player who does not fire in time", () => {
      const { screen } = startClassic();
      const first = whose(screen)!;
      vi.advanceTimersByTime(44999);
      expect(state(screen).turn).toEqual({ player: first, time: 45000 });
      vi.advanceTimersByTime(1);
      expect(whose(screen)).not.toBe(first);
      expect(state(screen).turn!.time).toBe(45000);
    });

    it("skips the players whose tanks have been destroyed", () => {
      const { screen, byId } = startClassic();
      const first = whose(screen)!;
      // The first one destroys itself: a shot straight up comes down on the tank
      rooms.handle(byId(first), { type: "weapon", weapon: "baby-nuke" });
      rooms.handle(byId(first), { type: "aim", angle: 90, power: 100 });
      rooms.handle(byId(first), { type: "fire" });
      untilStill();

      const second = whose(screen)!;
      expect(second).not.toBe(first);
      fireAway(byId(second));
      vi.advanceTimersByTime(5000);
      const third = whose(screen)!;
      expect([first, second]).not.toContain(third);
      fireAway(byId(third));
      vi.advanceTimersByTime(5000);
      expect(whose(screen)).toBe(second);
    });

    it("passes the turn when the player whose turn it is leaves or is removed", () => {
      const { screen, byId } = startClassic();
      const first = whose(screen)!;
      rooms.handle(byId(first), { type: "leave" });
      const second = whose(screen)!;
      expect(second).not.toBe(first);
      rooms.handle(screen, { type: "kick", id: second });
      expect([first, second]).not.toContain(whose(screen));
    });

    it("takes the turn away when the round ends, and gives a first turn in the next round", () => {
      const screen = createRoom();
      const players = [joinRoom(screen, "Ann"), joinRoom(screen, "Bob")];
      rooms.handle(screen, { type: "start" });
      const first = whose(screen)!;
      rooms.handle(players[first], { type: "weapon", weapon: "baby-nuke" });
      rooms.handle(players[first], { type: "aim", angle: 90, power: 100 });
      rooms.handle(players[first], { type: "fire" });
      untilStill();

      expect(last(screen, "roundOver")).toEqual({ type: "roundOver", round: 1, winner: 1 - first });
      expect(state(screen).turn).toBeNull();
      vi.advanceTimersByTime(5000);
      expect(state(screen)).toMatchObject({ round: 2, turn: { time: 45000 } });
    });

    it("tells a player who returns whose turn it is and how much time is left", () => {
      const { screen, players } = startClassic();
      const { room, playerKey } = last(players[0], "joined");
      rooms.disconnect(players[0]);
      vi.advanceTimersByTime(10000);

      const again = member("Ann again");
      rooms.handle(again, { type: "resume", room, playerKey });
      expect(state(again).turn).toEqual({ player: whose(screen), time: 35000 });
    });

    it("has no turns in the live mode", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      const bob = joinRoom(screen, "Bob");
      rooms.handle(screen, {
        type: "settings",
        settings: {
          maxPlayers: 8,
          rounds: 10,
          turns: "live",
          maxWind: 0,
          cash: 0,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: false,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false
        }
      });
      rooms.handle(screen, { type: "start" });
      expect(state(screen).turn).toBeNull();
      rooms.handle(ann, { type: "fire" });
      rooms.handle(bob, { type: "fire" });
      expect(errors(ann).concat(errors(bob))).toEqual([]);
    });
  });

  describe("the synchronous mode", () => {
    /** A game of three in the synchronous mode. With cash the shop opens before the first round. */
    const startSynchronous = (cash = 0) => {
      if (cash > 0) rooms = createRooms({ kit: true });
      const screen = createRoom();
      const players = ["Ann", "Bob", "Cat"].map((name) => joinRoom(screen, name));
      rooms.handle(screen, {
        type: "settings",
        settings: { ...defaultSettings(), turns: "synchronous", maxWind: 0, cash, tunnelling: false }
      });
      rooms.handle(screen, { type: "start" });
      return { screen, players };
    };
    /** Sets a shot that lands far from every tank, and gets ready. */
    const fireAway = (who: Member) => {
      rooms.handle(who, { type: "aim", angle: 90, power: 0 });
      rooms.handle(who, { type: "aim", angle: 45, power: 40 });
      rooms.handle(who, { type: "fire" });
    };
    const flying = (screen: Member) => all(screen, "shots").at(-1)?.shots ?? [];

    it("lets everyone set a shot from the start of a round, with one time for all and nobody's turn", () => {
      const { screen, players } = startSynchronous();
      expect(state(screen)).toMatchObject({ turn: null, volley: { time: 45000, ready: [] } });
      for (const player of players) expect(state(player).volley).toEqual(state(screen).volley);
    });

    it("makes a player who fires ready, and fires nothing before everyone is ready", () => {
      const { screen, players } = startSynchronous();
      const [ann, bob, cat] = players;
      fireAway(bob);
      vi.advanceTimersByTime(1000);
      fireAway(ann);
      expect(state(screen).volley).toEqual({ time: 44000, ready: [1, 0] });
      expect(flying(screen)).toEqual([]);
      // Nothing is used up before the shot goes off
      rooms.handle(cat, { type: "weapon", weapon: "missile" });
      expect(last(ann, "weapons").counts.missile).toBe(last(cat, "weapons").counts.missile);

      fireAway(cat);
      // The time stops, and all the shots are in the air at the same time
      expect(state(screen).volley).toBeNull();
      vi.advanceTimersByTime(50);
      expect(
        flying(screen)
          .map((shot) => shot.owner)
          .sort()
      ).toEqual([0, 1, 2]);
      expect(flying(screen).find((shot) => shot.owner === 2)?.weapon).toBe("missile");
      expect(errors(ann).concat(errors(bob), errors(cat))).toEqual([]);
    });

    it("does not let a player who is ready take it back, fire again or change the shot", () => {
      const { screen, players } = startSynchronous();
      const [ann] = players;
      rooms.handle(ann, { type: "aim", angle: 45, power: 40 });
      rooms.handle(ann, { type: "fire" });
      rooms.handle(ann, { type: "fire" });
      rooms.handle(ann, { type: "aim", angle: 120, power: 900 });
      rooms.handle(ann, { type: "weapon", weapon: "baby-nuke" });
      expect(errors(ann)).toEqual([
        { type: "error", code: "not-your-turn", re: "fire" },
        { type: "error", code: "not-your-turn", re: "aim" },
        { type: "error", code: "not-your-turn", re: "weapon" }
      ]);
      expect(last(ann, "weapons").selected).toBe("baby-missile");
      rooms.handle(screen, { type: "host", room: state(screen).room, hostKey: last(screen, "created").hostKey });
      expect(last(screen, "field").field.tanks[0]).toMatchObject({ angle: 45, power: 40 });
      expect(state(screen).volley!.ready).toEqual([0]);
    });

    it("shows the aims of the others while the shots are set", () => {
      const { screen, players } = startSynchronous();
      rooms.handle(players[1], { type: "aim", angle: 33, power: 250 });
      expect(last(screen, "aim")).toEqual({ type: "aim", id: 1, angle: 33, power: 250 });
    });

    it("lets everyone set a shot again when everything has landed, and nobody fire meanwhile", () => {
      const { screen, players } = startSynchronous();
      for (const player of players) fireAway(player);
      rooms.handle(players[0], { type: "fire" });
      expect(errors(players[0])).toEqual([{ type: "error", code: "not-your-turn", re: "fire" }]);
      vi.advanceTimersByTime(5000);
      expect(flying(screen)).toEqual([]);
      expect(state(screen).volley).toMatchObject({ ready: [] });
      expect(state(screen).volley!.time).toBeGreaterThan(40000);

      // Everyone gets as many shots: a second volley goes as the first
      for (const player of players) fireAway(player);
      expect(state(screen).volley).toBeNull();
      vi.advanceTimersByTime(50);
      expect(flying(screen)).toHaveLength(3);
      expect(errors(players[1]).concat(errors(players[2]))).toEqual([]);
    });

    it("fires the shots of those who are ready when the time ends: the others do not fire, as a turn that is skipped", () => {
      const { screen, players } = startSynchronous();
      fireAway(players[1]);
      vi.advanceTimersByTime(44999);
      expect(state(screen).volley!.ready).toEqual([1]);
      vi.advanceTimersByTime(51);
      expect(state(screen).volley).toBeNull();
      expect(flying(screen).map((shot) => shot.owner)).toEqual([1]);
      vi.advanceTimersByTime(5000);
      expect(state(screen).volley).toMatchObject({ ready: [] });
    });

    it("starts the time again when nobody was ready", () => {
      const { screen } = startSynchronous();
      vi.advanceTimersByTime(45000);
      expect(state(screen).volley).toEqual({ time: 45000, ready: [] });
      expect(flying(screen)).toEqual([]);
      vi.advanceTimersByTime(45000);
      expect(state(screen).volley).toEqual({ time: 45000, ready: [] });
    });

    it("does not wait for a tank that has been destroyed", () => {
      const { screen, players } = startSynchronous();
      const [ann, bob, cat] = players;
      // Ann destroys herself: a shot straight up comes down on the tank
      rooms.handle(ann, { type: "weapon", weapon: "baby-nuke" });
      rooms.handle(ann, { type: "aim", angle: 90, power: 100 });
      rooms.handle(ann, { type: "fire" });
      fireAway(bob);
      fireAway(cat);
      untilStill();
      expect(state(screen).alive).toEqual([1, 2]);
      expect(state(screen).volley).toMatchObject({ ready: [] });

      rooms.handle(ann, { type: "fire" });
      expect(errors(ann)).toEqual([{ type: "error", code: "destroyed", re: "fire" }]);
      fireAway(bob);
      expect(state(screen).volley!.ready).toEqual([1]);
      fireAway(cat);
      expect(state(screen).volley).toBeNull();
      vi.advanceTimersByTime(50);
      expect(
        flying(screen)
          .map((shot) => shot.owner)
          .sort()
      ).toEqual([1, 2]);
    });

    it("fires the volley when the last one who was not ready leaves, is removed or retreats", () => {
      for (const how of ["leave", "kick", "retreat"] as const) {
        const { screen, players } = startSynchronous();
        const [ann, bob, cat] = players;
        fireAway(ann);
        fireAway(bob);
        if (how === "kick") rooms.handle(screen, { type: "kick", id: 2 });
        else rooms.handle(cat, { type: how });
        expect(state(screen).volley, how).toBeNull();
        vi.advanceTimersByTime(50);
        expect(
          flying(screen)
            .filter((shot) => shot.weapon === "baby-missile")
            .map((shot) => shot.owner)
            .sort(),
          how
        ).toEqual([0, 1]);
      }
    });

    it("drops the shot of a player who leaves after getting ready", () => {
      const { screen, players } = startSynchronous();
      const [ann, bob, cat] = players;
      fireAway(ann);
      rooms.handle(ann, { type: "leave" });
      expect(state(screen).volley!.ready).toEqual([]);
      fireAway(bob);
      fireAway(cat);
      vi.advanceTimersByTime(50);
      expect(
        flying(screen)
          .map((shot) => shot.owner)
          .sort()
      ).toEqual([1, 2]);
    });

    it("lets a player use what is used on one's own turn before it is ready, and not after", () => {
      const { screen, players } = startSynchronous(100000);
      const [ann, bob, cat] = players;
      for (const weapon of ["shield", "fuel"]) rooms.handle(ann, { type: "buy", weapon });
      for (const player of players) rooms.handle(player, { type: "ready" });
      expect(state(screen)).toMatchObject({ phase: "playing", volley: { ready: [] } });

      rooms.handle(ann, { type: "use", item: "shield" });
      rooms.handle(ann, { type: "parachutes", deployed: false });
      expect(last(ann, "energy").shield).toBe(100);
      expect(last(ann, "weapons").parachutes.deployed).toBe(false);
      expect(errors(ann)).toEqual([]);

      fireAway(ann);
      rooms.handle(ann, { type: "use", item: "shield" });
      rooms.handle(ann, { type: "lower" });
      rooms.handle(ann, { type: "parachutes", deployed: true });
      rooms.handle(ann, { type: "move", direction: 1 });
      rooms.handle(ann, { type: "retreat" });
      const refused = ["use", "lower", "parachutes", "move", "retreat"].map((re) => ({
        type: "error",
        code: "not-your-turn",
        re
      }));
      expect(errors(ann)).toEqual(refused);
      expect(last(ann, "weapons").counts.shield).toBe(2);

      // And nobody while the shots are in the air
      fireAway(bob);
      fireAway(cat);
      rooms.handle(bob, { type: "retreat" });
      expect(errors(bob)).toEqual([{ type: "error", code: "not-your-turn", re: "retreat" }]);
      vi.advanceTimersByTime(5000);
      rooms.handle(ann, { type: "lower" });
      expect(last(ann, "energy").shield).toBe(0);
      expect(errors(ann)).toEqual(refused);
    });

    it("keeps a guidance system whose target has gone before the shots go off", () => {
      const { screen, players } = startSynchronous(100000);
      const [ann, bob, cat] = players;
      rooms.handle(ann, { type: "buy", weapon: "lazy-boy" });
      for (const player of players) rooms.handle(player, { type: "ready" });
      const had = last(ann, "weapons").counts["lazy-boy"];

      rooms.handle(ann, { type: "aim", angle: 45, power: 40 });
      rooms.handle(ann, { type: "fire", guidance: "lazy-boy", target: 1 });
      rooms.handle(bob, { type: "leave" });
      fireAway(cat);
      expect(state(screen).volley).toBeNull();
      vi.advanceTimersByTime(50);
      expect(flying(screen).map((shot) => shot.owner)).toEqual([0, 2]);
      expect(last(ann, "weapons").counts["lazy-boy"]).toBe(had);
    });

    it("uses up a guidance system that steers a shot of the volley", () => {
      const { players } = startSynchronous(100000);
      const [ann, bob, cat] = players;
      rooms.handle(ann, { type: "buy", weapon: "lazy-boy" });
      for (const player of players) rooms.handle(player, { type: "ready" });
      const had = last(ann, "weapons").counts["lazy-boy"];

      rooms.handle(ann, { type: "fire", guidance: "lazy-boy", target: 1 });
      expect(last(ann, "weapons").counts["lazy-boy"]).toBe(had);
      fireAway(bob);
      fireAway(cat);
      expect(last(ann, "weapons").counts["lazy-boy"]).toBe(had - 1);
    });

    it("keeps a point of the field as the target of a guidance system until the shots go off", () => {
      const { players } = startSynchronous(100000);
      const [ann, bob, cat] = players;
      rooms.handle(ann, { type: "buy", weapon: "lazy-boy" });
      for (const player of players) rooms.handle(player, { type: "ready" });
      const had = last(ann, "weapons").counts["lazy-boy"];

      rooms.handle(ann, { type: "fire", guidance: "lazy-boy", target: { x: 600, y: 100 } });
      expect(all(ann, "error")).toEqual([]);
      fireAway(bob);
      fireAway(cat);
      expect(last(ann, "weapons").counts["lazy-boy"]).toBe(had - 1);
    });

    it("ends the round when one tank is left, and lets everyone set a shot in the next round", () => {
      const screen = createRoom();
      const players = [joinRoom(screen, "Ann"), joinRoom(screen, "Bob")];
      rooms.handle(screen, {
        type: "settings",
        settings: { ...defaultSettings(), turns: "synchronous", maxWind: 0 }
      });
      rooms.handle(screen, { type: "start" });
      rooms.handle(players[0], { type: "weapon", weapon: "baby-nuke" });
      rooms.handle(players[0], { type: "aim", angle: 90, power: 100 });
      rooms.handle(players[0], { type: "fire" });
      fireAway(players[1]);
      untilStill();

      expect(last(screen, "roundOver")).toEqual({ type: "roundOver", round: 1, winner: 1 });
      expect(state(screen).volley).toBeNull();
      rooms.handle(players[1], { type: "fire" });
      expect(errors(players[1])).toEqual([{ type: "error", code: "wrong-phase", re: "fire" }]);
      vi.advanceTimersByTime(5000);
      expect(state(screen)).toMatchObject({ round: 2, turn: null, volley: { time: 45000, ready: [] } });
    });

    it("tells a player who returns who is ready and how much time is left", () => {
      const { players } = startSynchronous();
      const { room, playerKey } = last(players[0], "joined");
      fireAway(players[0]);
      rooms.disconnect(players[0]);
      vi.advanceTimersByTime(10000);

      const again = member("Ann again");
      rooms.handle(again, { type: "resume", room, playerKey });
      expect(state(again).volley).toEqual({ time: 35000, ready: [0] });
    });

    it("has no volley in the classic and the live mode", () => {
      for (const turns of ["classic", "live"] as const) {
        const screen = createRoom();
        joinRoom(screen, "Ann");
        joinRoom(screen, "Bob");
        rooms.handle(screen, { type: "settings", settings: { ...defaultSettings(), turns, maxWind: 0 } });
        rooms.handle(screen, { type: "start" });
        expect(state(screen).volley, turns).toBeNull();
      }
    });
  });

  describe("the speech bubbles", () => {
    const startGame = () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      const bob = joinRoom(screen, "Bob");
      rooms.handle(screen, {
        type: "settings",
        settings: {
          maxPlayers: 8,
          rounds: 10,
          turns: "live",
          maxWind: 0,
          cash: 0,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: false,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false
        }
      });
      rooms.handle(screen, { type: "start" });
      return { screen, ann, bob };
    };
    const said = (of: Member) => of.messages.filter((message) => message.type === "say");

    it("are shown on the screen and to the one who said it, not to the other players", () => {
      const { screen, ann, bob } = startGame();
      rooms.handle(ann, { type: "say", text: "Eat this!" });

      const bubble = { type: "say", id: 0, text: "Eat this!" };
      expect(said(screen)).toEqual([bubble]);
      expect(said(ann)).toEqual([bubble]);
      expect(said(bob)).toEqual([]);
    });

    it("have their spaces tidied", () => {
      const { screen, ann } = startGame();
      rooms.handle(ann, { type: "say", text: "  so   much   room  " });
      expect(said(screen)).toEqual([{ type: "say", id: 0, text: "so much room" }]);
    });

    it("can be said only every two seconds by a player", () => {
      const { screen, ann, bob } = startGame();
      rooms.handle(ann, { type: "say", text: "One" });
      vi.advanceTimersByTime(1999);
      rooms.handle(ann, { type: "say", text: "Two" });
      expect(errors(ann)).toEqual([{ type: "error", code: "rate-limited", re: "say" }]);

      // The others are not held back by it
      rooms.handle(bob, { type: "say", text: "Me too" });
      vi.advanceTimersByTime(1);
      rooms.handle(ann, { type: "say", text: "Three" });
      expect(said(screen).map((message) => message.type === "say" && message.text)).toEqual(["One", "Me too", "Three"]);
    });

    it("are refused before the game, and from those who are not players", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      rooms.handle(ann, { type: "say", text: "Hello" });
      rooms.handle(screen, { type: "say", text: "Hello" });
      rooms.handle(member("outsider"), { type: "say", text: "Hello" });

      expect(errors(ann)).toEqual([{ type: "error", code: "wrong-phase", re: "say" }]);
      expect(errors(screen)).toEqual([{ type: "error", code: "not-allowed", re: "say" }]);
      expect(said(screen)).toEqual([]);
    });

    describe("of the Talking Tanks", () => {
      /**
       * A game of Ann and Bob with tanks that talk as told, under the rules of single player, which tell who is a
       * computer player: Bob is one where told so, and by default nobody is.
       */
      const talkGame = (
        more: Partial<RoomState["settings"]>,
        options: RoomsOptions<Member> = { isComputer: () => false }
      ) => {
        rooms.shutdown();
        rooms = createRooms({ kit: true, shopTime: 0, ...options });
        const screen = createRoom();
        const ann = joinRoom(screen, "Ann");
        const bob = joinRoom(screen, "Bob");
        rooms.handle(screen, {
          type: "settings",
          settings: { ...defaultSettings(), maxWind: 0, turns: "live", tunnelling: false, ...more }
        });
        rooms.handle(screen, { type: "start" });
        return { screen, ann, bob };
      };
      const texts = (of: Member) => all(of, "say").map((message) => message.text);
      /** A player fires a Baby Missile far away, and the time goes on until it can fire and talk again. */
      const fire = (who: Member, angle = 90) => {
        rooms.handle(who, { type: "aim", angle, power: 1000 });
        rooms.handle(who, { type: "fire" });
        vi.advanceTimersByTime(TALK_INTERVAL);
        untilStill();
      };
      /** Ann fires a Baby Nuke straight up at low power, so that it comes down on her own tank and destroys it. */
      const destroySelf = (ann: Member) => {
        rooms.handle(ann, { type: "weapon", weapon: "baby-nuke" });
        rooms.handle(ann, { type: "aim", angle: 90, power: 100 });
        rooms.handle(ann, { type: "fire" });
        untilStill();
      };
      const computers = { isComputer: (who: Member) => who.name === "Bob" };

      it("say nothing when they are off, as in a new room", () => {
        expect(defaultSettings()).toMatchObject({ talkingTanks: "off", talkProbability: 100 });
        const { screen, ann, bob } = talkGame({});
        fire(bob);
        destroySelf(ann);
        expect(last(ann, "energy").energy).toBe(0);
        expect(said(screen)).toEqual([]);
      });

      it("say a line when they fire and when they are destroyed, to the screen and to the player of the tank", () => {
        const { screen, ann, bob } = talkGame({ talkingTanks: "all" });
        fire(bob);
        expect(texts(screen)).toHaveLength(1);
        expect(FIRE_LINES).toContain(texts(screen)[0]);
        expect(said(screen)).toEqual([{ type: "say", id: 1, text: texts(screen)[0] }]);
        expect(said(bob)).toEqual(said(screen));
        expect(said(ann)).toEqual([]);

        destroySelf(ann);
        expect(last(ann, "energy").energy).toBe(0);
        // One as she fired and one as her tank was destroyed
        expect(said(ann).map((message) => message.id)).toEqual([0, 0]);
        expect(FIRE_LINES).toContain(texts(ann)[0]);
        expect(DEATH_LINES).toContain(texts(ann)[1]);
        expect(said(screen).slice(1)).toEqual(said(ann));
      });

      it("always say a line at a probability of 100, never at 0, and sometimes in between", () => {
        const count = (talkProbability: number) => {
          const { screen, ann } = talkGame({ talkingTanks: "all", talkProbability });
          for (let shot = 0; shot < 20; shot++) fire(ann, 160);
          expect(errors(ann)).toEqual([]);
          return said(screen).length;
        };
        expect(count(100)).toBe(20);
        expect(count(0)).toBe(0);
        const half = count(50);
        expect(half).toBeGreaterThan(4);
        expect(half).toBeLessThan(16);
      });

      it("say the same lines in two games with the same seed", () => {
        const play = () => {
          const { screen, ann, bob } = talkGame({ talkingTanks: "all", talkProbability: 60 });
          for (let shot = 0; shot < 6; shot++) {
            fire(ann, 160);
            fire(bob, 20);
          }
          return said(screen);
        };
        const first = play();
        expect(first.length).toBeGreaterThan(0);
        expect(play()).toEqual(first);
      });

      it("let only the computer players talk when set to Computers", () => {
        const { screen, ann, bob } = talkGame({ talkingTanks: "computers" }, computers);
        fire(ann, 160);
        expect(said(screen)).toEqual([]);
        fire(bob, 20);
        expect(said(screen)).toHaveLength(1);
        expect(said(screen)[0]).toMatchObject({ id: 1 });
        destroySelf(ann);
        expect(last(ann, "energy").energy).toBe(0);
        expect(said(screen)).toHaveLength(1);

        // Set to All, the others talk too
        const everyone = talkGame({ talkingTanks: "all" }, computers);
        fire(everyone.ann, 160);
        fire(everyone.bob, 20);
        expect(said(everyone.screen).map((message) => message.id)).toEqual([0, 1]);
      });

      it("say nothing in a room that people join, whatever the room is set to", () => {
        // The server is not told of computer players: every tank is played by a person, who talks for itself
        for (const talkingTanks of ["computers", "all"] as const) {
          const { screen, ann, bob } = talkGame({ talkingTanks }, {});
          fire(ann, 160);
          fire(bob, 20);
          destroySelf(ann);
          expect(last(ann, "energy").energy).toBe(0);
          expect(said(screen)).toEqual([]);
        }
      });

      it("say a line only every five seconds as they fire in the live mode, and at every shot in the classic mode", () => {
        const { screen, ann } = talkGame({ talkingTanks: "all" });
        const shoot = (wait: number) => {
          rooms.handle(ann, { type: "aim", angle: 160, power: 1000 });
          rooms.handle(ann, { type: "fire" });
          vi.advanceTimersByTime(wait);
        };
        // A Baby Missile reloads faster than a bubble is read
        shoot(3100);
        shoot(3100);
        expect(errors(ann)).toEqual([]);
        expect(said(screen)).toHaveLength(1);
        shoot(0);
        expect(errors(ann)).toEqual([]);
        expect(said(screen)).toHaveLength(2);

        const classic = talkGame({ talkingTanks: "all", turns: "classic", playOrder: "round-robin" });
        const players = [classic.ann, classic.bob];
        for (let turn = 0; turn < 4; turn++) {
          const who = players[state(classic.screen).turn!.player];
          // Away from the other tank, and down again in less than the five seconds
          rooms.handle(who, { type: "aim", angle: who === classic.ann ? 160 : 20, power: 300 });
          rooms.handle(who, { type: "fire" });
          untilStill();
        }
        expect(errors(classic.ann).concat(errors(classic.bob))).toEqual([]);
        expect(said(classic.screen)).toHaveLength(4);
      });

      it("do not hold back or talk over what a player writes", () => {
        const { screen, ann } = talkGame({ talkingTanks: "all" });
        rooms.handle(ann, { type: "aim", angle: 160, power: 1000 });
        rooms.handle(ann, { type: "fire" });
        expect(said(screen)).toHaveLength(1);
        // The line of the tank is not one the player said: she can write at once
        rooms.handle(ann, { type: "say", text: "Mine!" });
        expect(errors(ann)).toEqual([]);
        expect(texts(screen)[1]).toBe("Mine!");
        // And what she wrote is left to be read: the tank says nothing by itself for a while
        vi.advanceTimersByTime(TALK_INTERVAL - 1);
        rooms.handle(ann, { type: "fire" });
        expect(errors(ann)).toEqual([]);
        expect(said(screen)).toHaveLength(2);
        vi.advanceTimersByTime(TALK_INTERVAL);
        rooms.handle(ann, { type: "fire" });
        expect(said(screen)).toHaveLength(3);
      });
    });
  });

  describe("money and the shop", () => {
    const of = <Type extends ServerMessage["type"]>(member: Member, type: Type) =>
      member.messages.filter((message) => message.type === type) as Extract<ServerMessage, { type: Type }>[];
    const money = (of: Member, id: number) => state(of).players.find((player) => player.id === id)!.money;

    /** A game of three with the real shop, and the given money at the start. */
    const startGame = (cash: number, more: Partial<RoomState["settings"]> = {}) => {
      rooms.shutdown();
      rooms = createRooms({});
      const screen = createRoom();
      const players = [joinRoom(screen, "Ann"), joinRoom(screen, "Bob"), joinRoom(screen, "Cid")];
      rooms.handle(screen, {
        type: "settings",
        settings: {
          maxPlayers: 8,
          rounds: 3,
          turns: "live",
          maxWind: 0,
          cash,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: false,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false,
          ...more
        }
      });
      rooms.handle(screen, { type: "start" });
      return { screen, players };
    };
    /** A player fires Baby Missiles straight up at low power until they have come down on its own tank often enough to destroy it. */
    const destroySelf = (who: Member) => {
      for (let shot = 0; shot < 20 && last(who, "energy").energy > 0; shot++) {
        rooms.handle(who, { type: "aim", angle: 90, power: 100 });
        rooms.handle(who, { type: "fire" });
        // Long enough to reload, too
        vi.advanceTimersByTime(3100);
        untilStill();
      }
    };

    it("starts the first round at once when nobody has money, with only the Baby Missile", () => {
      const { screen, players } = startGame(0);
      expect(state(screen)).toMatchObject({ phase: "playing", round: 1, shop: null });
      expect(last(players[0], "weapons")).toEqual({
        type: "weapons",
        selected: "baby-missile",
        counts: {},
        parachutes: { deployed: true, threshold: 5 }
      });
      expect(state(screen).players.map((player) => player.money)).toEqual([0, 0, 0]);
    });

    it("opens the shop before the first round when the players start with money", () => {
      const { screen, players } = startGame(10000);
      expect(state(screen)).toMatchObject({ phase: "shop", round: 0, shop: { time: 60000, ready: [] } });
      expect(of(screen, "field")).toEqual([]);
      expect(money(screen, 0)).toBe(10000);

      // Nothing of a round can be done in the shop
      rooms.handle(players[0], { type: "fire" });
      expect(errors(players[0])).toEqual([{ type: "error", code: "wrong-phase", re: "fire" }]);
    });

    it("sells a bundle of a weapon for its price", () => {
      const { screen, players } = startGame(10000);
      const [ann] = players;
      rooms.handle(ann, { type: "buy", weapon: "missile" });
      expect(last(ann, "weapons").counts).toEqual({ missile: 5 });
      expect(money(screen, 0)).toBe(8125);
      expect(money(screen, 1)).toBe(10000);

      rooms.handle(ann, { type: "buy", weapon: "missile" });
      expect(last(ann, "weapons").counts).toEqual({ missile: 10 });
      expect(money(ann, 0)).toBe(6250);
    });

    it("buys an item back for less than it costs, a bundle at a time", () => {
      const { screen, players } = startGame(10000);
      const [ann] = players;
      rooms.handle(ann, { type: "buy", weapon: "missile" });
      rooms.handle(ann, { type: "buy", weapon: "missile" });
      expect(money(screen, 0)).toBe(6250);
      // Five Missiles cost 1,875 and sell for four fifths of it
      rooms.handle(ann, { type: "sell", weapon: "missile" });
      expect(last(ann, "weapons").counts).toEqual({ missile: 5 });
      expect(money(screen, 0)).toBe(7750);
      rooms.handle(ann, { type: "sell", weapon: "missile" });
      expect(last(ann, "weapons").counts).toEqual({});
      expect(money(screen, 0)).toBe(9250);

      rooms.handle(ann, { type: "sell", weapon: "missile" });
      rooms.handle(ann, { type: "sell", weapon: "baby-missile" });
      rooms.handle(screen, { type: "sell", weapon: "missile" });
      expect(errors(ann)).toEqual([
        { type: "error", code: "no-weapon", re: "sell" },
        { type: "error", code: "no-weapon", re: "sell" }
      ]);
      expect(errors(screen)).toEqual([{ type: "error", code: "not-allowed", re: "sell" }]);
      expect(money(screen, 0)).toBe(9250);
    });

    it("sells what is left of a bundle, and only in the shop", () => {
      const { screen, players } = startGame(10000);
      const [ann, bob, cid] = players;
      rooms.handle(ann, { type: "buy", weapon: "tracer" });
      for (const player of players) rooms.handle(player, { type: "ready" });
      rooms.handle(ann, { type: "weapon", weapon: "tracer" });
      rooms.handle(ann, { type: "fire" });
      rooms.handle(ann, { type: "sell", weapon: "tracer" });
      expect(errors(ann)).toEqual([{ type: "error", code: "wrong-phase", re: "sell" }]);

      // The round ends, and the 19 tracers that are left are sold: the one that was chosen is not any more
      vi.advanceTimersByTime(3000);
      destroySelf(bob);
      destroySelf(cid);
      vi.advanceTimersByTime(8000);
      expect(state(screen).phase).toBe("shop");
      const before = money(screen, 0);
      rooms.handle(ann, { type: "sell", weapon: "tracer" });
      expect(last(ann, "weapons")).toEqual({
        type: "weapons",
        selected: "baby-missile",
        counts: {},
        parachutes: { deployed: true, threshold: 5 }
      });
      expect(money(screen, 0)).toBe(before + 7);
    });

    it("refuses what cannot be bought", () => {
      const { screen, players } = startGame(10000);
      const [ann] = players;
      rooms.handle(ann, { type: "buy", weapon: "nuke" });
      rooms.handle(ann, { type: "buy", weapon: "baby-missile" });
      rooms.handle(ann, { type: "buy", weapon: "death-ray" });
      rooms.handle(screen, { type: "buy", weapon: "missile" });
      expect(errors(ann)).toEqual([
        { type: "error", code: "no-money", re: "buy" },
        { type: "error", code: "no-weapon", re: "buy" },
        { type: "error", code: "no-weapon", re: "buy" }
      ]);
      expect(errors(screen)).toEqual([{ type: "error", code: "not-allowed", re: "buy" }]);
      expect(money(screen, 0)).toBe(10000);

      // At most 99 of anything: four bundles of 20 tracers fit, and of the fifth the 19 that still do,
      // for a fifth more each: 19 of the 20 for $10 cost $11.40, which is $11
      for (let bundle = 0; bundle < 4; bundle++) rooms.handle(ann, { type: "buy", weapon: "tracer" });
      expect(last(ann, "weapons").counts.tracer).toBe(80);
      expect(money(screen, 0)).toBe(9960);
      rooms.handle(ann, { type: "buy", weapon: "tracer" });
      expect(last(ann, "weapons").counts.tracer).toBe(99);
      expect(money(screen, 0)).toBe(9949);
      rooms.handle(ann, { type: "buy", weapon: "tracer" });
      expect(errors(ann).pop()).toEqual({ type: "error", code: "too-many", re: "buy" });
      expect(money(screen, 0)).toBe(9949);
    });

    it("does not sell a part of a bundle to a player without the money for it", () => {
      const { screen, players } = startGame(45);
      const [ann] = players;
      for (let bundle = 0; bundle < 4; bundle++) rooms.handle(ann, { type: "buy", weapon: "tracer" });
      expect(money(screen, 0)).toBe(5);
      rooms.handle(ann, { type: "buy", weapon: "tracer" });
      expect(errors(ann).pop()).toEqual({ type: "error", code: "no-money", re: "buy" });
      expect(last(ann, "weapons").counts.tracer).toBe(80);
    });

    it("starts the round when everyone who is connected is ready", () => {
      const { screen, players } = startGame(10000);
      const [ann, bob, cid] = players;
      rooms.handle(ann, { type: "buy", weapon: "missile" });
      rooms.handle(ann, { type: "ready" });
      rooms.handle(bob, { type: "ready" });
      expect(state(screen)).toMatchObject({ phase: "shop", shop: { ready: [0, 1] } });

      // The shop does not wait for one who is away
      rooms.disconnect(cid);
      expect(state(screen)).toMatchObject({ phase: "playing", round: 1, shop: null });
      expect(of(screen, "field")).toHaveLength(1);
      // What was bought can be fired
      rooms.handle(ann, { type: "weapon", weapon: "missile" });
      expect(last(ann, "weapons")).toMatchObject({ selected: "missile", counts: { missile: 5 } });
      rooms.handle(ann, { type: "buy", weapon: "missile" });
      expect(errors(ann)).toEqual([{ type: "error", code: "wrong-phase", re: "buy" }]);
    });

    it("closes the shop by itself after a minute", () => {
      const { screen } = startGame(10000);
      vi.advanceTimersByTime(59000);
      expect(state(screen).phase).toBe("shop");
      vi.advanceTimersByTime(1000);
      expect(state(screen)).toMatchObject({ phase: "playing", round: 1 });
    });

    it("tells a player who returns to the shop what it has", () => {
      const { screen, players } = startGame(10000);
      const [ann] = players;
      rooms.handle(ann, { type: "buy", weapon: "missile" });
      rooms.disconnect(ann);
      vi.advanceTimersByTime(20000);
      const again = member("Ann again");
      rooms.handle(again, { type: "resume", room: state(screen).room, playerKey: last(ann, "joined").playerKey });
      expect(state(again)).toMatchObject({ phase: "shop", shop: { time: 40000 } });
      expect(money(again, 0)).toBe(8125);
      expect(last(again, "weapons").counts).toEqual({ missile: 5 });
    });

    it("pays the winner of a round, charges for damage to oneself, and opens the shop with interest", () => {
      const { screen, players } = startGame(0);
      const [ann, bob, cid] = players;
      destroySelf(ann);
      destroySelf(bob);
      expect(last(screen, "roundOver")).toMatchObject({ round: 1, winner: 2 });
      // As measured from the original: 5,000 for the one who is left, -1,500 for destroying oneself
      expect(state(screen).players.map((player) => player.money)).toEqual([-1500, -1500, 5000]);

      vi.advanceTimersByTime(5000);
      expect(state(screen)).toMatchObject({ phase: "shop", round: 1 });
      // Five per cent on what was not spent; a debt stays as it is
      expect(state(screen).players.map((player) => player.money)).toEqual([-1500, -1500, 5250]);
      rooms.handle(ann, { type: "buy", weapon: "tracer" });
      expect(errors(ann)).toEqual([{ type: "error", code: "no-money", re: "buy" }]);

      rooms.handle(cid, { type: "buy", weapon: "missile" });
      for (const player of players) rooms.handle(player, { type: "ready" });
      expect(state(screen)).toMatchObject({ phase: "playing", round: 2 });
      expect(last(cid, "weapons").counts).toEqual({ missile: 5 });
    });

    it("tells the air viscosity, the gravity and the borders of the room with the field", () => {
      const { screen, players } = startGame(100000, { viscosity: 3, gravity: 1, borders: 300 });
      for (const player of players) rooms.handle(player, { type: "ready" });
      expect(last(screen, "field").field).toMatchObject({ viscosity: 3, gravity: 1, borders: 300 });
    });

    it("tells Extra Dirt with the field: off unless the room is set to it", () => {
      const { screen, players } = startGame(100000, { extraDirt: true });
      for (const player of players) rooms.handle(player, { type: "ready" });
      expect(last(screen, "field").field.extraDirt).toBe(true);

      const off = startGame(100000);
      for (const player of off.players) rooms.handle(player, { type: "ready" });
      expect(last(off.screen, "field").field.extraDirt).toBe(false);
    });

    it("fires with a Contact Trigger, which a shot uses up only where projectiles burrow", () => {
      const { screen, players } = startGame(100000, { tunnelling: true });
      const [ann] = players;
      rooms.handle(ann, { type: "buy", weapon: "contact-trigger" });
      expect(last(ann, "weapons").counts).toEqual({ "contact-trigger": 25 });
      for (const player of players) rooms.handle(player, { type: "ready" });
      expect(last(screen, "field").field.tunnelling).toBe(true);
      rooms.handle(ann, { type: "aim", angle: 90, power: 100 });
      rooms.handle(ann, { type: "fire", contact: true });
      expect(errors(ann)).toEqual([]);
      expect(last(ann, "weapons").counts).toEqual({ "contact-trigger": 24 });

      // Nobody fires with one it does not have
      const [, bob] = players;
      rooms.handle(bob, { type: "fire", contact: true });
      expect(errors(bob)).toEqual([{ type: "error", code: "no-weapon", re: "fire" }]);

      // Without Tunneling it has nothing to do, and is not used up
      const off = startGame(100000);
      const [cid] = off.players;
      rooms.handle(cid, { type: "buy", weapon: "contact-trigger" });
      for (const player of off.players) rooms.handle(player, { type: "ready" });
      expect(last(off.screen, "field").field.tunnelling).toBe(false);
      rooms.handle(cid, { type: "fire", contact: true });
      expect(errors(cid)).toEqual([]);
      expect(last(cid, "weapons").counts).toEqual({ "contact-trigger": 25 });
    });

    it("sells Auto Defense by the rounds left, and gives its owners a turn of their own before the first shot", () => {
      const { screen, players } = startGame(100000);
      const [ann, bob, cid] = players;
      // Three rounds left at 5 %: 1,500 + 1,428.57 + 1,360.54, as the original counts it
      rooms.handle(ann, { type: "buy", weapon: "auto-defense" });
      expect(money(screen, 0)).toBe(100000 - 4289);
      rooms.handle(ann, { type: "buy", weapon: "auto-defense" });
      expect(errors(ann)).toEqual([{ type: "error", code: "too-many", re: "buy" }]);
      ann.messages.length = 0;
      rooms.handle(ann, { type: "buy", weapon: "heavy-shield" });
      rooms.handle(bob, { type: "buy", weapon: "auto-defense" });
      rooms.handle(bob, { type: "buy", weapon: "shield" });
      rooms.handle(cid, { type: "buy", weapon: "shield" });
      // There is nothing to say in the shop: the turn is not there yet
      rooms.handle(ann, { type: "done" });
      expect(errors(ann)).toEqual([{ type: "error", code: "wrong-phase", re: "done" }]);
      ann.messages.length = 0;
      for (const player of players) rooms.handle(player, { type: "ready" });
      expect(state(screen).phase).toBe("playing");

      // No shield goes up by itself: the owners have the turn, with the field shown
      expect(last(ann, "energy")).toEqual({ type: "energy", energy: 100, shield: 0 });
      expect(last(screen, "field").field.tanks.every((tank) => tank.shield === 0)).toBe(true);
      expect(state(screen).defense).toEqual({ time: DEFENSE_TIME, owners: [0, 1], done: [] });
      expect(state(screen).turn).toBeNull();

      // Nobody fires in it, not even in the live mode, and the others do not use their accessories
      for (const who of [ann, cid]) rooms.handle(who, { type: "fire" });
      rooms.handle(cid, { type: "use", item: "shield" });
      rooms.handle(cid, { type: "done" });
      rooms.handle(ann, { type: "move", direction: 1 });
      rooms.handle(ann, { type: "retreat" });
      expect(errors(ann)).toEqual([
        { type: "error", code: "not-your-turn", re: "fire" },
        { type: "error", code: "not-your-turn", re: "move" },
        { type: "error", code: "not-your-turn", re: "retreat" }
      ]);
      expect(errors(cid)).toEqual([
        { type: "error", code: "not-your-turn", re: "fire" },
        { type: "error", code: "not-your-turn", re: "use" },
        { type: "error", code: "not-allowed", re: "done" }
      ]);
      expect(all(screen, "shots")).toEqual([]);
      ann.messages.length = 0;

      // A shield that an owner puts up shows on the field at once, for the others to answer
      rooms.handle(ann, { type: "use", item: "heavy-shield" });
      expect(errors(ann)).toEqual([]);
      expect(last(ann, "energy")).toEqual({ type: "energy", energy: 100, shield: 200 });
      expect(last(screen, "terrain").tanks.find((tank) => tank.id === 0)).toMatchObject({ shield: 200 });
      expect(last(ann, "weapons").counts).toEqual({ "auto-defense": 1, "heavy-shield": 1 });
      // It is not an accessory that is used in a round
      rooms.handle(ann, { type: "use", item: "auto-defense" });
      expect(errors(ann)).toEqual([{ type: "error", code: "no-weapon", re: "use" }]);
      ann.messages.length = 0;

      // Once done, an owner does no more in the turn; it goes on for those who are not done
      rooms.handle(ann, { type: "done" });
      expect(state(screen).defense).toMatchObject({ owners: [0, 1], done: [0] });
      rooms.handle(ann, { type: "lower" });
      expect(errors(ann)).toEqual([{ type: "error", code: "not-your-turn", re: "lower" }]);
      rooms.handle(bob, { type: "use", item: "shield" });
      expect(last(screen, "terrain").tanks.find((tank) => tank.id === 1)).toMatchObject({ shield: 100 });

      // When every owner is done the turns of shooting begin, before the time is out
      rooms.handle(bob, { type: "done" });
      expect(state(screen).defense).toBeNull();
      rooms.handle(cid, { type: "fire" });
      expect(errors(cid)).toHaveLength(3);
      vi.advanceTimersByTime(SHOTS_INTERVAL);
      expect(all(screen, "shots").length).toBeGreaterThan(0);
    });

    it("begins the turns of the classic mode when the time of the Auto Defense turn is out", () => {
      const { screen, players } = startGame(100000, { turns: "classic" });
      const [ann] = players;
      rooms.handle(ann, { type: "buy", weapon: "auto-defense" });
      rooms.handle(ann, { type: "buy", weapon: "shield" });
      for (const player of players) rooms.handle(player, { type: "ready" });
      expect(state(screen).defense).toEqual({ time: DEFENSE_TIME, owners: [0], done: [] });
      expect(state(screen).turn).toBeNull();

      vi.advanceTimersByTime(DEFENSE_TIME - 1);
      expect(state(screen).defense).not.toBeNull();
      vi.advanceTimersByTime(1);
      expect(state(screen).defense).toBeNull();
      // The first turn has all of its time: the clock did not run in the Auto Defense turn
      expect(state(screen).turn).toMatchObject({ time: TURN_TIME });
    });

    it("does not wait in the Auto Defense turn for an owner who is away, and then opens the volley", () => {
      const { screen, players } = startGame(100000, { turns: "synchronous" });
      const [ann, bob] = players;
      for (const who of [ann, bob]) {
        rooms.handle(who, { type: "buy", weapon: "auto-defense" });
        rooms.handle(who, { type: "buy", weapon: "shield" });
      }
      for (const player of players) rooms.handle(player, { type: "ready" });
      expect(state(screen).defense).toMatchObject({ owners: [0, 1] });
      expect(state(screen).volley).toBeNull();

      rooms.disconnect(bob);
      expect(state(screen).defense).not.toBeNull();
      rooms.handle(ann, { type: "done" });
      expect(state(screen).defense).toBeNull();
      expect(state(screen).volley).toEqual({ time: TURN_TIME, ready: [] });
    });

    it("has no Auto Defense turn for an owner with no shield, and ends it when an owner has put up its last one", () => {
      const { screen, players } = startGame(100000, { turns: "classic" });
      const [ann, bob] = players;
      // Ann has no shield, so nothing to decide; Bob has a bundle of Shields
      rooms.handle(ann, { type: "buy", weapon: "auto-defense" });
      rooms.handle(bob, { type: "buy", weapon: "auto-defense" });
      rooms.handle(bob, { type: "buy", weapon: "shield" });
      for (const player of players) rooms.handle(player, { type: "ready" });
      expect(state(screen).defense).toEqual({ time: DEFENSE_TIME, owners: [1], done: [] });

      // Putting up the last shield is all there is to do: the turn ends at once, without Done
      const counts = last(bob, "weapons").counts;
      for (let left = counts.shield; left > 0; left--) rooms.handle(bob, { type: "use", item: "shield" });
      expect(state(screen).defense).toBeNull();
      expect(state(screen).turn).toMatchObject({ time: TURN_TIME });

      // With no owner who has a shield there is no Auto Defense turn at all
      const next = startGame(100000, { turns: "classic" });
      rooms.handle(next.players[0], { type: "buy", weapon: "auto-defense" });
      for (const player of next.players) rooms.handle(player, { type: "ready" });
      expect(state(next.screen).defense).toBeNull();
      expect(state(next.screen).turn).toMatchObject({ time: TURN_TIME });
    });

    it("ends the Auto Defense turn with the round, when the others leave in it", () => {
      const { screen, players } = startGame(100000, { turns: "classic" });
      const [ann, bob, cid] = players;
      rooms.handle(ann, { type: "buy", weapon: "auto-defense" });
      rooms.handle(ann, { type: "buy", weapon: "shield" });
      for (const player of players) rooms.handle(player, { type: "ready" });
      expect(state(screen).defense).not.toBeNull();

      rooms.handle(bob, { type: "leave" });
      rooms.handle(cid, { type: "leave" });
      untilStill();
      expect(last(screen, "roundOver").winner).toBe(0);
      expect(state(screen).defense).toBeNull();
      // Its timer does not start a turn in the pause after the round
      vi.advanceTimersByTime(DEFENSE_TIME);
      expect(state(screen).turn).toBeNull();
    });

    it("sells only the weapons of the arms level of the room", () => {
      const { screen, players } = startGame(50000, {
        armsLevel: 0,
        traces: false,
        changingWind: false,
        suspendDirt: 0,
        walls: "none",
        scale: "normal",
        scoring: "standard",
        tunnelling: false,
        viscosity: 0,
        gravity: 0.2,
        borders: 75,
        playOrder: "random",
        sky: "random",
        bumpiness: 20,
        slope: 20,
        flattenPeaks: false,
        randomLand: false,
        scannedMountains: 20,
        hostile: true,
        bombIcon: "big",
        fieldSize: "large",
        uselessItems: false,
        extraDirt: false,
        talkingTanks: "off",
        talkProbability: 100,
        teams: "none",
        freeMarket: false
      });
      const [ann] = players;
      rooms.handle(ann, { type: "buy", weapon: "nuke" });
      rooms.handle(ann, { type: "buy", weapon: "mirv" });
      expect(errors(ann)).toEqual([
        { type: "error", code: "no-weapon", re: "buy" },
        { type: "error", code: "no-weapon", re: "buy" }
      ]);
      rooms.handle(ann, { type: "buy", weapon: "baby-nuke" });
      expect(last(ann, "weapons").counts).toEqual({ "baby-nuke": 3 });
      expect(money(screen, 0)).toBe(40000);
    });

    it("lets a player retreat from the round: the tank is gone, and nobody is paid or charged for it", () => {
      const { screen, players } = startGame(0);
      const [ann, bob, cid] = players;
      rooms.handle(ann, { type: "retreat" });
      expect(errors(ann)).toEqual([]);
      expect(last(ann, "energy")).toMatchObject({ energy: 0, shield: 0 });
      expect(last(screen, "terrain").tanks.find((tank) => tank.id === 0)!.energy).toBe(0);
      expect(state(screen).alive).toEqual([1, 2]);
      // Its tank blows up as one that was destroyed does, and the round goes on
      vi.advanceTimersByTime(4000);
      expect(all(screen, "explode").length).toBeGreaterThan(0);
      expect(state(screen).phase).toBe("playing");
      expect(state(screen).players.map((player) => player.money)).toEqual([0, 0, 0]);
      // A tank that is gone cannot retreat again
      rooms.handle(ann, { type: "retreat" });
      expect(errors(ann).pop()).toEqual({ type: "error", code: "destroyed", re: "retreat" });
      // The last one left wins the round as ever
      rooms.handle(bob, { type: "retreat" });
      vi.advanceTimersByTime(4000);
      expect(last(screen, "roundOver")).toMatchObject({ winner: 2 });
      expect(money(screen, 2)).toBe(5000);
      expect(errors(cid)).toEqual([]);
    });

    it("lets a player retreat only on its own turn with classic turns, and passes the turn", () => {
      const { screen, players } = startGame(0, { turns: "classic" });
      const turn = state(screen).turn!.player;
      const other = players[(turn + 1) % players.length];
      rooms.handle(other, { type: "retreat" });
      expect(errors(other).pop()).toEqual({ type: "error", code: "not-your-turn", re: "retreat" });
      rooms.handle(players[turn], { type: "retreat" });
      expect(state(screen).alive).not.toContain(turn);
      expect(state(screen).turn!.player).not.toBe(turn);
    });

    it("ends the round with a Mass Kill of the host: those left share the reward, and nobody wins", () => {
      const { screen, players } = startGame(0);
      const [ann] = players;
      // Only the host: in a hotseat room that is the screen
      rooms.handle(ann, { type: "massKill" });
      expect(errors(ann).pop()).toEqual({ type: "error", code: "not-allowed", re: "massKill" });
      rooms.handle(ann, { type: "retreat" });
      vi.advanceTimersByTime(4000);
      rooms.handle(screen, { type: "massKill" });
      expect(state(screen).alive).toEqual([]);
      vi.advanceTimersByTime(4000);
      expect(last(screen, "roundOver")).toMatchObject({ winner: null });
      // The 5,000 of the last one left, between the two who were
      expect(state(screen).players.map((player) => player.money)).toEqual([0, 2500, 2500]);
      expect(state(screen).players.map((player) => player.wins)).toEqual([0, 0, 0]);
      // Not when no round is on
      rooms.handle(screen, { type: "massKill" });
      expect(errors(screen).pop()).toEqual({ type: "error", code: "wrong-phase", re: "massKill" });
    });

    it("pays the interest the room is set to", () => {
      const { screen, players } = startGame(0, { interest: 30 });
      destroySelf(players[0]);
      destroySelf(players[1]);
      vi.advanceTimersByTime(5000);
      expect(state(screen).players.map((player) => player.money)).toEqual([-1500, -1500, 6500]);
      // What the money has earned is told, for the shop to show: a debt earns nothing
      expect(state(screen).players.map((player) => player.interest)).toEqual([0, 0, 1500]);
    });

    it("scores the points a player earns, not the money it was given, the interest or what it bought", () => {
      const { screen, players } = startGame(10000);
      const [ann, bob, cid] = players;
      rooms.handle(cid, { type: "buy", weapon: "missile" });
      for (const player of players) rooms.handle(player, { type: "ready" });
      destroySelf(ann);
      destroySelf(bob);
      expect(state(screen).players.map((player) => player.money)).toEqual([8500, 8500, 13125]);
      expect(state(screen).players.map((player) => player.score)).toEqual([-1500, -1500, 5000]);
      vi.advanceTimersByTime(5000);
      expect(state(screen).players.map((player) => player.score)).toEqual([-1500, -1500, 5000]);
    });

    it("pays only for kills and surviving with Basic scoring, 1,000 a tank of the round for surviving, as measured", () => {
      const { screen, players } = startGame(0, { scoring: "basic" });
      destroySelf(players[0]);
      destroySelf(players[1]);
      expect(state(screen).players.map((player) => player.money)).toEqual([-1500, -1500, 3000]);
      expect(state(screen).players.map((player) => player.score)).toEqual([-1500, -1500, 3000]);
    });

    it("shows the net worth with Greedy scoring: the money and four fifths of the price of the items", () => {
      const { screen, players } = startGame(20000, { scoring: "greedy" });
      const [ann, bob, cid] = players;
      rooms.handle(cid, { type: "buy", weapon: "lazy-boy" });
      for (const player of players) rooms.handle(player, { type: "ready" });
      destroySelf(ann);
      destroySelf(bob);
      expect(state(screen).players.map((player) => player.money)).toEqual([18500, 18500, 5000]);
      expect(state(screen).players.map((player) => player.score)).toEqual([18500, 18500, 21000]);
    });

    it("leaves the prices alone without Free Market, and tells none with the shop", () => {
      const { screen, players } = startGame(100000);
      const [ann, bob] = players;
      expect(state(screen).shop).toEqual({ time: 60000, ready: [] });
      for (const player of players) rooms.handle(player, { type: "buy", weapon: "missile" });
      for (const player of players) rooms.handle(player, { type: "ready" });
      destroySelf(ann);
      destroySelf(bob);
      vi.advanceTimersByTime(5000);
      expect(state(screen)).toMatchObject({ phase: "shop", round: 1 });
      expect(state(screen).shop).not.toHaveProperty("prices");
      const before = money(screen, 0);
      rooms.handle(ann, { type: "buy", weapon: "missile" });
      expect(before - money(screen, 0)).toBe(1875);
    });

    it("moves the prices by the demand with Free Market: between the rounds, and for one game", () => {
      const { screen, players } = startGame(100000, { freeMarket: true, rounds: 2 });
      const [ann, bob] = players;
      // The market of a game starts at the list prices, and the shop tells the prices of the day
      expect(state(screen).shop?.prices).toMatchObject({ missile: 1875, tracer: 10 });
      expect(state(screen).shop?.prices).not.toHaveProperty("auto-defense");
      for (const player of players) rooms.handle(player, { type: "buy", weapon: "missile" });
      // The prices do not move while the shop is open
      expect(state(screen).shop?.prices).toMatchObject({ missile: 1875 });
      expect(money(screen, 0)).toBe(98125);
      for (const player of players) rooms.handle(player, { type: "ready" });
      destroySelf(ann);
      destroySelf(bob);
      vi.advanceTimersByTime(5000);
      expect(state(screen)).toMatchObject({ phase: "shop", round: 1 });

      // Everyone bought Missiles and nobody Tracers: the first cost more by the most a price moves at a time, the others less
      expect(state(screen).shop?.prices).toMatchObject({ missile: 2156, tracer: 9 });
      const before = money(screen, 0);
      rooms.handle(ann, { type: "buy", weapon: "missile" });
      expect(before - money(screen, 0)).toBe(2156);
      // What is sold is paid four fifths of the price of the day
      rooms.handle(ann, { type: "sell", weapon: "missile" });
      expect(money(screen, 0)).toBe(before - 2156 + 1724);
      expect(errors(ann)).toEqual([]);

      for (const player of players) rooms.handle(player, { type: "ready" });
      destroySelf(ann);
      destroySelf(bob);
      vi.advanceTimersByTime(5000);
      expect(state(screen).phase).toBe("finished");
      // The next game of the room has a new market
      rooms.handle(screen, { type: "lobby" });
      rooms.handle(screen, { type: "start" });
      expect(state(screen)).toMatchObject({ phase: "shop", round: 0 });
      expect(state(screen).shop?.prices).toMatchObject({ missile: 1875, tracer: 10 });
    });

    it("counts the net worth of Greedy scoring at the prices of the day with Free Market", () => {
      const { screen, players } = startGame(20000, { scoring: "greedy", freeMarket: true, interest: 0 });
      const [ann, bob, cid] = players;
      rooms.handle(cid, { type: "buy", weapon: "lazy-boy" });
      for (const player of players) rooms.handle(player, { type: "ready" });
      destroySelf(ann);
      destroySelf(bob);
      // During the round the Lazy Boy is worth four fifths of its list price, as without a market
      expect(state(screen).players.map((player) => player.score)).toEqual([18500, 18500, 21000]);
      vi.advanceTimersByTime(5000);
      // One of three bought a bundle: the price heads for its list price, and has not moved
      const price = state(screen).shop!.prices!["lazy-boy"];
      expect(price).toBe(20000);
      expect(state(screen).players[2].score).toBe(5000 + price * 0.8);
    });

    it("lets nobody new join while the shop is open: the game has started", () => {
      const { screen } = startGame(10000);
      expect(state(screen).phase).toBe("shop");
      const dee = joinRoom(screen, "Dee");
      expect(dee.messages).toEqual([{ type: "error", code: "wrong-phase", re: "join" }]);
      expect(state(screen).players).toHaveLength(3);

      // Nor can the settings be changed any more
      rooms.handle(screen, { type: "settings", settings: { ...state(screen).settings, maxPlayers: 10 } });
      expect(errors(screen)).toEqual([{ type: "error", code: "wrong-phase", re: "settings" }]);
    });

    it("uses batteries for an energy weapon, as many as the power of the shot asks for, and shows the beam of a laser", () => {
      const { screen, players } = startGame(100000);
      const [ann] = players;
      for (const weapon of ["battery", "laser", "plasma-blast"]) rooms.handle(ann, { type: "buy", weapon });
      expect(last(ann, "weapons").counts).toEqual({ battery: 10, laser: 5, "plasma-blast": 5 });
      for (const player of players) rooms.handle(player, { type: "ready" });
      expect(state(screen).phase).toBe("playing");

      rooms.handle(ann, { type: "weapon", weapon: "laser" });
      rooms.handle(ann, { type: "aim", angle: 90, power: 600 });
      rooms.handle(ann, { type: "fire" });
      expect(last(ann, "weapons").counts).toEqual({ battery: 7, laser: 4, "plasma-blast": 5 });
      vi.advanceTimersByTime(1000);
      const beam = last(screen, "beam");
      expect(beam.weapon).toBe("laser");
      expect(beam.x2).toBe(beam.x1);
      expect(last(screen, "shots").shots).toEqual([]);

      // A Plasma Blast with all the power takes five, and the two that are left after it are all the next one gets
      vi.advanceTimersByTime(20000);
      rooms.handle(ann, { type: "weapon", weapon: "plasma-blast" });
      rooms.handle(ann, { type: "aim", angle: 90, power: 1000 });
      rooms.handle(ann, { type: "fire" });
      expect(last(ann, "weapons").counts).toEqual({ battery: 2, laser: 4, "plasma-blast": 4 });
      vi.advanceTimersByTime(20000);
      expect(last(screen, "explode")).toMatchObject({ weapon: "plasma-blast", radius: 150 });
      rooms.handle(ann, { type: "fire" });
      expect(last(ann, "weapons").counts).toEqual({ laser: 4, "plasma-blast": 3 });
      vi.advanceTimersByTime(1000);
      expect(last(screen, "explode").radius).toBeLessThan(150);
    });

    it("fires with a guidance system, which is used up only by a shot it can steer, and needs a target of another", () => {
      const { screen, players } = startGame(100000);
      const [ann, bob] = players;
      for (const weapon of ["lazy-boy", "heat-guidance", "ballistic-guidance", "mirv"])
        rooms.handle(ann, { type: "buy", weapon });
      for (const player of players) rooms.handle(player, { type: "ready" });
      expect(state(screen).phase).toBe("playing");

      // A target is needed, and it is the tank of another player; and nobody fires with what it does not have
      rooms.handle(ann, { type: "fire", guidance: "lazy-boy" });
      rooms.handle(ann, { type: "fire", guidance: "lazy-boy", target: 0 });
      rooms.handle(ann, { type: "fire", guidance: "vert-guidance", target: 1 });
      rooms.handle(bob, { type: "fire", guidance: "heat-guidance" });
      expect(errors(ann)).toEqual([
        { type: "error", code: "not-allowed", re: "fire" },
        { type: "error", code: "not-allowed", re: "fire" },
        { type: "error", code: "no-weapon", re: "fire" }
      ]);
      expect(errors(bob)).toEqual([{ type: "error", code: "no-weapon", re: "fire" }]);

      // A MIRV is not steered: the Heat Guidance is kept
      rooms.handle(ann, { type: "weapon", weapon: "mirv" });
      rooms.handle(ann, { type: "fire", guidance: "heat-guidance" });
      expect(last(ann, "weapons").counts).toMatchObject({ "heat-guidance": 6, "lazy-boy": 2, mirv: 2 });
      untilStill();
      vi.advanceTimersByTime(20000);

      // Ballistic Guidance chooses the power, and tells it to the player too
      rooms.handle(ann, { type: "weapon", weapon: "baby-missile" });
      const tanks = last(screen, "field").field.tanks;
      const target = tanks
        .filter((tank) => tank.id !== 0)
        .sort((a, b) => Math.abs(a.x - tanks[0].x) - Math.abs(b.x - tanks[0].x))[0];
      rooms.handle(ann, { type: "aim", angle: target.x > tanks[0].x ? 60 : 120, power: 0 });
      rooms.handle(ann, { type: "fire", guidance: "ballistic-guidance", target: target.id });
      expect(last(ann, "weapons").counts["ballistic-guidance"]).toBe(1);
      const aim = last(ann, "aim");
      expect(aim.id).toBe(0);
      expect(aim.power).toBeGreaterThan(0);
      expect(last(screen, "aim")).toEqual(aim);
      untilStill();
      vi.advanceTimersByTime(20000);

      // A Lazy Boy flies to its target, whatever the aim
      const energyOf = () => last(screen, "terrain").tanks.find((tank) => tank.id === target.id)!.energy;
      const before = energyOf();
      expect(before).toBeGreaterThan(0);
      rooms.handle(ann, { type: "aim", angle: 90, power: 100 });
      rooms.handle(ann, { type: "fire", guidance: "lazy-boy", target: target.id });
      expect(last(ann, "weapons").counts["lazy-boy"]).toBe(1);
      untilStill();
      expect(energyOf()).toBeLessThan(before);
    });

    it("fires with a guidance system at a point of the field, which has to be inside it", () => {
      const { screen, players } = startGame(100000);
      const [ann] = players;
      for (const weapon of ["lazy-boy", "ballistic-guidance"]) rooms.handle(ann, { type: "buy", weapon });
      for (const player of players) rooms.handle(player, { type: "ready" });
      expect(state(screen).phase).toBe("playing");
      const { field } = last(screen, "field");

      // A point beside the field is no target
      for (const target of [
        { x: -1, y: 100 },
        { x: field.width + 1, y: 100 },
        { x: 100, y: -1 },
        { x: 100, y: field.height + 1 }
      ]) {
        rooms.handle(ann, { type: "fire", guidance: "lazy-boy", target });
      }
      expect(errors(ann)).toEqual(Array(4).fill({ type: "error", code: "not-allowed", re: "fire" }));
      expect(last(ann, "weapons").counts["lazy-boy"]).toBe(2);

      // A Lazy Boy goes off exactly at the point, here high in the sky over the tank that fired it
      const tank = field.tanks.find((candidate) => candidate.id === 0)!;
      const point = { x: Math.round(tank.x), y: 20 };
      rooms.handle(ann, { type: "fire", guidance: "lazy-boy", target: point });
      expect(last(ann, "weapons").counts["lazy-boy"]).toBe(1);
      untilStill();
      expect(last(screen, "explode")).toMatchObject(point);
      vi.advanceTimersByTime(20000);

      // Ballistic Guidance chooses the power for a point too, and tells it
      const aside = tank.x < field.width / 2 ? 1 : -1;
      const ground = { x: Math.round(tank.x + aside * 300), y: Math.round(tank.y) };
      rooms.handle(ann, { type: "aim", angle: aside === 1 ? 60 : 120, power: 0 });
      rooms.handle(ann, { type: "fire", guidance: "ballistic-guidance", target: ground });
      expect(last(ann, "weapons").counts["ballistic-guidance"]).toBe(1);
      expect(last(ann, "aim").power).toBeGreaterThan(0);
    });

    it("puts up a force shield, which those who show the field see as one that deflects", () => {
      const { screen, players } = startGame(100000);
      const [ann] = players;
      rooms.handle(ann, { type: "buy", weapon: "force-shield" });
      expect(last(ann, "weapons").counts).toEqual({ "force-shield": 3 });
      for (const player of players) rooms.handle(player, { type: "ready" });
      rooms.handle(ann, { type: "use", item: "force-shield" });
      expect(last(ann, "energy")).toEqual({ type: "energy", energy: 100, shield: 150 });
      expect(last(screen, "terrain").tanks[0]).toMatchObject({ shield: 150, shieldMax: 150, deflects: true });
      expect(last(screen, "terrain").tanks[1].deflects).toBeUndefined();
    });

    it("puts up a super mag in place of a force shield: the tank repels and is proof against lasers, and deflects no more", () => {
      const { screen, players } = startGame(200000);
      const [ann] = players;
      rooms.handle(ann, { type: "buy", weapon: "force-shield" });
      rooms.handle(ann, { type: "buy", weapon: "super-mag" });
      rooms.handle(ann, { type: "buy", weapon: "mag-deflector" });
      for (const player of players) rooms.handle(player, { type: "ready" });
      rooms.handle(ann, { type: "use", item: "force-shield" });
      rooms.handle(ann, { type: "use", item: "super-mag" });
      const tank = last(screen, "terrain").tanks[0];
      expect(tank).toMatchObject({ shield: 200, shieldMax: 200, repels: 2.6, laserproof: true });
      expect(tank.deflects).toBeUndefined();
      rooms.handle(ann, { type: "use", item: "mag-deflector" });
      const weak = last(screen, "terrain").tanks[0];
      expect(weak).toMatchObject({ shield: 50, shieldMax: 50, repels: 1.6 });
      expect(weak.laserproof).toBeUndefined();
    });

    it("takes down the shield of a tank when its player says so: it is gone for good, with what it did", () => {
      const { screen, players } = startGame(100000);
      const [ann, bob] = players;
      rooms.handle(ann, { type: "buy", weapon: "force-shield" });
      for (const player of players) rooms.handle(player, { type: "ready" });
      // There is nothing to take down yet
      rooms.handle(ann, { type: "lower" });
      expect(errors(ann)).toContainEqual({ type: "error", code: "not-allowed", re: "lower" });
      rooms.handle(ann, { type: "use", item: "force-shield" });
      rooms.handle(ann, { type: "lower" });
      expect(last(ann, "energy")).toEqual({ type: "energy", energy: 100, shield: 0 });
      const tank = last(screen, "terrain").tanks[0];
      expect(tank).toMatchObject({ shield: 0, shieldMax: 0 });
      expect(tank.deflects).toBeUndefined();
      // The shield that was used is not given back
      expect(last(ann, "weapons").counts).toEqual({ "force-shield": 2 });
      // And nobody takes down the shield of another
      rooms.handle(bob, { type: "lower" });
      expect(errors(bob)).toContainEqual({ type: "error", code: "not-allowed", re: "lower" });
    });

    it("sells accessories beside the weapons, and buys them back", () => {
      const { screen, players } = startGame(100000);
      const [ann] = players;
      rooms.handle(ann, { type: "buy", weapon: "parachute" });
      rooms.handle(ann, { type: "buy", weapon: "battery" });
      rooms.handle(ann, { type: "buy", weapon: "shield" });
      expect(last(ann, "weapons").counts).toEqual({ parachute: 8, battery: 10, shield: 3 });
      expect(money(screen, 0)).toBe(100000 - 10000 - 5000 - 20000);
      rooms.handle(ann, { type: "sell", weapon: "shield" });
      expect(last(ann, "weapons").counts).toEqual({ parachute: 8, battery: 10 });
      expect(money(screen, 0)).toBe(65000 + 16000);

      // An accessory is not fired
      for (const player of players) rooms.handle(player, { type: "ready" });
      rooms.handle(ann, { type: "weapon", weapon: "battery" });
      expect(errors(ann)).toEqual([{ type: "error", code: "no-weapon", re: "weapon" }]);
      expect(last(ann, "weapons").selected).toBe("baby-missile");
    });

    it("gives energy back with a battery, and puts up a shield that takes the damage of others", () => {
      const { screen, players } = startGame(100000);
      const [ann, bob] = players;
      rooms.handle(ann, { type: "buy", weapon: "battery" });
      rooms.handle(ann, { type: "buy", weapon: "shield" });
      rooms.handle(ann, { type: "buy", weapon: "heavy-shield" });
      for (const player of players) rooms.handle(player, { type: "ready" });

      // A battery is of no use to a whole tank, and nobody uses what it does not have
      rooms.handle(ann, { type: "use", item: "battery" });
      rooms.handle(bob, { type: "use", item: "shield" });
      rooms.handle(ann, { type: "use", item: "parachute" });
      rooms.handle(screen, { type: "use", item: "battery" });
      expect(errors(ann)).toEqual([
        { type: "error", code: "not-allowed", re: "use" },
        { type: "error", code: "no-weapon", re: "use" }
      ]);
      expect(errors(bob)).toEqual([{ type: "error", code: "no-weapon", re: "use" }]);
      expect(errors(screen)).toEqual([{ type: "error", code: "not-allowed", re: "use" }]);

      // Ann hurts herself, and a battery gives ten of it back
      rooms.handle(ann, { type: "aim", angle: 90, power: 100 });
      rooms.handle(ann, { type: "fire" });
      vi.advanceTimersByTime(3100);
      const hurt = last(ann, "energy").energy;
      expect(hurt).toBeLessThan(90);
      rooms.handle(ann, { type: "use", item: "battery" });
      expect(last(ann, "energy")).toEqual({ type: "energy", energy: hurt + 10, shield: 0 });
      expect(last(ann, "weapons").counts.battery).toBe(9);
      expect(last(screen, "terrain").tanks.find((tank) => tank.id === 0)!.energy).toBe(hurt + 10);

      // A shield, and a heavier one in its place
      rooms.handle(ann, { type: "use", item: "shield" });
      expect(last(ann, "energy").shield).toBe(100);
      expect(last(screen, "terrain").tanks.find((tank) => tank.id === 0)).toMatchObject({
        shield: 100,
        shieldMax: 100
      });
      rooms.handle(ann, { type: "use", item: "heavy-shield" });
      expect(last(ann, "energy").shield).toBe(200);
      expect(last(ann, "weapons").counts).toMatchObject({ shield: 2, "heavy-shield": 1 });
    });

    it("tells those who show the field of a shield that a blast wore, though other blasts are still seen", () => {
      const { screen, players } = startGame(100000);
      const [ann, bob] = players;
      rooms.handle(ann, { type: "buy", weapon: "shield" });
      for (const player of players) rooms.handle(player, { type: "ready" });
      rooms.handle(ann, { type: "use", item: "shield" });
      rooms.handle(bob, { type: "fire" });
      // In place of the shot of Bob, a blast of his that has just faded and takes 30 from Ann, and
      // another that is still seen: the dirt does not settle before it is over, so the field does not change
      const blast = { owner: 1, weapon: "missile", x: 0, y: 0, vx: 0, vy: 0 };
      const inside = (rooms as unknown as { rooms: Map<string, { shots: unknown[] }> }).rooms;
      [...inside.values()][0].shots = [
        { ...blast, id: 1001, settlement: { ops: [], steps: 1, harm: { 0: 30 } } },
        { ...blast, id: 1002, settlement: { ops: [], steps: 600 } }
      ];
      const before = all(screen, "terrain").length;
      vi.advanceTimersByTime(SHOTS_INTERVAL);

      expect(last(ann, "energy")).toEqual({ type: "energy", energy: 100, shield: 70 });
      expect(all(screen, "terrain")).toHaveLength(before + 1);
      expect(last(screen, "terrain")).toMatchObject({ changes: [] });
      expect(last(screen, "terrain").tanks.find((tank) => tank.id === 0)).toMatchObject({ energy: 100, shield: 70 });
    });

    it("opens a parachute of a tank that falls, and takes it from what the player has", () => {
      const { screen, players } = startGame(100000);
      const [ann] = players;
      rooms.handle(ann, { type: "buy", weapon: "parachute" });
      rooms.handle(ann, { type: "buy", weapon: "riot-bomb" });
      for (const player of players) rooms.handle(player, { type: "ready" });
      // A Riot Bomb straight up comes down on the tank and takes the ground from under it
      rooms.handle(ann, { type: "weapon", weapon: "riot-bomb" });
      rooms.handle(ann, { type: "aim", angle: 90, power: 100 });
      rooms.handle(ann, { type: "fire" });
      vi.advanceTimersByTime(3100);
      expect(last(ann, "weapons").counts.parachute).toBe(7);
      expect(last(screen, "terrain").tanks.find((tank) => tank.id === 0)!.energy).toBe(100);
      // Those who show the field are told whose parachute opened, with the change that brings the tank down
      const opened = all(screen, "terrain").filter((message) => message.parachutes);
      expect(opened.map((message) => message.parachutes)).toEqual([[0]]);
    });

    it("opens no parachute when they are passive, or when the fall is under the safety threshold", () => {
      for (const change of [{ deployed: false }, { threshold: 100 }]) {
        const { screen, players } = startGame(100000);
        const [ann] = players;
        rooms.handle(ann, { type: "buy", weapon: "parachute" });
        rooms.handle(ann, { type: "buy", weapon: "riot-bomb" });
        for (const player of players) rooms.handle(player, { type: "ready" });
        rooms.handle(ann, { type: "parachutes", ...change });
        expect(last(ann, "weapons").parachutes).toEqual({ deployed: true, threshold: 5, ...change });
        rooms.handle(ann, { type: "weapon", weapon: "riot-bomb" });
        rooms.handle(ann, { type: "aim", angle: 90, power: 100 });
        rooms.handle(ann, { type: "fire" });
        vi.advanceTimersByTime(3100);
        expect(last(ann, "weapons").counts.parachute).toBe(8);
        expect(last(screen, "terrain").tanks.find((tank) => tank.id === 0)!.energy).toBeLessThan(100);
        expect(all(screen, "terrain").filter((message) => message.parachutes)).toEqual([]);
      }
    });

    it("sets the parachutes only in a round, and with classic turns only on the player's own turn", () => {
      const { screen, players } = startGame(100000, { turns: "classic" });
      rooms.handle(players[0], { type: "parachutes", deployed: false });
      expect(errors(players[0]).pop()).toEqual({ type: "error", code: "wrong-phase", re: "parachutes" });
      for (const player of players) rooms.handle(player, { type: "ready" });
      const turn = state(screen).turn!.player;
      const other = players[(turn + 1) % players.length];
      rooms.handle(other, { type: "parachutes", threshold: 20 });
      expect(errors(other).pop()).toEqual({ type: "error", code: "not-your-turn", re: "parachutes" });
      rooms.handle(players[turn], { type: "parachutes", threshold: 20 });
      rooms.handle(players[turn], { type: "parachutes", deployed: false });
      expect(last(players[turn], "weapons").parachutes).toEqual({ deployed: false, threshold: 20 });
    });

    it("pays for the damage to another tank, and more for destroying it", () => {
      const { screen, players } = startGame(0);
      const field = last(screen, "field").field;
      // The first tank from the left fires at the second with what the flight needs
      const [from, to] = [...field.tanks].sort((a, b) => a.x - b.x);
      const shooter = players[from.id];
      let paid = 0;
      for (let power = 150; power <= 700 && paid === 0; power += 5) {
        rooms.handle(shooter, { type: "aim", angle: 60, power });
        rooms.handle(shooter, { type: "fire" });
        vi.advanceTimersByTime(8000);
        paid = money(screen, from.id);
      }
      const energy = last(screen, "terrain").tanks.find((tank) => tank.id === to.id)!.energy;
      expect(energy).toBeLessThan(100);
      expect(paid).toBe((100 - energy) * 20 + (energy === 0 ? 1500 : 0));
    });
  });

  describe("fuel and moving", () => {
    /** A game of two in a mode of turns, where Ann has bought fuel: Ann's tank is of a type, Bob's a tank. */
    const startWithFuel = (turns: "classic" | "live", tank: TankType = "tank", more: string[] = []) => {
      rooms.shutdown();
      rooms = createRooms({});
      const screen = createRoom();
      const ann = member("Ann");
      rooms.handle(ann, { type: "join", token: last(screen, "token").token, name: "Ann", tank });
      const bob = joinRoom(screen, "Bob");
      rooms.handle(screen, {
        type: "settings",
        settings: { ...defaultSettings(), maxPlayers: 8, rounds: 3, turns, maxWind: 0, cash: 50000, armsLevel: 4 }
      });
      rooms.handle(screen, { type: "start" });
      for (const weapon of ["fuel", ...more]) rooms.handle(ann, { type: "buy", weapon });
      for (const player of [ann, bob]) rooms.handle(player, { type: "ready" });
      return { screen, ann, bob };
    };
    /** The field as the screen got it, with the tanks as they are now. */
    const fieldNow = (screen: Member) => {
      const field = last(screen, "field").field;
      const told = screen.messages.filter((message) => message.type === "terrain").pop();
      return { ...field, tanks: told ? told.tanks : field.tanks };
    };
    /** A way that Ann's tank can go with a step that does not slip, and where it gets. */
    const wayToGo = (screen: Member) => {
      const field = fieldNow(screen);
      const tank = field.tanks.find((candidate) => candidate.id === 0)!;
      for (const direction of [1, -1] as const) {
        // Where the tank can make two steps in a row
        const step = planMove(field, tank, direction);
        const next = step && planMove(field, { ...tank, x: step.x, y: step.y }, direction);
        if (step && step.fall === 0 && next) return { direction, step, tank };
      }
      throw new Error("Ann's tank cannot go anywhere");
    };

    it("sells fuel by the unit, a hundred for $10,000, but not to a fixed emplacement", () => {
      const { screen, ann } = startWithFuel("live");
      expect(last(ann, "weapons").counts).toEqual({ fuel: 100 });
      expect(state(screen).players[0].money).toBe(40000);

      const bunker = startWithFuel("live", "bunker");
      expect(last(bunker.ann, "weapons").counts).toEqual({});
      expect(errors(bunker.ann)).toEqual([{ type: "error", code: "not-allowed", re: "buy" }]);
    });

    it("tells the screen of the parachute of a tank that slips with fuel and falls", () => {
      const { screen, ann } = startWithFuel("live", "tank", ["parachute"]);
      const inside = (rooms as unknown as { rooms: Map<string, { field: FieldState }> }).rooms;
      const { field } = [...inside.values()][0];
      const tank = field.tanks.find((candidate) => candidate.id === 0)!;
      const half = widthOf(tank) / 2;
      // The ground is taken from under all of the tank but its left edge, and on to the right: a step
      // to the right takes it off the edge
      const from = Math.round(tank.x - half) + 2;
      for (let x = from; x <= Math.min(field.width - 1, from + 120); x++)
        field.terrain[x] = [tank.y + 40, field.height];
      const { y } = tank;
      rooms.handle(ann, { type: "move", direction: 1 });

      const told = last(screen, "terrain");
      expect(told.parachutes).toEqual([0]);
      expect(told.tanks.find((candidate) => candidate.id === 0)).toMatchObject({ y: y + 40, energy: 100 });
      expect(last(ann, "weapons").counts.parachute).toBe(7);

      // A step on the flat ground down there opens none
      rooms.handle(ann, { type: "move", direction: 1 });
      vi.advanceTimersByTime(MOVE_INTERVAL);
      rooms.handle(ann, { type: "move", direction: 1 });
      expect(last(screen, "terrain").parachutes).toBeUndefined();
    });

    it("moves a tank a step at a time for its fuel, and shows it to the screen", () => {
      const { screen, ann } = startWithFuel("live");
      const { direction, step } = wayToGo(screen);
      rooms.handle(ann, { type: "move", direction });
      expect(last(ann, "weapons").counts).toEqual({ fuel: 100 - step.cost });
      const tank = last(screen, "terrain").tanks.find((candidate) => candidate.id === 0)!;
      expect([tank.x, tank.y]).toEqual([step.x, step.y]);

      // A step that comes sooner than a tank takes them is dropped
      rooms.handle(ann, { type: "move", direction });
      expect(last(ann, "weapons").counts).toEqual({ fuel: 100 - step.cost });
      vi.advanceTimersByTime(MOVE_INTERVAL);
      rooms.handle(ann, { type: "move", direction });
      expect(last(ann, "weapons").counts.fuel).toBeLessThan(100 - step.cost);
      expect(errors(ann)).toEqual([]);
    });

    it("does not move a tank without fuel, or a fixed emplacement", () => {
      const { bob } = startWithFuel("live");
      rooms.handle(bob, { type: "move", direction: 1 });
      expect(errors(bob)).toEqual([{ type: "error", code: "no-weapon", re: "move" }]);

      const bunker = startWithFuel("live", "bunker");
      rooms.handle(bunker.ann, { type: "move", direction: 1 });
      expect(errors(bunker.ann)).toContainEqual({ type: "error", code: "not-allowed", re: "move" });
    });

    it("moves a tank in the classic mode only on the player's own turn, before the shot", () => {
      const { screen, ann, bob } = startWithFuel("classic");
      // Bob's turn first, if it is his
      if (state(screen).turn?.player === 1) {
        rooms.handle(ann, { type: "move", direction: 1 });
        expect(errors(ann)).toEqual([{ type: "error", code: "not-your-turn", re: "move" }]);
        ann.messages.length = 0;
        rooms.handle(bob, { type: "aim", angle: 90, power: 0 });
        rooms.handle(bob, { type: "fire" });
        vi.advanceTimersByTime(5000);
      }
      expect(state(screen).turn?.player).toBe(0);
      const { direction, step } = wayToGo(screen);
      rooms.handle(ann, { type: "move", direction });
      expect(last(ann, "weapons").counts.fuel).toBe(100 - step.cost);

      rooms.handle(ann, { type: "aim", angle: 90, power: 0 });
      rooms.handle(ann, { type: "fire" });
      vi.advanceTimersByTime(MOVE_INTERVAL);
      rooms.handle(ann, { type: "move", direction });
      expect(errors(ann)).toEqual([{ type: "error", code: "not-your-turn", re: "move" }]);
    });

    it("puts up a shield or uses a battery in the classic mode only on the player's own turn, before the shot", () => {
      const { screen, ann, bob } = startWithFuel("classic", "tank", ["shield", "battery"]);
      if (state(screen).turn?.player === 1) {
        rooms.handle(ann, { type: "use", item: "shield" });
        expect(errors(ann)).toEqual([{ type: "error", code: "not-your-turn", re: "use" }]);
        ann.messages.length = 0;
        rooms.handle(bob, { type: "aim", angle: 90, power: 0 });
        rooms.handle(bob, { type: "fire" });
        vi.advanceTimersByTime(5000);
      }
      expect(state(screen).turn?.player).toBe(0);
      rooms.handle(ann, { type: "use", item: "shield" });
      expect(last(ann, "energy").shield).toBe(100);

      // Once the shot is on its way, the turn is over for this too
      rooms.handle(ann, { type: "aim", angle: 90, power: 0 });
      rooms.handle(ann, { type: "fire" });
      rooms.handle(ann, { type: "use", item: "shield" });
      rooms.handle(ann, { type: "use", item: "battery" });
      expect(errors(ann)).toEqual([
        { type: "error", code: "not-your-turn", re: "use" },
        { type: "error", code: "not-your-turn", re: "use" }
      ]);
      expect(last(ann, "weapons").counts).toMatchObject({ shield: 2, battery: 10 });
    });

    it("puts up a shield in the live mode at any time", () => {
      const { ann } = startWithFuel("live", "tank", ["shield"]);
      rooms.handle(ann, { type: "use", item: "shield" });
      expect(errors(ann)).toEqual([]);
      expect(last(ann, "energy").shield).toBe(100);
    });
  });

  describe("online rooms", () => {
    const of = <Type extends ServerMessage["type"]>(member: Member, type: Type) =>
      member.messages.filter((message) => message.type === type) as Extract<ServerMessage, { type: Type }>[];
    const types = (member: Member) => member.messages.map((message) => message.type);

    /** A player who creates an online room. */
    const createOnline = (name: string, open = false, more: Partial<RoomState["settings"]> = {}) => {
      const creator = member(name);
      const settings = { ...defaultSettings(), maxWind: 0, ...more };
      rooms.handle(creator, { type: "create", mode: "online", name, public: open, settings });
      return creator;
    };
    /** A player who joins an online room with its link. */
    const joinOnline = (host: Member, name: string) => {
      const player = member(name);
      rooms.handle(player, { type: "join", token: last(host, "token").token, name });
      return player;
    };

    it("makes the one who creates the room its first player and its host, and gives it the link", () => {
      const ann = createOnline("Ann");
      expect(types(ann)).toEqual(["joined", "room", "token"]);
      expect(last(ann, "joined").id).toBe(0);
      expect(state(ann)).toMatchObject({
        mode: "online",
        phase: "lobby",
        host: 0,
        public: false,
        screen: false,
        players: [{ id: 0, name: "Ann", connected: true }]
      });
      // The code of the link does not change
      const { token } = last(ann, "token");
      expect(token).toHaveLength(JOIN_CODE_LENGTH);
      vi.advanceTimersByTime(60000);
      expect(of(ann, "token")).toHaveLength(1);
      const bob = joinOnline(ann, "Bob");
      expect(last(bob, "joined").id).toBe(1);
      expect(last(bob, "token").token).toBe(token);
      expect(state(ann).players.map((player) => player.name)).toEqual(["Ann", "Bob"]);
    });

    it("lets only the host start the game and remove players", () => {
      const ann = createOnline("Ann");
      const bob = joinOnline(ann, "Bob");
      rooms.handle(bob, { type: "start" });
      rooms.handle(bob, { type: "kick", id: 0 });
      expect(errors(bob)).toEqual([
        { type: "error", code: "not-allowed", re: "start" },
        { type: "error", code: "not-allowed", re: "kick" }
      ]);

      // The host does not remove itself: it leaves as anyone does
      rooms.handle(ann, { type: "kick", id: 0 });
      expect(errors(ann)).toEqual([{ type: "error", code: "not-allowed", re: "kick" }]);
      const cid = joinOnline(ann, "Cid");
      rooms.handle(ann, { type: "kick", id: 2 });
      expect(errors(cid)).toEqual([{ type: "error", code: "no-session" }]);
      rooms.handle(ann, { type: "start" });
      expect(state(bob)).toMatchObject({ phase: "playing", round: 1 });
    });

    it("lets only the host mute a player, which hides its name and stops its speech bubbles (issue 417)", () => {
      const ann = createOnline("Ann", true);
      const bob = joinOnline(ann, "Bob");
      const cid = joinOnline(ann, "Cid");

      // Not a player, not the host itself, nobody who is not there
      rooms.handle(bob, { type: "mute", id: 2, muted: true });
      rooms.handle(ann, { type: "mute", id: 0, muted: true });
      rooms.handle(ann, { type: "mute", id: 5, muted: true });
      expect(errors(bob)).toEqual([{ type: "error", code: "not-allowed", re: "mute" }]);
      expect(errors(ann)).toEqual([
        { type: "error", code: "not-allowed", re: "mute" },
        { type: "error", code: "not-allowed", re: "mute" }
      ]);

      rooms.handle(ann, { type: "mute", id: 2, muted: true });
      // Everyone, the muted player too, sees the stand-in name, and the real one is not sent
      for (const who of [ann, bob, cid]) {
        expect(state(who).players.map(({ name, muted }) => ({ name, muted }))).toEqual([
          { name: "Ann", muted: undefined },
          { name: "Bob", muted: undefined },
          { name: "Player 3", muted: true }
        ]);
      }

      rooms.handle(ann, { type: "start" });
      rooms.handle(cid, { type: "say", text: "You all stink" });
      expect(errors(cid)).toEqual([{ type: "error", code: "muted", re: "say" }]);
      expect(of(bob, "say")).toEqual([]);
      // A muted player still plays
      expect(state(cid).alive).toContain(2);

      rooms.handle(ann, { type: "mute", id: 2, muted: false });
      expect(state(bob).players[2]).toMatchObject({ name: "Cid" });
      expect(state(bob).players[2].muted).toBeUndefined();
      rooms.handle(cid, { type: "say", text: "Sorry" });
      expect(of(bob, "say")).toEqual([{ type: "say", id: 2, text: "Sorry" }]);
    });

    it("refuses a name with a listed word in a public room, and lets it into a private one (issue 492)", () => {
      // The host of a public room: no room is made, and the place of the address is not taken
      const rude = createOnline("Sh1thead", true);
      expect(errors(rude)).toEqual([{ type: "error", code: "bad-name", re: "create" }]);
      expect(of(rude, "joined")).toEqual([]);
      expect(rooms.size).toBe(0);

      // One who joins a public room, and can then try another name
      const ann = createOnline("Ann", true);
      const bob = member("Bob");
      const { token } = last(ann, "token");
      rooms.handle(bob, { type: "join", token, name: "f u c k e r" });
      expect(errors(bob)).toEqual([{ type: "error", code: "bad-name", re: "join" }]);
      expect(state(ann).players.map((player) => player.name)).toEqual(["Ann"]);
      rooms.handle(bob, { type: "join", token, name: "Scunthorpe" });
      expect(state(ann).players.map((player) => player.name)).toEqual(["Ann", "Scunthorpe"]);

      // A private room is among people who know each other
      const cid = createOnline("Shithead");
      expect(errors(cid)).toEqual([]);
      const dan = joinOnline(cid, "Bitch");
      expect(errors(dan)).toEqual([]);
      expect(state(cid).players.map((player) => player.name)).toEqual(["Shithead", "Bitch"]);
    });

    it("refuses a speech bubble with a listed word in a public room, and nobody gets it (issue 492)", () => {
      const ann = createOnline("Ann", true);
      const bob = joinOnline(ann, "Bob");
      rooms.handle(ann, { type: "start" });

      rooms.handle(bob, { type: "say", text: "You b1tch" });
      expect(errors(bob)).toEqual([{ type: "error", code: "bad-text", re: "say" }]);
      expect(of(ann, "say")).toEqual([]);
      expect(of(bob, "say")).toEqual([]);
      // What was refused does not count as said: the player can write something else at once
      rooms.handle(bob, { type: "say", text: "Nice shot, Scunthorpe!" });
      expect(errors(bob)).toHaveLength(1);
      expect(of(ann, "say")).toEqual([{ type: "say", id: 1, text: "Nice shot, Scunthorpe!" }]);
    });

    it("does not filter the speech bubbles of a private room (issue 492)", () => {
      const ann = createOnline("Ann");
      const bob = joinOnline(ann, "Bob");
      rooms.handle(ann, { type: "start" });
      rooms.handle(bob, { type: "say", text: "Oh shit" });
      expect(errors(bob)).toEqual([]);
      expect(of(ann, "say")).toEqual([{ type: "say", id: 1, text: "Oh shit" }]);
    });

    it("hides the name of a muted host in the list of public games", () => {
      const ann = createOnline("Ann", true);
      const bob = joinOnline(ann, "Bob");
      rooms.handle(ann, { type: "mute", id: 1, muted: true });
      // The host leaves, and the muted player who is left becomes the host
      rooms.handle(ann, { type: "leave" });
      expect(state(bob).host).toBe(1);
      const asker = member("Asker");
      rooms.handle(asker, { type: "list" });
      expect(last(asker, "rooms").rooms.map((room) => room.host)).toEqual(["Player 2"]);
    });

    it("has the settings it was created with, which nobody can change: others chose the room by them", () => {
      const ann = createOnline("Ann", true, { rounds: 3, turns: "live", walls: "rubber", maxPlayers: 4 });
      const bob = joinOnline(ann, "Bob");
      expect(state(bob).settings).toMatchObject({ rounds: 3, turns: "live", walls: "rubber", maxPlayers: 4 });

      rooms.handle(ann, { type: "settings", settings: { ...state(ann).settings, rounds: 1 } });
      rooms.handle(bob, { type: "settings", settings: { ...state(bob).settings, rounds: 1 } });
      expect(errors(ann)).toEqual([{ type: "error", code: "not-allowed", re: "settings" }]);
      expect(errors(bob)).toEqual([{ type: "error", code: "not-allowed", re: "settings" }]);
      expect(state(bob).settings.rounds).toBe(3);

      // Not after the game either, back in the lobby
      rooms.handle(ann, { type: "start" });
      expect(state(bob)).toMatchObject({ phase: "playing", settings: { rounds: 3 } });
    });

    it("shows the field to every player, and tells each what happens on it", () => {
      const ann = createOnline("Ann", false, { turns: "live" });
      const bob = joinOnline(ann, "Bob");
      rooms.handle(ann, { type: "start" });
      for (const player of [ann, bob]) {
        expect(
          last(player, "field")
            .field.tanks.map((tank) => tank.id)
            .sort()
        ).toEqual([0, 1]);
        expect(last(player, "aim").id).toBe(last(player, "joined").id);
      }

      // The aim of a player goes to the others, not back to the one who set it
      const aims = of(ann, "aim").length;
      rooms.handle(ann, { type: "aim", angle: 90, power: 100 });
      expect(of(ann, "aim")).toHaveLength(aims);
      expect(last(bob, "aim")).toEqual({ type: "aim", id: 0, angle: 90, power: 100 });

      rooms.handle(ann, { type: "fire" });
      vi.advanceTimersByTime(3000);
      for (const player of [ann, bob]) {
        expect(of(player, "shots").length).toBeGreaterThan(1);
        expect(last(player, "shots").shots).toEqual([]);
        expect(of(player, "explode")).toHaveLength(1);
        expect(last(player, "terrain").tanks).toHaveLength(2);
      }
      // What is said is shown to everyone, once
      rooms.handle(bob, { type: "say", text: "Missed me" });
      expect(of(ann, "say")).toEqual([{ type: "say", id: 1, text: "Missed me" }]);
      expect(of(bob, "say")).toHaveLength(1);
    });

    it("gives a player who returns the link, the field and what is its own", () => {
      const ann = createOnline("Ann", false, { turns: "live" });
      const bob = joinOnline(ann, "Bob");
      rooms.handle(ann, { type: "start" });
      rooms.disconnect(bob);
      expect(state(ann).players[1].connected).toBe(false);
      const again = member("Bob again");
      rooms.handle(again, { type: "resume", room: state(ann).room, playerKey: last(bob, "joined").playerKey });
      expect(types(again)).toEqual(["joined", "room", "token", "field", "aim", "reload", "energy", "weapons"]);
      expect(last(again, "field").field.tanks).toHaveLength(2);
    });

    it("passes the host on when the host leaves: to the one who has been in the room the longest", () => {
      const ann = createOnline("Ann");
      const bob = joinOnline(ann, "Bob");
      const cid = joinOnline(ann, "Cid");
      rooms.handle(ann, { type: "leave" });
      expect(state(bob)).toMatchObject({ host: 1, players: [{ name: "Bob" }, { name: "Cid" }] });
      rooms.handle(bob, { type: "kick", id: 2 });
      expect(errors(cid)).toEqual([{ type: "error", code: "no-session" }]);

      // The number of the one who left is free again, but the one who takes it is the newest in the room
      const dee = joinOnline(bob, "Dee");
      const eve = joinOnline(bob, "Eve");
      expect(last(dee, "joined").id).toBe(0);
      expect(last(eve, "joined").id).toBe(2);
      rooms.handle(bob, { type: "leave" });
      expect(state(eve).host).toBe(0);
    });

    it("waits ten seconds for a host that lost its connection, and then passes the host on", () => {
      const ann = createOnline("Ann");
      const bob = joinOnline(ann, "Bob");
      rooms.disconnect(ann);
      vi.advanceTimersByTime(9000);
      expect(state(bob).host).toBe(0);
      vi.advanceTimersByTime(1000);
      expect(state(bob).host).toBe(1);

      // The old host is a player still, and can come back as one
      const again = member("Ann again");
      rooms.handle(again, { type: "resume", room: state(bob).room, playerKey: last(ann, "joined").playerKey });
      expect(state(again)).toMatchObject({ host: 1, players: [{ name: "Ann", connected: true }, { name: "Bob" }] });
    });

    it("keeps the host that comes back in time, and has nobody to pass the host to when all are away", () => {
      const ann = createOnline("Ann");
      const bob = joinOnline(ann, "Bob");
      rooms.disconnect(ann);
      vi.advanceTimersByTime(5000);
      const again = member("Ann again");
      rooms.handle(again, { type: "resume", room: state(bob).room, playerKey: last(ann, "joined").playerKey });
      vi.advanceTimersByTime(20000);
      expect(state(bob).host).toBe(0);

      rooms.disconnect(bob);
      rooms.disconnect(again);
      vi.advanceTimersByTime(20000);
      const back = member("Bob again");
      rooms.handle(back, { type: "resume", room: state(bob).room, playerKey: last(bob, "joined").playerKey });
      expect(state(back).host).toBe(0);
    });

    it("goes on to the end with those who are left, and is gone when the last one leaves", () => {
      const ann = createOnline("Ann", false, { turns: "live", rounds: 2 });
      const bob = joinOnline(ann, "Bob");
      const cid = joinOnline(ann, "Cid");
      rooms.handle(ann, { type: "start" });
      rooms.handle(bob, { type: "leave" });
      expect(state(ann)).toMatchObject({ phase: "playing", round: 1 });
      expect(last(ann, "field").field.tanks).toHaveLength(2);

      // The round ends when the one who leaves was the last one in its way
      rooms.handle(cid, { type: "leave" });
      expect(last(ann, "roundOver")).toMatchObject({ round: 1, winner: 0 });
      vi.advanceTimersByTime(5000);
      expect(state(ann)).toMatchObject({ phase: "playing", round: 2, host: 0 });
      expect(rooms.size).toBe(1);
      rooms.handle(ann, { type: "leave" });
      expect(rooms.size).toBe(0);
    });

    it("keeps a room that everyone lost the connection to for a while, and then removes it", () => {
      const ann = createOnline("Ann");
      const bob = joinOnline(ann, "Bob");
      rooms.disconnect(ann);
      rooms.disconnect(bob);
      vi.advanceTimersByTime(ROOM_TIMEOUT - 1000);
      expect(rooms.size).toBe(1);
      const again = member("Bob again");
      rooms.handle(again, { type: "resume", room: state(bob).room, playerKey: last(bob, "joined").playerKey });
      vi.advanceTimersByTime(ROOM_TIMEOUT);
      expect(rooms.size).toBe(1);
      rooms.disconnect(again);
      vi.advanceTimersByTime(ROOM_TIMEOUT);
      expect(rooms.size).toBe(0);
    });

    it("lists the public rooms that can be joined: not private, started or full ones", () => {
      const ann = createOnline("Ann", true, { maxPlayers: 3 });
      createOnline("Bea", false);
      createRoom();
      const asker = member("asker");
      rooms.handle(asker, { type: "list" });
      expect(last(asker, "rooms").rooms).toEqual([
        {
          room: state(ann).room,
          token: last(ann, "token").token,
          host: "Ann",
          players: 1,
          settings: state(ann).settings,
          startsIn: 300000
        }
      ]);

      // Joined from the list, with its token
      const bob = member("Bob");
      rooms.handle(bob, { type: "join", token: last(asker, "rooms").rooms[0].token, name: "Bob" });
      expect(state(ann).players).toHaveLength(2);
      rooms.handle(asker, { type: "list" });
      expect(last(asker, "rooms").rooms[0].players).toBe(2);

      // Full: the game starts by itself, and the room is not in the list any more
      joinOnline(ann, "Cid");
      expect(state(ann).phase).toBe("playing");
      rooms.handle(asker, { type: "list" });
      expect(last(asker, "rooms").rooms).toEqual([]);
      const late = joinOnline(ann, "Dee");
      expect(late.messages).toEqual([{ type: "error", code: "wrong-phase", re: "join" }]);
    });

    it("lists the rooms with the most players first, and the older of two with as many", () => {
      const ann = createOnline("Ann", true);
      const bea = createOnline("Bea", true, { turns: "live" });
      const cid = createOnline("Cid", true);
      joinOnline(bea, "Dee");
      joinOnline(cid, "Eve");
      joinOnline(cid, "Fay");
      const asker = member("asker");
      rooms.handle(asker, { type: "list" });
      expect(last(asker, "rooms").rooms.map((room) => [room.host, room.players])).toEqual([
        ["Cid", 3],
        ["Bea", 2],
        ["Ann", 1]
      ]);
      // Each comes with its settings, to choose by
      expect(last(asker, "rooms").rooms[1].settings.turns).toBe("live");

      const gus = createOnline("Gus", true);
      rooms.handle(asker, { type: "list" });
      expect(last(asker, "rooms").rooms.map((room) => room.host)).toEqual(["Cid", "Bea", "Ann", "Gus"]);
      expect(state(gus).players).toHaveLength(1);
      expect(state(ann).players).toHaveLength(1);
    });

    it("has only so many online rooms, which does not stop hotseat rooms", () => {
      rooms.shutdown();
      rooms = createRooms({ maxOnlineRooms: 2 });
      createOnline("Ann");
      createOnline("Bea");
      const cid = createOnline("Cid");
      expect(cid.messages).toEqual([{ type: "error", code: "busy", re: "create" }]);
      const screen = createRoom();
      expect(last(screen, "created").room).toHaveLength(ROOM_ID_LENGTH);
    });

    it("starts the game by itself when the lobby has been open for five minutes, with those who are there", () => {
      const ann = createOnline("Ann", true);
      expect(state(ann).startsIn).toBe(300000);
      vi.advanceTimersByTime(120000);
      const bob = joinOnline(ann, "Bob");
      expect(state(bob)).toMatchObject({ phase: "lobby", startsIn: 180000 });
      const asker = member("asker");
      rooms.handle(asker, { type: "list" });
      expect(last(asker, "rooms").rooms[0].startsIn).toBe(180000);

      vi.advanceTimersByTime(179000);
      expect(state(bob).phase).toBe("lobby");
      vi.advanceTimersByTime(1000);
      expect(state(bob)).toMatchObject({ phase: "playing", round: 1, startsIn: null });
      expect(last(bob, "field").field.tanks).toHaveLength(2);
    });

    it("closes a room that nobody else came to in that time, and tells its player", () => {
      const ann = createOnline("Ann", true);
      vi.advanceTimersByTime(300000);
      expect(rooms.size).toBe(0);
      expect(errors(ann)).toEqual([{ type: "error", code: "no-room" }]);
      const asker = member("asker");
      rooms.handle(asker, { type: "list" });
      expect(last(asker, "rooms").rooms).toEqual([]);
    });

    it("does not wait for the time when the host starts the game, and opens the lobby anew after a game", () => {
      const ann = createOnline("Ann", false, { turns: "live", rounds: 1 });
      const bob = joinOnline(ann, "Bob");
      vi.advanceTimersByTime(60000);
      rooms.handle(ann, { type: "start" });
      expect(state(bob)).toMatchObject({ phase: "playing", startsIn: null });
      // The time of the lobby does nothing to a game that is going on
      vi.advanceTimersByTime(300000);
      expect(state(bob)).toMatchObject({ phase: "playing", round: 1 });

      rooms.handle(bob, { type: "leave" });
      vi.advanceTimersByTime(5000);
      expect(state(ann).phase).toBe("finished");
      rooms.handle(ann, { type: "lobby" });
      expect(state(ann)).toMatchObject({ phase: "lobby", startsIn: 300000 });
      // Alone in the new lobby: the room is closed when its time is out
      vi.advanceTimersByTime(300000);
      expect(rooms.size).toBe(0);
    });

    it("keeps the result of a game as it ended when a player leaves after it: the one who is left has not won by that", () => {
      const ann = createOnline("Ann", false, { turns: "live", rounds: 1 });
      const bob = joinOnline(ann, "Bob");
      const cid = joinOnline(ann, "Cid");
      rooms.handle(ann, { type: "start" });
      // Bob and Cid go during the round, and Ann wins it and the game
      rooms.handle(bob, { type: "leave" });
      rooms.handle(cid, { type: "leave" });
      vi.advanceTimersByTime(5000);
      expect(state(ann)).toMatchObject({ phase: "finished", players: [{ name: "Ann", wins: 1 }] });

      // A game of two that ended: the winner leaves, and the other still sees who won
      const dee = createOnline("Dee", false, { turns: "live", rounds: 1 });
      const eve = joinOnline(dee, "Eve");
      const fay = joinOnline(dee, "Fay");
      rooms.handle(dee, { type: "start" });
      rooms.handle(fay, { type: "leave" });
      const tanks = last(dee, "field").field.tanks;
      expect(tanks).toHaveLength(2);
      // Eve destroys herself: Dee wins the only round
      rooms.handle(eve, { type: "weapon", weapon: "baby-nuke" });
      rooms.handle(eve, { type: "aim", angle: 90, power: 100 });
      rooms.handle(eve, { type: "fire" });
      vi.advanceTimersByTime(10000);
      expect(state(eve)).toMatchObject({ phase: "finished" });
      const result = state(eve).players.map(({ name, wins }) => ({ name, wins }));
      expect(result).toEqual([
        { name: "Dee", wins: 1 },
        { name: "Eve", wins: 0 }
      ]);

      rooms.handle(dee, { type: "leave" });
      expect(state(eve).players.map(({ name, wins, connected }) => ({ name, wins, connected }))).toEqual([
        { name: "Dee", wins: 1, connected: false },
        { name: "Eve", wins: 0, connected: true }
      ]);
      // Eve is the host now, and the one who left is not in the next game, nor can it come back as that player
      expect(state(eve).host).toBe(1);
      rooms.handle(eve, { type: "lobby" });
      expect(state(eve)).toMatchObject({ phase: "lobby", players: [{ name: "Eve", wins: 0 }] });
      expect(state(eve).players).toHaveLength(1);

      // When the last one leaves a game that is over, the room is gone
      const size = rooms.size;
      rooms.handle(ann, { type: "leave" });
      expect(rooms.size).toBe(size - 1);
    });

    it.each(["classic", "live"] as const)("resets three consecutive %s matches on the same connections", (turns) => {
      const ann = createOnline("Ann", true, { turns, rounds: 1, cash: 50000, traces: true });
      const bob = joinOnline(ann, "Bob");
      const identities = [last(ann, "joined"), last(bob, "joined")];
      const token = last(ann, "token").token;
      const settings = state(ann).settings;

      for (let match = 0; match < 3; match++) {
        rooms.handle(ann, { type: "start" });
        expect(state(bob)).toMatchObject({
          room: identities[0].room,
          host: identities[0].id,
          phase: "playing",
          settings,
          round: 1,
          players: identities.map(({ id }, index) => ({
            id,
            name: index === 0 ? "Ann" : "Bob",
            wins: 0,
            money: 50000,
            connected: true
          }))
        });
        expect(last(ann, "field").field.tanks).toHaveLength(2);
        expect(last(ann, "field").field.tanks.every((tank) => tank.energy === 100 && tank.shield === 0)).toBe(true);
        expect(last(ann, "reload").time).toBe(0);
        const shooter = state(ann).turn?.player === 0 ? ann : bob;
        expect(last(shooter, "weapons")).toMatchObject({ selected: "baby-missile" });
        const startingKit = { ...last(shooter, "weapons").counts };

        rooms.handle(shooter, { type: "weapon", weapon: "baby-nuke" });
        rooms.handle(shooter, { type: "aim", angle: 90, power: 100 });
        rooms.handle(shooter, { type: "fire" });
        vi.advanceTimersByTime(15000);
        expect(state(ann).phase).toBe("finished");
        expect(
          state(ann)
            .players.map((player) => player.wins)
            .sort()
        ).toEqual([0, 1]);
        expect(last(shooter, "weapons").counts["baby-nuke"]).toBe(startingKit["baby-nuke"] - 1);

        rooms.handle(bob, { type: "lobby" });
        expect(errors(bob).at(-1)).toMatchObject({ code: "not-allowed", re: "lobby" });
        rooms.handle(ann, { type: "lobby" });
        expect(state(bob)).toMatchObject({ phase: "lobby", round: 0, turn: null, shop: null });
        expect(all(ann, "joined")).toEqual([identities[0]]);
        expect(all(bob, "joined")).toEqual([identities[1]]);
        expect(ann.closed || bob.closed).toBe(false);
        rooms.handle(ann, { type: "list" });
        expect(last(ann, "rooms").rooms[0].token).toBe(token);
      }
    });

    it("releases the creator's online room allowance when they leave a finished match", () => {
      rooms.shutdown();
      rooms = createRooms({ addressOf: (who) => who.name, kit: true, shopTime: 0 });
      const ann = createOnline("Ann", false, { turns: "live", rounds: 1 });
      const bob = joinOnline(ann, "Bob");
      rooms.handle(ann, { type: "start" });
      rooms.handle(bob, { type: "weapon", weapon: "baby-nuke" });
      rooms.handle(bob, { type: "aim", angle: 90, power: 100 });
      rooms.handle(bob, { type: "fire" });
      vi.advanceTimersByTime(15000);
      expect(state(bob)).toMatchObject({ phase: "finished", players: [{ wins: 1 }, { wins: 0 }] });
      const oldRoom = state(bob).room;

      rooms.handle(ann, { type: "leave" });
      rooms.handle(ann, { type: "create", mode: "online", name: "Ann", public: false, settings: defaultSettings() });
      expect(state(ann).room).not.toBe(oldRoom);
      expect(state(bob)).toMatchObject({ room: oldRoom, phase: "finished", host: 1 });
      expect(errors(ann)).toEqual([]);
    });

    it("lets one address have one online room at a time", () => {
      rooms.shutdown();
      rooms = createRooms({ addressOf: (who) => who.name.split(" ")[0] });
      const create = (name: string) => {
        const creator = member(name);
        const settings = { ...defaultSettings(), maxWind: 0 };
        rooms.handle(creator, { type: "create", mode: "online", name: "Ann", public: true, settings });
        return creator;
      };
      const first = create("home laptop");
      const second = create("home phone");
      expect(second.messages).toEqual([{ type: "error", code: "busy", re: "create" }]);
      const other = create("office laptop");
      expect(last(other, "joined").id).toBe(0);

      // A hotseat room is another matter, and when the online room is gone there can be a new one
      rooms.handle(second, { type: "create", mode: "hotseat" });
      expect(last(second, "created").room).toHaveLength(ROOM_ID_LENGTH);
      rooms.handle(first, { type: "leave" });
      const third = create("home tablet");
      expect(last(third, "joined").id).toBe(0);
    });

    it("keeps hotseat rooms as they were: the screen is the host, and no player is", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      expect(state(screen)).toMatchObject({ mode: "hotseat", host: null, public: false });
      rooms.handle(ann, { type: "start" });
      expect(errors(ann)).toEqual([{ type: "error", code: "not-allowed", re: "start" }]);
    });
  });

  describe("teams", () => {
    const money = (of: Member) => state(of).players.map((player) => player.money);
    const wins = (of: Member) => state(of).players.map((player) => player.wins);

    /**
     * A game of three in the live mode with a team mode: Ann and Cid are in the first team and Bob in the second,
     * as those who join are put, unless the teams are given.
     */
    const startGame = (
      teams: RoomState["settings"]["teams"],
      chosen?: number[],
      more: Partial<RoomState["settings"]> = {},
      options: RoomsOptions<Member> = { shopTime: 0 }
    ) => {
      rooms.shutdown();
      rooms = createRooms(options);
      const screen = createRoom();
      const players = [joinRoom(screen, "Ann"), joinRoom(screen, "Bob"), joinRoom(screen, "Cid")];
      // The teams stay even on the way: a player changes when it may, until everyone is where it was put
      for (let round = 0; chosen && round < chosen.length; round++) {
        chosen.forEach((team, id) => {
          const now = state(screen).players;
          if (now[id].team !== team && mayChangeTeam(now, now[id].team, team)) {
            rooms.handle(players[id], { type: "team", team });
          }
        });
      }
      if (chosen) expect(state(screen).players.map((player) => player.team)).toEqual(chosen);
      rooms.handle(screen, {
        type: "settings",
        settings: { ...defaultSettings(), rounds: 3, turns: "live", maxWind: 0, tunnelling: false, teams, ...more }
      });
      rooms.handle(screen, { type: "start" });
      return { screen, players };
    };
    /** A player fires Baby Missiles straight up at low power until they have come down on its own tank often enough to destroy it. */
    const destroySelf = (who: Member) => {
      for (let shot = 0; shot < 20 && last(who, "energy").energy > 0; shot++) {
        rooms.handle(who, { type: "aim", angle: 90, power: 100 });
        rooms.handle(who, { type: "fire" });
        // Long enough to reload, too
        vi.advanceTimersByTime(3100);
        untilStill();
      }
    };
    /**
     * A game where the first tank from the left and the second are in one team and the third in the other: the
     * fields of a seed are the same, so the places are looked up in a game before it.
     */
    const startNeighbours = (teams: RoomState["settings"]["teams"]) => {
      const before = startGame("none");
      const order = [...last(before.screen, "field").field.tanks].sort((a, b) => a.x - b.x).map((tank) => tank.id);
      const chosen = [0, 1, 2].map((id) => (id === order[2] ? 1 : 0));
      const { screen, players } = startGame(teams, chosen);
      expect([...last(screen, "field").field.tanks].sort((a, b) => a.x - b.x).map((tank) => tank.id)).toEqual(order);
      return { screen, shooter: players[order[0]], from: order[0], to: order[1], third: players[order[2]] };
    };
    /** The first tank from the left fires at the second until a shot changes its money: how much, and the energy left to the second. */
    const fireAtNeighbour = (screen: Member, shooter: Member, from: number, to: number) => {
      const start = money(screen)[from];
      let paid = 0;
      for (let power = 150; power <= 700 && paid === 0; power += 5) {
        rooms.handle(shooter, { type: "aim", angle: 60, power });
        rooms.handle(shooter, { type: "fire" });
        vi.advanceTimersByTime(8000);
        paid = money(screen)[from] - start;
      }
      return { paid, energy: last(screen, "terrain").tanks.find((tank) => tank.id === to)!.energy };
    };

    it("puts those who join by turns in the two teams, and lets a player change while the teams stay even", () => {
      const screen = createRoom();
      const players = [joinRoom(screen, "Ann"), joinRoom(screen, "Bob"), joinRoom(screen, "Cid")];
      const teams = () => state(screen).players.map((player) => player.team);
      const refused = [{ type: "error", code: "not-allowed", re: "team" }];
      expect(teams()).toEqual([0, 1, 0]);
      expect(state(screen).settings.teams).toBe("none");

      // One of the larger team may change: the teams are then as even
      rooms.handle(players[0], { type: "team", team: 1 });
      expect(teams()).toEqual([1, 1, 0]);
      // One of the smaller team may not: three against none is not even
      rooms.handle(players[2], { type: "team", team: 1 });
      expect(errors(players[2])).toEqual(refused);
      expect(teams()).toEqual([1, 1, 0]);
      // The next one evens out the teams, and then nobody can change
      const dee = joinRoom(screen, "Dee");
      expect(teams()).toEqual([1, 1, 0, 0]);
      rooms.handle(dee, { type: "team", team: 1 });
      expect(errors(dee)).toEqual(refused);
      // One who joins with a team is in it, while the team has less than half of the places of the room
      const eve = member("Eve");
      rooms.handle(eve, { type: "join", token: last(screen, "token").token, name: "Eve", team: 1 });
      expect(teams()).toEqual([1, 1, 0, 0, 1]);

      // Only a player has a team, and only until the game starts
      rooms.handle(screen, { type: "team", team: 1 });
      expect(errors(screen)).toEqual(refused);
      rooms.handle(screen, { type: "start" });
      rooms.handle(players[1], { type: "team", team: 0 });
      expect(errors(players[1])).toEqual([{ type: "error", code: "wrong-phase", re: "team" }]);
      expect(teams()).toEqual([1, 1, 0, 0, 1]);
    });

    it("puts one who joins with a team in the other when the team has half of the places of the room", () => {
      const screen = createRoom();
      rooms.handle(screen, { type: "settings", settings: { ...defaultSettings(), maxPlayers: 4, teams: "standard" } });
      const token = () => last(screen, "token").token;
      for (const name of ["Ann", "Bob", "Cid"]) {
        rooms.handle(member(name), { type: "join", token: token(), name, team: 0 });
      }
      expect(state(screen).players.map((player) => player.team)).toEqual([0, 0, 1]);
    });

    it("makes the teams even when the game starts, if players have left the lobby", () => {
      const screen = createRoom();
      const players = ["Ann", "Bob", "Cid", "Dee"].map((name) => joinRoom(screen, name));
      const teams = () => state(screen).players.map((player) => player.team);
      rooms.handle(screen, { type: "settings", settings: { ...defaultSettings(), teams: "standard" } });
      expect(teams()).toEqual([0, 1, 0, 1]);
      rooms.handle(players[1], { type: "leave" });
      rooms.handle(players[3], { type: "leave" });
      expect(teams()).toEqual([0, 0]);
      rooms.handle(screen, { type: "start" });
      // The last of the larger team changes: a game of teams always has two sides
      expect(teams()).toEqual([0, 1]);
    });

    it("changes nothing with no teams: the round goes on until one tank is left, whatever the teams of the players", () => {
      const { screen, players } = startGame("none");
      destroySelf(players[1]);
      expect(all(screen, "roundOver")).toEqual([]);
      destroySelf(players[0]);
      expect(all(screen, "roundOver")).toEqual([{ type: "roundOver", round: 1, winner: 2 }]);
      expect(wins(screen)).toEqual([0, 0, 1]);
      expect(money(screen)).toEqual([-1500, -1500, 5000]);
    });

    it("ends a Standard round when the tanks left are of one team: the team wins, and those left share the reward", () => {
      const { screen, players } = startGame("standard");
      destroySelf(players[1]);
      expect(all(screen, "roundOver")).toEqual([{ type: "roundOver", round: 1, winner: null, team: 0 }]);
      // Each player of the team has won the round, and the 5,000 of the last one left is between the two who are
      expect(wins(screen)).toEqual([1, 0, 1]);
      expect(money(screen)).toEqual([2500, -1500, 2500]);
      vi.advanceTimersByTime(5000);
      expect(state(screen)).toMatchObject({ phase: "playing", round: 2 });
    });

    it("gives a round to the whole team also when one of it is left, who alone gets the reward", () => {
      const { screen, players } = startGame("standard");
      destroySelf(players[0]);
      expect(all(screen, "roundOver")).toEqual([]);
      destroySelf(players[1]);
      expect(last(screen, "roundOver")).toEqual({ type: "roundOver", round: 1, winner: 2, team: 0 });
      expect(wins(screen)).toEqual([1, 0, 1]);
      expect(money(screen)).toEqual([-1500, -1500, 5000]);
    });

    it("charges for the damage to a teammate what damage to oneself costs", () => {
      const { screen, shooter, from, to } = startNeighbours("standard");
      const { paid, energy } = fireAtNeighbour(screen, shooter, from, to);
      expect(energy).toBeLessThan(100);
      expect(paid).toBe(-(100 - energy) * 15);
      expect(state(screen).players[from].score).toBe(paid);
    });

    it("charges 1,500 for destroying a teammate with Basic scoring, and nothing for less", () => {
      const before = startGame("none");
      const order = [...last(before.screen, "field").field.tanks].sort((a, b) => a.x - b.x).map((tank) => tank.id);
      const chosen = [0, 1, 2].map((id) => (id === order[2] ? 1 : 0));
      const { screen, players } = startGame("standard", chosen, { scoring: "basic" });
      const shooter = players[order[0]];
      let energy = 100;
      for (let power = 150; power <= 700 && energy > 0; power += energy < 100 ? 0 : 5) {
        // A hit that does not destroy costs nothing
        expect(money(screen)[order[0]]).toBe(0);
        rooms.handle(shooter, { type: "aim", angle: 60, power });
        rooms.handle(shooter, { type: "fire" });
        vi.advanceTimersByTime(8000);
        energy = last(screen, "terrain").tanks.find((tank) => tank.id === order[1])!.energy;
      }
      expect(energy).toBe(0);
      expect(money(screen)[order[0]]).toBe(-1500);
    });

    it("keeps a Vicious round going until one tank is left, which alone wins it", () => {
      const { screen, players } = startGame("vicious");
      destroySelf(players[1]);
      // One team is left: now everyone is against everyone
      expect(all(screen, "roundOver")).toEqual([]);
      expect(state(screen).alive).toEqual([0, 2]);
      destroySelf(players[0]);
      expect(all(screen, "roundOver")).toEqual([{ type: "roundOver", round: 1, winner: 2 }]);
      expect(wins(screen)).toEqual([0, 0, 1]);
      expect(money(screen)).toEqual([-1500, -1500, 5000]);
    });

    it("charges for hitting a teammate in a Vicious game while another team is left, and pays for it after that", () => {
      const allied = startNeighbours("vicious");
      const first = fireAtNeighbour(allied.screen, allied.shooter, allied.from, allied.to);
      expect(first.paid).toBe(-(100 - first.energy) * 15);

      const alone = startNeighbours("vicious");
      destroySelf(alone.third);
      expect(all(alone.screen, "roundOver")).toEqual([]);
      const { paid, energy } = fireAtNeighbour(alone.screen, alone.shooter, alone.from, alone.to);
      expect(energy).toBeLessThan(100);
      expect(paid).toBe((100 - energy) * 20 + (energy === 0 ? 1500 : 0));
    });

    it("gives a Corporate team one bank account: what one earns or spends is the money of all of it", () => {
      const { screen, players } = startGame("corporate", undefined, { cash: 10000 }, {});
      const [ann, bob, cid] = players;
      // The account of a team starts with the money of each of its players
      expect(state(screen).phase).toBe("shop");
      expect(money(screen)).toEqual([20000, 10000, 20000]);
      rooms.handle(ann, { type: "buy", weapon: "missile" });
      expect(money(screen)).toEqual([18125, 10000, 18125]);
      // What is bought is the buyer's own
      expect(last(ann, "weapons").counts).toEqual({ missile: 5 });
      expect(last(cid, "weapons").counts).toEqual({});
      for (const player of players) rooms.handle(player, { type: "ready" });

      destroySelf(bob);
      expect(last(screen, "roundOver")).toEqual({ type: "roundOver", round: 1, winner: null, team: 0 });
      // The reward of the two who are left goes to the one account, and each has scored its half
      expect(money(screen)).toEqual([23125, 8500, 23125]);
      expect(state(screen).players.map((player) => player.score)).toEqual([2500, -1500, 2500]);

      // The interest is paid once to an account, not once for each player of the team
      vi.advanceTimersByTime(5000);
      expect(state(screen).phase).toBe("shop");
      expect(money(screen)).toEqual([24281, 8925, 24281]);
      expect(state(screen).players.map((player) => player.interest)).toEqual([1156, 425, 1156]);
      // One of a team can spend what the other earned, down to the last dollar
      rooms.handle(cid, { type: "buy", weapon: "missile" });
      expect(money(screen)).toEqual([22406, 8925, 22406]);
    });

    it("gives everyone an account of its own again in the next game, when the teams are not Corporate any more", () => {
      const { screen, players } = startGame("corporate", undefined, { rounds: 1, cash: 10000 }, {});
      for (const player of players) rooms.handle(player, { type: "ready" });
      destroySelf(players[1]);
      vi.advanceTimersByTime(5000);
      expect(state(screen).phase).toBe("finished");
      rooms.handle(screen, { type: "lobby" });
      rooms.handle(screen, { type: "settings", settings: { ...state(screen).settings, teams: "standard" } });
      rooms.handle(screen, { type: "start" });
      expect(money(screen)).toEqual([10000, 10000, 10000]);
      rooms.handle(players[0], { type: "buy", weapon: "missile" });
      expect(money(screen)).toEqual([8125, 10000, 10000]);
    });

    it("tells the teams of a room to those who choose a game, and keeps them through a new game", () => {
      const ann = member("Ann");
      rooms.handle(ann, {
        type: "create",
        mode: "online",
        name: "Ann",
        public: true,
        settings: { ...defaultSettings(), teams: "vicious" }
      });
      const bob = member("Bob");
      rooms.handle(bob, { type: "list" });
      expect(last(bob, "rooms").rooms[0].settings.teams).toBe("vicious");
      rooms.handle(bob, { type: "join", token: last(ann, "token").token, name: "Bob" });
      expect(state(ann).players.map((player) => player.team)).toEqual([0, 1]);
    });
  });

  describe("playing again after a hotseat game", () => {
    /** A hotseat game of one round of Ann, Bob and Cid, which Cid wins: the results are shown when it returns. */
    const finishGame = (maxPlayers = DEFAULT_MAX_PLAYERS) => {
      const screen = createRoom();
      const players = ["Ann", "Bob", "Cid"].map((name) => joinRoom(screen, name));
      rooms.handle(screen, {
        type: "settings",
        settings: { ...defaultSettings(), maxPlayers, rounds: 1, turns: "live", tunnelling: false, cash: 10000 }
      });
      rooms.handle(screen, { type: "start" });
      for (const who of players.slice(0, 2)) {
        rooms.handle(who, { type: "weapon", weapon: "baby-nuke" });
        rooms.handle(who, { type: "aim", angle: 90, power: 100 });
        rooms.handle(who, { type: "fire" });
        untilStill();
      }
      vi.advanceTimersByTime(ROUND_PAUSE);
      expect(state(screen)).toMatchObject({ phase: "finished", again: { time: AGAIN_TIME, chosen: [] } });
      return { screen, players };
    };

    it("counts down the time to choose for everyone, and starts a fresh game with the same settings when it is out", () => {
      const { screen, players } = finishGame();
      const [ann, bob, cid] = players;
      const settings = state(screen).settings;
      expect(state(screen).players.map((player) => player.wins)).toEqual([0, 0, 1]);
      rooms.handle(ann, { type: "again" });
      rooms.handle(cid, { type: "again" });
      // Everyone sees who has chosen, and the same time
      vi.advanceTimersByTime(10000);
      rooms.handle(cid, { type: "again" });
      for (const who of [screen, ann, bob]) {
        expect(state(who).again?.chosen).toEqual([0, 2]);
        expect(state(who).again?.time).toBeGreaterThan(AGAIN_TIME - 10100);
        expect(state(who).again?.time).toBeLessThanOrEqual(AGAIN_TIME - 10000);
      }

      vi.advanceTimersByTime(AGAIN_TIME - 10000);
      // Bob did not choose: he is not in the room any more, and his phone is told so
      expect(errors(bob).pop()).toEqual({ type: "error", code: "left-out" });
      rooms.handle(bob, { type: "aim", angle: 10 });
      expect(errors(bob).pop()).toEqual({ type: "error", code: "not-allowed", re: "aim" });
      // The new game is a game of its own: from the first round, with the money of the start and no wins
      expect(state(screen)).toMatchObject({ phase: "playing", round: 1, settings, again: null });
      expect(state(screen).players.map(({ name, wins, money }) => ({ name, wins, money }))).toEqual([
        { name: "Ann", wins: 0, money: 10000 },
        { name: "Cid", wins: 0, money: 10000 }
      ]);
      expect(last(screen, "field").field.tanks.map((tank) => tank.id)).toEqual([0, 2]);
      expect(state(ann)).toMatchObject({ phase: "playing", round: 1 });
      expect(errors(ann)).toEqual([]);
    });

    it("starts the next game at once when everyone has chosen", () => {
      const { screen, players } = finishGame();
      for (const who of players.slice(0, 2)) rooms.handle(who, { type: "again" });
      expect(state(screen)).toMatchObject({ phase: "finished", again: { chosen: [0, 1] } });
      rooms.handle(players[2], { type: "again" });
      expect(state(screen)).toMatchObject({ phase: "playing", round: 1, again: null });
      expect(state(screen).players.map((player) => player.name)).toEqual(["Ann", "Bob", "Cid"]);
      for (const who of players) expect(errors(who)).toEqual([]);
    });

    it("goes back to the lobby with fewer than two who chose, where new players can join", () => {
      const { screen, players } = finishGame();
      rooms.handle(players[1], { type: "again" });
      vi.advanceTimersByTime(AGAIN_TIME);
      expect(state(screen)).toMatchObject({ phase: "lobby", round: 0, again: null, players: [{ name: "Bob" }] });
      expect(errors(players[0]).pop()).toEqual({ type: "error", code: "left-out" });
      expect(errors(players[2]).pop()).toEqual({ type: "error", code: "left-out" });
      const dee = joinRoom(screen, "Dee");
      expect(errors(dee)).toEqual([]);
      // The newcomer gets the lowest free number, as in any lobby
      expect(state(screen).players.map((player) => player.name)).toEqual(["Dee", "Bob"]);
    });

    it("goes back to an empty lobby when nobody chose", () => {
      const { screen } = finishGame();
      vi.advanceTimersByTime(AGAIN_TIME);
      expect(state(screen)).toMatchObject({ phase: "lobby", players: [] });
      expect(rooms.size).toBe(1);
    });

    it("does not wait for a player who leaves during the countdown, nor take one into the next game", () => {
      const { screen, players } = finishGame();
      const [ann, bob, cid] = players;
      rooms.handle(ann, { type: "again" });
      rooms.handle(bob, { type: "again" });
      // Cid won and leaves: the result stays, and the two others have chosen, so the next game starts
      rooms.handle(cid, { type: "leave" });
      expect(state(screen)).toMatchObject({ phase: "playing", round: 1 });
      expect(state(screen).players.map((player) => player.name)).toEqual(["Ann", "Bob"]);
      expect(errors(cid)).toEqual([]);
    });

    it("keeps the result of a player who left during the countdown until the next game, and refuses its choice", () => {
      const { screen, players } = finishGame();
      const [ann, bob, cid] = players;
      rooms.handle(bob, { type: "leave" });
      expect(state(screen)).toMatchObject({ phase: "finished", again: { chosen: [] } });
      expect(state(screen).players).toHaveLength(3);
      rooms.handle(bob, { type: "again" });
      expect(errors(bob).pop()).toEqual({ type: "error", code: "not-allowed", re: "again" });
      rooms.handle(ann, { type: "again" });
      rooms.handle(cid, { type: "again" });
      expect(state(screen).players.map((player) => player.name)).toEqual(["Ann", "Cid"]);
      expect(state(screen).phase).toBe("playing");
    });

    it("waits for a player whose phone is away, until the time is out", () => {
      const { screen, players } = finishGame();
      const [ann, bob, cid] = players;
      rooms.disconnect(cid);
      rooms.handle(ann, { type: "again" });
      rooms.handle(bob, { type: "again" });
      expect(state(screen).phase).toBe("finished");
      // Back in time, the phone can still choose
      const { room, playerKey } = last(cid, "joined");
      const back = member("Cid again");
      rooms.handle(back, { type: "resume", room, playerKey });
      expect(state(back).again?.chosen).toEqual([0, 1]);
      rooms.handle(back, { type: "again" });
      expect(state(screen)).toMatchObject({ phase: "playing", round: 1 });
      expect(state(screen).players).toHaveLength(3);
    });

    it("refuses the choice outside the countdown, and keeps the screen's New game as it was", () => {
      const { screen, players } = finishGame();
      const [ann] = players;
      rooms.handle(screen, { type: "again" });
      expect(errors(screen).pop()).toEqual({ type: "error", code: "not-allowed", re: "again" });
      rooms.handle(ann, { type: "again" });
      // New game from the screen: everyone who is in the room goes to the lobby, whether they chose or not
      rooms.handle(screen, { type: "lobby" });
      expect(state(screen)).toMatchObject({ phase: "lobby", again: null });
      expect(state(screen).players).toHaveLength(3);
      rooms.handle(ann, { type: "again" });
      expect(errors(ann).pop()).toEqual({ type: "error", code: "wrong-phase", re: "again" });
      // The countdown that was stopped does nothing any more
      vi.advanceTimersByTime(AGAIN_TIME);
      expect(state(screen)).toMatchObject({ phase: "lobby" });
      expect(state(screen).players).toHaveLength(3);
      for (const who of players) expect(errors(who).filter((error) => error.code === "left-out")).toEqual([]);
    });

    it("is not in an online room, whose host takes it back to the lobby", () => {
      const ann = member("Ann");
      rooms.handle(ann, {
        type: "create",
        mode: "online",
        name: "Ann",
        public: false,
        settings: { ...defaultSettings(), rounds: 1, turns: "live" }
      });
      const bob = member("Bob");
      rooms.handle(bob, { type: "join", token: last(ann, "token").token, name: "Bob" });
      rooms.handle(ann, { type: "start" });
      rooms.handle(bob, { type: "leave" });
      vi.advanceTimersByTime(ROUND_PAUSE);
      expect(state(ann)).toMatchObject({ phase: "finished", again: null });
      rooms.handle(ann, { type: "again" });
      expect(errors(ann).pop()).toEqual({ type: "error", code: "wrong-phase", re: "again" });
    });

    describe("new players joining during the countdown", () => {
      it("takes a new player into the next game, as one who chose, without starting the countdown again", () => {
        const { screen, players } = finishGame();
        const [ann, bob] = players;
        rooms.handle(ann, { type: "again" });
        vi.advanceTimersByTime(10000);
        const dee = joinRoom(screen, "Ann");
        expect(errors(dee)).toEqual([]);
        // A name and a colour that no one else has; no result in the game that finished
        expect(last(dee, "joined").id).toBe(3);
        expect(state(screen).players.map((player) => player.name)).toEqual(["Ann", "Bob", "Cid", "Ann 2"]);
        expect(state(screen)).toMatchObject({ phase: "finished", again: { chosen: [0, 3], joined: [3], full: false } });
        expect(state(dee).again?.time).toBeLessThanOrEqual(AGAIN_TIME - 10000);
        rooms.handle(dee, { type: "again" });
        expect(state(screen).again?.chosen).toEqual([0, 3]);

        vi.advanceTimersByTime(AGAIN_TIME - 10000);
        expect(errors(bob).pop()).toEqual({ type: "error", code: "left-out" });
        // The new player starts the next game as everyone does in a new game
        expect(state(screen)).toMatchObject({ phase: "playing", round: 1, again: null });
        expect(state(screen).players.map(({ name, wins, money }) => ({ name, wins, money }))).toEqual([
          { name: "Ann", wins: 0, money: 10000 },
          { name: "Ann 2", wins: 0, money: 10000 }
        ]);
        expect(last(screen, "field").field.tanks.map((tank) => tank.id)).toEqual([0, 3]);
        expect(errors(dee)).toEqual([]);
      });

      it("starts the next game at once when everyone else has chosen", () => {
        const { screen, players } = finishGame();
        const [ann, bob, cid] = players;
        rooms.handle(ann, { type: "again" });
        rooms.handle(bob, { type: "again" });
        joinRoom(screen, "Dee");
        expect(state(screen).phase).toBe("finished");
        rooms.handle(cid, { type: "again" });
        expect(state(screen)).toMatchObject({ phase: "playing", round: 1 });
        expect(state(screen).players.map((player) => player.name)).toEqual(["Ann", "Bob", "Cid", "Dee"]);
      });

      it("refuses a new player once the next game is full, not counting those who left", () => {
        const { screen, players } = finishGame(4);
        rooms.handle(players[1], { type: "leave" });
        expect(state(screen).again?.full).toBe(false);
        const dee = joinRoom(screen, "Dee");
        expect(errors(dee)).toEqual([]);
        expect(state(screen).again?.full).toBe(false);
        const eve = joinRoom(screen, "Eve");
        expect(errors(eve)).toEqual([]);
        expect(state(screen).again?.full).toBe(true);
        const fay = joinRoom(screen, "Fay");
        expect(errors(fay)).toEqual([{ type: "error", code: "room-full", re: "join" }]);
        // One who joined and leaves has no result to keep: the place is free again
        rooms.handle(eve, { type: "leave" });
        expect(state(screen).players.map((player) => player.name)).toEqual(["Ann", "Bob", "Cid", "Dee"]);
        expect(state(screen).again).toMatchObject({ chosen: [3], joined: [3], full: false });
      });

      it("refuses a new player after the countdown, once the next game has started", () => {
        const { screen, players } = finishGame();
        for (const who of players.slice(0, 2)) rooms.handle(who, { type: "again" });
        vi.advanceTimersByTime(AGAIN_TIME);
        expect(state(screen).phase).toBe("playing");
        const dee = joinRoom(screen, "Dee");
        expect(errors(dee)).toEqual([{ type: "error", code: "wrong-phase", re: "join" }]);
      });

      it("goes to the lobby with the new player when too few chose", () => {
        const { screen } = finishGame();
        joinRoom(screen, "Dee");
        vi.advanceTimersByTime(AGAIN_TIME);
        expect(state(screen)).toMatchObject({ phase: "lobby", again: null, players: [{ name: "Dee" }] });
      });
    });
  });

  describe("the limits of rooms", () => {
    const create = (name: string) => {
      const screen = member(name);
      rooms.handle(screen, { type: "create", mode: "hotseat" });
      return screen;
    };

    it("has only so many rooms in all", () => {
      rooms.shutdown();
      rooms = createRooms({ maxRooms: 2 });
      create("first");
      const second = create("second");
      const third = create("third");
      expect(third.messages).toEqual([{ type: "error", code: "busy", re: "create" }]);
      expect(rooms.size).toBe(2);

      const online = member("online");
      rooms.handle(online, {
        type: "create",
        mode: "online",
        name: "Ann",
        public: true,
        settings: defaultSettings()
      });
      expect(online.messages).toEqual([{ type: "error", code: "busy", re: "create" }]);

      // When a room is gone, there is room for another
      rooms.disconnect(second);
      vi.advanceTimersByTime(ROOM_TIMEOUT);
      rooms.handle(third, { type: "create", mode: "hotseat" });
      expect(last(third, "created").room).toHaveLength(ROOM_ID_LENGTH);
    });

    it("has only so many rooms from one address, and does not count those of others", () => {
      rooms.shutdown();
      // The address of a member is the first word of its name
      rooms = createRooms({ maxRoomsPerAddress: 2, addressOf: (who) => who.name.split(" ")[0] });
      create("home tv");
      create("home laptop");
      const third = create("home tablet");
      expect(third.messages).toEqual([{ type: "error", code: "busy", re: "create" }]);
      const other = create("office tv");
      expect(last(other, "created").room).toHaveLength(ROOM_ID_LENGTH);

      // Joining is not creating: any number of players can come from the address of the room
      for (const name of ["Ann", "Bob", "Cid"]) {
        const phone = member(`home ${name}`);
        rooms.handle(phone, { type: "join", token: last(other, "token").token, name });
        expect(last(phone, "joined").room).toBe(last(other, "created").room);
      }
    });
  });

  describe("spectators", () => {
    /** An online game of one round between Ann, its host, and Bob, which has started. */
    const onlineGame = (more: Partial<RoomState["settings"]> = {}) => {
      const ann = member("Ann");
      const settings = {
        ...defaultSettings(),
        maxWind: 0,
        rounds: 1,
        turns: "live" as const,
        tunnelling: false,
        ...more
      };
      rooms.handle(ann, { type: "create", mode: "online", name: "Ann", public: false, settings });
      const token = last(ann, "token").token;
      const bob = member("Bob");
      rooms.handle(bob, { type: "join", token, name: "Bob" });
      rooms.handle(ann, { type: "start" });
      return { ann, bob, token, room: last(ann, "joined").room };
    };
    const watch = (token: string, name = "tv") => {
      const tv = member(name);
      rooms.handle(tv, { type: "watch", token });
      return tv;
    };
    /** Every string in what a member has got, to look for secrets in it. */
    const strings = (of: Member) => JSON.stringify(of.messages);

    it("lets a big screen join a game in the middle of a round, and gives it the whole field as it is now", () => {
      const { ann, bob, token, room } = onlineGame();
      rooms.handle(ann, { type: "aim", angle: 70, power: 400 });
      const tv = watch(token.toUpperCase());

      expect(tv.messages.map((message) => message.type)).toEqual(["watching", "room", "field"]);
      expect(last(tv, "watching")).toEqual({ type: "watching", room });
      expect(state(tv)).toMatchObject({ room, phase: "playing", spectators: 1 });
      expect(state(tv).players.map((player) => player.name)).toEqual(["Ann", "Bob"]);
      expect(last(tv, "field").field.tanks.find((tank) => tank.id === 0)).toMatchObject({ angle: 70, power: 400 });
      // The players are told that someone watches, and nobody new is among them
      for (const player of [ann, bob]) expect(state(player)).toMatchObject({ spectators: 1, host: 0 });
      expect(state(ann).players).toHaveLength(2);
    });

    it("is not told the keys, the code or what only a player knows", () => {
      const { ann, bob, token } = onlineGame();
      const tv = watch(token);
      rooms.handle(ann, { type: "fire" });
      untilStill();
      const keys = [last(ann, "joined").playerKey, last(bob, "joined").playerKey];
      for (const key of keys) expect(strings(tv)).not.toContain(key);
      expect(strings(tv)).not.toContain(token);
      const types = new Set(tv.messages.map((message) => message.type));
      for (const type of ["joined", "created", "token", "weapons", "energy", "reload"] as const) {
        expect(types.has(type)).toBe(false);
      }
    });

    it("is shown what happens on the field, as the players are", () => {
      const { ann, token } = onlineGame();
      const tv = watch(token);
      rooms.handle(ann, { type: "aim", angle: 80 });
      expect(last(tv, "aim")).toMatchObject({ id: 0, angle: 80 });
      rooms.handle(ann, { type: "say", text: "Hello" });
      expect(last(tv, "say")).toEqual({ type: "say", id: 0, text: "Hello" });
      rooms.handle(ann, { type: "fire" });
      vi.advanceTimersByTime(SHOTS_INTERVAL * 2);
      expect(all(tv, "shots").some((message) => message.shots.length > 0)).toBe(true);
      untilStill();
      expect(all(tv, "explode").length).toBeGreaterThan(0);
    });

    it("cannot do anything in the game: the server refuses it, in an online room and in a hotseat room", () => {
      const { ann, token } = onlineGame();
      const tv = watch(token);
      const before = JSON.stringify(state(ann));
      const refused = [
        { type: "aim", angle: 10 },
        { type: "fire" },
        { type: "weapon", weapon: "missile" },
        { type: "move", direction: 1 },
        { type: "retreat" },
        { type: "say", text: "Hi" },
        { type: "use", item: "battery" },
        { type: "lower" },
        { type: "done" },
        { type: "parachutes", deployed: false },
        { type: "buy", weapon: "missile" },
        { type: "sell", weapon: "missile" },
        { type: "ready" },
        { type: "team", team: 1 },
        { type: "again" },
        { type: "start" },
        { type: "kick", id: 1 },
        { type: "lobby" },
        { type: "massKill" },
        { type: "settings", settings: defaultSettings() }
      ] as const;
      for (const message of refused) {
        rooms.handle(tv, message);
        expect(errors(tv).pop()).toEqual({ type: "error", code: "not-allowed", re: message.type });
      }
      expect(JSON.stringify(state(ann))).toBe(before);

      // The host of a hotseat room is its screen, which has no player either: a spectator is not taken for it
      const screen = createRoom();
      const cid = joinRoom(screen, "Cid");
      joinRoom(screen, "Dee");
      const other = watch(last(screen, "token").token);
      for (const message of [
        { type: "start" },
        { type: "kick", id: 0 },
        { type: "settings", settings: defaultSettings() }
      ] as const) {
        rooms.handle(other, message);
        expect(errors(other).pop()).toEqual({ type: "error", code: "not-allowed", re: message.type });
      }
      expect(state(screen)).toMatchObject({ phase: "lobby", spectators: 1 });
      expect(state(screen).players).toHaveLength(2);
      expect(cid.closed).toBe(false);
    });

    it("takes no place of a player, and does not start a full room or count as one who joined", () => {
      const ann = member("Ann");
      const settings = { ...defaultSettings(), maxPlayers: 2 };
      rooms.handle(ann, { type: "create", mode: "online", name: "Ann", public: true, settings });
      const token = last(ann, "token").token;
      const tv = watch(token);
      expect(state(tv)).toMatchObject({ phase: "lobby", spectators: 1 });
      // The room is still in the list, with one player, and a player can still join it
      const browser = member("browser");
      rooms.handle(browser, { type: "list" });
      expect(last(browser, "rooms").rooms).toEqual([expect.objectContaining({ players: 1 })]);
      const bob = member("Bob");
      rooms.handle(bob, { type: "join", token, name: "Bob" });
      expect(state(tv)).toMatchObject({ phase: "playing" });
      expect(last(tv, "field").field.tanks.map((tank) => tank.id)).toEqual([0, 1]);
    });

    it("has a limit in a room, and a place is free again when a spectator leaves", () => {
      const { token } = onlineGame();
      const tvs = Array.from({ length: MAX_SPECTATORS }, (_, index) => watch(token, `tv ${index}`));
      const one = watch(token, "one too many");
      expect(one.messages).toEqual([{ type: "error", code: "room-full", re: "watch" }]);
      rooms.handle(tvs[0], { type: "leave" });
      expect(state(tvs[1]).spectators).toBe(MAX_SPECTATORS - 1);
      rooms.handle(one, { type: "watch", token });
      expect(last(one, "watching")).toBeDefined();
    });

    it("answers a code that is not of a room as joining does, and counts it among the wrong codes", () => {
      const tv = { ...member("tv"), address: "home" };
      for (let i = 0; i < MAX_WRONG_CODES; i++) rooms.handle(tv, { type: "watch", token: "zzzzzz" });
      expect(errors(tv).pop()).toEqual({ type: "error", code: "bad-token", re: "watch" });
      const { token } = onlineGame();
      rooms.handle(tv, { type: "watch", token });
      expect(errors(tv).pop()).toEqual({ type: "error", code: "too-many-codes", re: "watch" });
    });

    it("comes back after a lost connection or a reload without the players noticing more than the count", () => {
      const { ann, bob, token } = onlineGame();
      const tv = watch(token);
      rooms.disconnect(tv);
      expect(state(ann)).toMatchObject({ phase: "playing", spectators: 0 });
      expect(state(ann).players.every((player) => player.connected)).toBe(true);
      // Nothing more is sent to the connection that was lost
      const count = tv.messages.length;
      rooms.handle(ann, { type: "aim", angle: 20 });
      expect(tv.messages).toHaveLength(count);

      const again = watch(token);
      expect(again.messages.map((message) => message.type)).toEqual(["watching", "room", "field"]);
      expect(state(bob).spectators).toBe(1);
      // Watching twice on the same connection is still one spectator
      rooms.handle(again, { type: "watch", token });
      expect(state(bob).spectators).toBe(1);
    });

    it("leaves on its own, with no answer, and is told nothing more", () => {
      const { ann, token } = onlineGame();
      const tv = watch(token);
      rooms.handle(tv, { type: "leave" });
      expect(state(ann).spectators).toBe(0);
      const count = tv.messages.length;
      rooms.handle(ann, { type: "aim", angle: 20 });
      expect(tv.messages).toHaveLength(count);
    });

    it("follows the game through the results and the next game, until the room is gone", () => {
      const { ann, bob, token } = onlineGame();
      const tv = watch(token);
      rooms.handle(ann, { type: "massKill" });
      untilStill();
      expect(last(tv, "roundOver")).toMatchObject({ round: 1, winner: null });
      vi.advanceTimersByTime(ROUND_PAUSE);
      expect(state(tv).phase).toBe("finished");
      // Play again: the lobby, then a new game with a new field
      rooms.handle(ann, { type: "lobby" });
      expect(state(tv).phase).toBe("lobby");
      rooms.handle(ann, { type: "start" });
      expect(state(tv)).toMatchObject({ phase: "playing", round: 1 });
      expect(all(tv, "field")).toHaveLength(2);
      // The room goes when its players do, and the spectator is told so
      rooms.handle(bob, { type: "leave" });
      rooms.handle(ann, { type: "leave" });
      expect(last(tv, "error")).toEqual({ type: "error", code: "no-room" });
      expect(rooms.size).toBe(0);
    });

    it("does not keep a room that none of its players is connected to", () => {
      const { ann, bob, token } = onlineGame();
      const tv = watch(token);
      rooms.disconnect(ann);
      rooms.disconnect(bob);
      vi.advanceTimersByTime(ROOM_TIMEOUT);
      expect(rooms.size).toBe(0);
      expect(last(tv, "error")).toEqual({ type: "error", code: "no-room" });
    });

    it("stops being a player of a room when the same connection watches", () => {
      const { ann, bob, token } = onlineGame();
      rooms.handle(bob, { type: "watch", token });
      expect(state(ann).players.find((player) => player.id === 1)).toMatchObject({ connected: false });
      expect(state(ann).spectators).toBe(1);
      rooms.handle(bob, { type: "fire" });
      expect(errors(bob).pop()).toEqual({ type: "error", code: "not-allowed", re: "fire" });
    });

    it("watches a hotseat game too, beside its screen", () => {
      const screen = createRoom();
      const ann = joinRoom(screen, "Ann");
      joinRoom(screen, "Bob");
      rooms.handle(screen, { type: "start" });
      const tv = watch(last(screen, "token").token);
      expect(last(tv, "field").field.tanks).toHaveLength(2);
      rooms.handle(ann, { type: "aim", angle: 33 });
      expect(last(tv, "aim")).toMatchObject({ id: 0, angle: 33 });
      expect(last(screen, "aim")).toMatchObject({ id: 0, angle: 33 });
      expect(strings(tv)).not.toContain(last(screen, "created").hostKey);
    });
  });
});
