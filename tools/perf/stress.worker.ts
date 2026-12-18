/**
 * Plays the server for the stress scenes (scenes.ts): the real rules of the game (server/rooms.ts) in a worker, so that
 * the page does only what the page of an online or hotseat game does. The scenes reach into the private state of the
 * rules to fire, destroy and drop tanks at the moments they are scripted for; nothing of the rules is changed.
 */
import Rooms from "../../server/rooms";
import { defaultSettings, FieldState, ServerMessage, TankState, TANK_TYPES } from "../../shared/protocol";
import { DEATH_KINDS, deathShot, Shot } from "../../shared/sim/shots";
import type { Command, Session } from "./scenes";

/** What the page tells the worker. */
export type ToStress =
  | ({ t: "create"; view: "screen" | "play"; players?: number; endless?: boolean } & Session["open"])
  | { t: "begin" }
  | { t: "send"; m: unknown }
  | { t: "tanks" }
  | Command;

/** What the worker tells the page. */
export type FromStress =
  | { m: ServerMessage }
  | { ready: { room: string; hostKey: string | null; playerKey?: string } }
  | { tanks: TankState[]; scenery: FieldState["scenery"]; w: number; h: number; wind: number };

/** The parts of the rules and of a room that the scenes use, which are private to the rules. */
interface Player {
  id: number;
  key?: string;
  reloadedAt: number;
  weapons: Record<string, number>;
  weapon: string;
}
interface Room {
  id: string;
  token: string;
  hostKey: string | null;
  players: Player[];
  field: FieldState;
  shots: Shot[];
}
interface Rules {
  rooms: Map<string, Room>;
  handle(member: string, message: unknown): void;
  begin(room: Room): void;
  endRoundIfOver(room: Room): void;
  destroy(room: Room, tank: TankState): void;
  show(room: Room, message: unknown): void;
  startTicker(): void;
}

const scope = self as unknown as {
  onmessage: (e: MessageEvent<ToStress>) => void;
  postMessage: (m: FromStress) => void;
};
let rules: Rules;
let room: Room;
let members: string[] = [];
let last: (() => void) | undefined;
const tankOf = (id: number) => room.field.tanks.find((tank) => tank.id === id);

scope.onmessage = ({ data }) => {
  if (data.t === "create") {
    const { view, seed, players = 10, settings, scenery, wind, endless = true } = data;
    rules = new Rooms<string>(
      (member: string, message: ServerMessage) => {
        if (member === "page") scope.postMessage({ m: structuredClone(message) });
      },
      () => {},
      { seed, shopTime: 0 } as never
    ) as unknown as Rules;
    // A round that never ends, so that a scene is not cut short by its result
    if (endless) rules.endRoundIfOver = () => {};
    const begin = rules.begin.bind(rules);
    rules.begin = (started: Room) => {
      begin(started);
      room = started;
      // The scenery and the wind of the scene; a long game (memory.mjs) keeps those of its rounds
      started.field.scenery = { ...started.field.scenery!, ...scenery };
      if (wind !== undefined) started.field.wind = wind;
    };
    const full = { ...defaultSettings(), turns: "live", rounds: 5, maxPlayers: players, ...settings };
    members = Array.from({ length: players }, (_, i) => `p${i}`);
    if (view === "screen") {
      rules.handle("page", { type: "create", mode: "hotseat" });
      room = [...rules.rooms.values()][0];
      rules.handle("page", { type: "settings", settings: full });
    } else {
      members[0] = "page";
      rules.handle("page", {
        type: "create",
        mode: "online",
        name: "Spot",
        public: false,
        settings: full,
        tank: "tank"
      });
      room = [...rules.rooms.values()][0];
    }
    const join = (i: number) =>
      rules.handle(members[i], {
        type: "join",
        token: room.token,
        name: `Player ${i}`,
        tank: TANK_TYPES[i % TANK_TYPES.length]
      });
    for (let i = view === "screen" ? 0 : 1; i < players - 1; i++) join(i);
    // The last one joins when the page is ready to measure the start of the round
    last = () => join(players - 1);
    scope.postMessage({ ready: { room: room.id, hostKey: room.hostKey, playerKey: room.players[0]?.key } });
  } else if (data.t === "begin") last?.();
  else if (data.t === "send") rules.handle("page", data.m);
  else if (data.t === "heal") {
    room.field.tanks.forEach((tank) => (tank.energy = 100));
    rules.show(room, { type: "terrain", changes: [], tanks: room.field.tanks });
  } else if (data.t === "fire") {
    for (const { id, weapon, angle, power, at } of data.shots)
      setTimeout(() => {
        const player = room.players.find((one) => one.id === id);
        const tank = tankOf(id);
        if (!player || !tank || tank.energy <= 0) return;
        player.reloadedAt = 0;
        player.weapons[weapon] = 99;
        player.weapon = weapon;
        tank.angle = angle;
        tank.power = power;
        rules.show(room, { type: "aim", id, angle, power });
        rules.handle(members[id], { type: "fire" });
      }, at);
  } else if (data.t === "blow") {
    const { ids, spread, at = 0, kind } = data;
    ids.forEach((id, k) =>
      setTimeout(
        () => {
          const tank = tankOf(id);
          if (!tank || tank.energy <= 0) return;
          rules.destroy(room, tank);
          // A death of the kind that is asked for, in place of the one the place of the tank gives
          const death = DEATH_KINDS.find((one) => one.death === kind);
          if (death) room.shots[room.shots.length - 1] = deathShot(tank, tank.id, room.shots.at(-1)!.id, death);
          rules.show(room, { type: "terrain", changes: [], tanks: room.field.tanks });
          rules.startTicker();
        },
        at + (k * spread) / Math.max(1, ids.length - 1)
      )
    );
  } else if (data.t === "drop") {
    // The tanks are lifted up, and then told to have fallen to where they were, under their parachutes: what the
    // rules tell when the ground goes from under them
    const tanks = room.field.tanks;
    const high = structuredClone(tanks).map((tank) => ({ ...tank, y: Math.max(60, tank.y - data.by) }));
    rules.show(room, { type: "terrain", changes: [], tanks: high });
    setTimeout(
      () => rules.show(room, { type: "terrain", changes: [], tanks, parachutes: tanks.map((tank) => tank.id) }),
      200
    );
  } else if (data.t === "tanks")
    scope.postMessage({
      tanks: structuredClone(room.field.tanks),
      scenery: room.field.scenery,
      w: room.field.width,
      h: room.field.height,
      wind: room.field.wind
    });
};
