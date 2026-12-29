/**
 * The little scenes of the reference of the weapons and the accessories (issue 415): a small round of the real
 * game, run by its own rules (`server/rooms.ts`, as single player runs them, with no backend) and drawn by its own
 * field, where a tank uses the item. Nothing of it is made up for the page: what is seen is what the item does in a
 * game. The tanks are steered by a short script of what each does, in turn.
 */

import { findAccessory } from "../../shared/accessories";
import {
  ClientMessage,
  defaultSettings,
  FieldState,
  LandForm,
  RoomSettings,
  ServerMessage,
  TankState
} from "../../shared/protocol";
import { TANK_HEIGHT } from "../../shared/sim/field";
import { groundAt } from "../../shared/sim/terrain";
import { ballisticPower } from "../../shared/sim/ballistic";
import { turretTip } from "../../shared/sim/shots";
import { DEFAULT_WEAPON, findWeapon, MAX_CHARGE, POWER_PER_BATTERY } from "../../shared/weapons";
import Rooms from "../../server/rooms";
import { Api } from "../hooks/useApiConnection";
import { setScene } from "../tutorial/missions";

/** Who does something in a scene: the tank that shows the item, or the one it is shown on. */
export type Actor = "you" | "them";

/** What a tank does in a scene, one thing after another, each when what the last one did is over. */
export type Step =
  /** Uses an accessory: puts up a shield, uses a battery. */
  | { by: Actor; use: string }
  | {
      by: Actor;
      fire: string;
      /**
       * Where it aims: the degrees from the ground towards the other tank (by default an arc of 55), or "straight"
       * for right at it, as a Laser has to be aimed.
       */
      angle?: number | "straight";
      /** The power: by default the one that hits the other tank, times this. */
      power?: number;
      /** How much of the power that hits the other tank is used, to show what a guidance system corrects. */
      off?: number;
      /**
       * Whether it is aimed at the slope above the other tank instead of at the tank, so that it lands up there and
       * rolls down to it: for a roller.
       */
      uphill?: boolean;
      /**
       * How far in front of the other tank it is aimed at the ground, in pixels of the field, instead of at the tank:
       * for a weapon that digs, which does so only from the ground.
       */
      before?: number;
      guidance?: string;
      contact?: boolean;
    }
  /** Drives towards the other tank, so many steps. */
  | { by: Actor; move: number }
  /** Has put up its defences: the turn that Auto Defense gives before the first shot is over. */
  | { by: Actor; defended: true };

export interface Scene {
  steps: readonly Step[];
  /** The settings that the scene needs, on top of those of every scene. */
  settings?: Partial<RoomSettings>;
  /** The accessories each tank buys before the round, a bundle of each. */
  buy?: Partial<Record<Actor, readonly string[]>>;
  /** How many tanks there are: two by default. The others only stand there. */
  tanks?: number;
  /** The seed of the land. Each scene has one, so that it is the same each time. */
  seed?: number;
  /** The form of the land: Classic by default, as the scenes were made on it. */
  form?: LandForm;
  /** Sets up the field of the scene, once it has been made: a land of its own, and where the tanks stand on it. */
  stage?: (field: FieldState) => void;
}

/** A fire of a weapon at the other tank, as most scenes are. */
const shot = (weapon: string, more: Partial<Extract<Step, { fire: string }>> = {}): Step => ({
  by: "you",
  fire: weapon,
  ...more
});

/** Even ground that rises and falls a little, for what is not seen on a steep land. */
export const rolling = (x: number) => 0.7 + 0.02 * Math.sin(x * 21) + 0.012 * Math.sin(x * 47);
/** The same with a mound at the middle, `height` high as a part of the height of the field. */
const mound = (height: number) => (x: number) =>
  rolling(x) - height * Math.max(0, Math.cos(Math.min(1, Math.abs(x - 0.5) / 0.055) * (Math.PI / 2)));

/** The same with a hollow where the right tank stands. */
const hollow = (x: number) =>
  rolling(x) + 0.1 * Math.max(0, Math.cos(Math.min(1, Math.abs(x - 0.72) / 0.1) * (Math.PI / 2)));

type Ground = (x: number) => number;
/** A land of that ground with the tanks near each other. */
export const near = (ground: Ground) => (field: FieldState) =>
  setScene(field, { ground, player: 0.42, target: 0.58, wind: 0 });
/** The same with a usual shot between them. */
export const apart = (ground: Ground) => (field: FieldState) =>
  setScene(field, { ground, player: 0.28, target: 0.72, wind: 0 });

/** The scene of each item that has one, by its id. Those that have none have only their text and numbers. */
export function sceneOf(id: string): Scene | null {
  const weapon = findWeapon(id);
  if (weapon) {
    switch (weapon.kind) {
      case "mirv":
        return { steps: [shot(id, { angle: 70 })] };
      case "charge":
        // One that clears dirt reaches only as far as a couple of tanks: they stand near each other, with a mound
        // between them to clear, the higher the further it reaches. One that throws dirt needs no land of its own
        return {
          steps: [shot(id, { angle: 20 })],
          stage: weapon.dirt ? undefined : near(mound(weapon.radius / 300))
        };
      case "liquid":
        // It runs downhill, and fills the hollow that the tank is in
        return { steps: [shot(id)], stage: apart(hollow) };
      case "plasma":
        return { steps: [shot(id, { power: MAX_CHARGE * POWER_PER_BATTERY })], buy: { you: ["battery"] }, tanks: 4 };
      case "laser":
        // The beam goes only straight: on this land the way to the other tank is clear enough for it
        return {
          steps: [shot(id, { angle: "straight", power: MAX_CHARGE * POWER_PER_BATTERY })],
          buy: { you: ["battery"] },
          seed: 4
        };
      case "disrupter":
        // A Digger leaves tunnels with the dirt over them hanging, a lot of it, which the Earth Disrupter brings down
        return {
          steps: [shot("digger", { angle: 65, before: 60 }), shot(id, { angle: 90, power: 300 })],
          settings: { suspendDirt: 100 },
          seed: 10
        };
      case "roller":
        return { steps: [shot(id, { uphill: true })] };
      case "digger":
        // On a tank it fizzles, and from the side of a steep slope the one head of a Baby Digger soon comes out into
        // the air: here it comes down on a gentler one, and digs under the tank
        return { steps: [shot(id, { angle: 65, before: 60 })], seed: 10 };
      case "sandhog":
        // On a tank it goes off as one charge, with no tunnels
        return { steps: [shot(id, { angle: 65, before: 50 })] };
      default:
        return { steps: [shot(id)] };
    }
  }
  const accessory = findAccessory(id);
  if (!accessory) return null;
  switch (accessory.kind) {
    case "shield":
      return { steps: [{ by: "them", use: id }, shot("missile"), shot("missile")], buy: { them: [id] } };
    case "guidance": {
      // Each is shown on a shot that would miss without it, the way it is meant to be used
      const off: Record<string, Partial<Extract<Step, { fire: string }>>> = {
        "heat-guidance": { off: 0.94 },
        "ballistic-guidance": { off: 0.7 },
        "horz-guidance": { off: 1.12, angle: 50 },
        "vert-guidance": { off: 1.15, angle: 60 },
        "lazy-boy": { off: 0.6, angle: 40 }
      };
      return { steps: [shot("missile", { guidance: id, ...off[id] })], buy: { you: [id] } };
    }
    case "parachute":
      // The ground goes from under the tank, which floats down with the parachute
      return { steps: [shot("heavy-riot-bomb")], buy: { them: [id] } };
    case "battery":
      return {
        steps: [shot("missile"), { by: "them", use: id }, { by: "them", use: id }, { by: "them", use: id }],
        buy: { them: [id] }
      };
    case "fuel":
      // On this land no slope on its way is too steep for the tank
      return { steps: [{ by: "you", move: 40 }], buy: { you: [id] }, seed: 4 };
    case "trigger":
      return { steps: [shot("missile"), shot("missile", { contact: true })], buy: { you: [id] } };
    case "auto":
      return null;
  }
}

/** What every scene is played with: a small field, no wind, the live mode so that nobody waits for a turn. */
const SETTINGS: Partial<RoomSettings> = {
  fieldSize: "small",
  turns: "live",
  maxWind: 0,
  changingWind: false,
  sky: "shaded",
  rounds: 1,
  cash: 1000000,
  interest: 0,
  hostile: true,
  talkingTanks: "off",
  scannedMountains: 0,
  walls: "none"
};

/** How long nothing has to happen on the field before the next step, in milliseconds. */
const QUIET = 700;
/** How long the field is left to be seen after the last step, before the scene is over. */
const LINGER = 2200;
/** The angle of a usual shot, in degrees above the ground. */
const ARC = 55;

/** How far up the slope beside the other tank a roller is aimed at the most, in pixels of the field. */
const SLOPE_REACH = 200;

/**
 * The point at the top of the slope that goes down to a tank, on the side of it where the slope is the higher: where
 * a roller that lands rolls down to the tank. The tank itself is stepped over, and the slope is followed as long as
 * the ground rises.
 */
export function slopeAbove(field: Pick<FieldState, "terrain" | "height" | "width">, tank: Pick<TankState, "x">) {
  const climb = (direction: number) => {
    let x = tank.x + direction * TANK_HEIGHT;
    let top = groundAt(field.terrain, x, field.height);
    while (Math.abs(x - tank.x) < SLOPE_REACH && x + direction >= 0 && x + direction < field.width) {
      const next = groundAt(field.terrain, x + direction * 2, field.height);
      // Higher ground is a smaller y
      if (next > top) break;
      x += direction * 2;
      top = next;
    }
    return { x, y: top, rise: groundAt(field.terrain, tank.x, field.height) - top };
  };
  const [left, right] = [climb(-1), climb(1)];
  const best = left.rise >= right.rise ? left : right;
  return { x: Math.round(best.x), y: best.y };
}

/** The messages after which the field is still busy. */
const BUSY: readonly ServerMessage["type"][] = ["shots", "explode", "terrain", "burn", "beam"];

export interface Demo {
  /** What the field of the scene listens to, as a page listens to a server. */
  api: Api;
  room: string;
  /** Starts the scene, once the field listens. */
  start: () => void;
  /** Stops it, and everything it runs. */
  close: () => void;
  /** The items that a tank has used up in the scene so far, by their ids: what shows that it did what it is for. */
  used: () => ReadonlySet<string>;
  /** How far each shot that landed went along the ground after it landed, sideways, in pixels of the field. */
  rolled: () => readonly number[];
  /** How many of the steps have been done. */
  acted: () => number;
}

/**
 * Plays a scene. The field is that of the tank the item is shown on: it is told what everyone is told.
 *
 * @param onDone Told when the scene is over and has been seen.
 */
export function playScene(scene: Scene, onDone: () => void): Demo {
  const members = Array.from({ length: Math.max(2, scene.tanks ?? 2) }, (_, index) =>
    index === 0 ? "you" : index === 1 ? "them" : `other${index}`
  );
  const ids = new Map<string, number>();
  let field: FieldState | null = null;
  let room = "";
  let token = "";
  let started = false;
  let closed = false;
  let busyAt = 0;
  let acted = 0;
  const reloadUntil = new Map<string, number>();
  // What each tank has of each item, to tell what was used
  const owned = new Map<string, Record<string, number>>();
  const used = new Set<string>();
  // Where each shot that landed was first seen on the ground, and how far sideways it has gone from there
  const landedAt = new Map<number, number>();
  const rolledBy = new Map<number, number>();
  const listeners = new Set<(message: ServerMessage) => void>();
  // What the field is told before it listens is kept for it
  const kept: ServerMessage[] = [];
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = (run: () => void, wait: number) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      if (!closed) run();
    }, wait);
    timers.add(timer);
  };

  const rules = new Rooms<string>(
    (member, message) => {
      if (closed) return;
      if (message.type === "joined") {
        ids.set(member, message.id);
        room = message.room;
      }
      if (message.type === "token") token = message.token;
      if (message.type === "reload") reloadUntil.set(member, Date.now() + message.time);
      if (message.type === "weapons") {
        const before = owned.get(member) ?? {};
        for (const [id, count] of Object.entries(before)) if ((message.counts[id] ?? 0) < count) used.add(id);
        owned.set(member, { ...message.counts });
      }
      // The weapon there is no end of is not counted: that it went off shows it was fired
      if (message.type === "explode" && message.weapon === DEFAULT_WEAPON) used.add(DEFAULT_WEAPON);
      if (member !== "them") return;
      if (message.type === "field") field = message.field;
      if (message.type === "terrain" && field) field = { ...field, tanks: message.tanks };
      if (BUSY.includes(message.type)) busyAt = Date.now();
      if (message.type === "shots") {
        for (const each of message.shots) {
          if (!each.landed) continue;
          const from = landedAt.get(each.id) ?? each.x;
          landedAt.set(each.id, from);
          rolledBy.set(each.id, Math.max(rolledBy.get(each.id) ?? 0, Math.abs(each.x - from)));
        }
      }
      if (message.type === "room" && message.state.phase === "shop") later(shop, 0);
      if (message.type === "room" && message.state.phase === "playing" && !started) {
        started = true;
        later(() => next(0), QUIET);
      }
      if (listeners.size > 0) listeners.forEach((listener) => listener(structuredClone(message)));
      else kept.push(structuredClone(message));
    },
    () => {},
    // The scenes were made on the Classic land of their seeds
    {
      seed: scene.seed ?? 7,
      maxWind: 0,
      kit: true,
      shopTime: scene.buy ? 60000 : 0,
      form: scene.form ?? "classic",
      scene: scene.stage
    }
  );
  const send = (member: string, message: ClientMessage) => rules.handle(member, message);

  function shop() {
    for (const member of members) {
      for (const item of scene.buy?.[member as Actor] ?? []) send(member, { type: "buy", weapon: item });
      send(member, { type: "ready" });
    }
  }

  const tankOf = (actor: Actor) => field?.tanks.find((tank) => tank.id === ids.get(actor));

  /** What a shot is to hit: the other tank, or the ground near it. */
  function targetOf(step: Extract<Step, { fire: string }>, self: TankState, other: TankState) {
    if (!field) return other;
    if (step.uphill) return slopeAbove(field, other);
    if (step.before === undefined) return other;
    const x = Math.round(other.x + (other.x >= self.x ? -step.before : step.before));
    return { x, y: groundAt(field.terrain, x, field.height) };
  }

  /** Where a tank aims at the other, and with what power. */
  function aimFor(step: Extract<Step, { fire: string }>, self: TankState, other: TankState) {
    const right = other.x >= self.x;
    if (step.angle === "straight") {
      const tip = turretTip({ ...self, angle: right ? 0 : 180 });
      const rise = tip.y - (other.y - TANK_HEIGHT / 2);
      const angle = Math.round((Math.atan2(rise, Math.abs(other.x - tip.x)) * 180) / Math.PI);
      return { angle: right ? angle : 180 - angle, power: step.power ?? 500 };
    }
    const lift = step.angle ?? ARC;
    const angle = right ? lift : 180 - lift;
    if (step.power !== undefined) return { angle, power: step.power };
    const target = targetOf(step, self, other);
    const hits = field ? ballisticPower(field, { ...self, angle }, target) : null;
    return { angle, power: Math.round((hits ?? 500) * (step.off ?? 1)) };
  }

  function act(step: Step) {
    const self = tankOf(step.by);
    const other = tankOf(step.by === "you" ? "them" : "you");
    if (!self || !other) return;
    if ("use" in step) send(step.by, { type: "use", item: step.use });
    else if ("defended" in step) send(step.by, { type: "done" });
    else if ("move" in step) {
      const direction = other.x >= self.x ? 1 : -1;
      for (let index = 0; index < step.move; index++)
        later(() => send(step.by, { type: "move", direction }), index * 60);
    } else {
      const aim = aimFor(step, self, other);
      send(step.by, { type: "weapon", weapon: step.fire });
      send(step.by, { type: "aim", ...aim });
      send(step.by, {
        type: "fire",
        ...(step.guidance ? { guidance: step.guidance, target: other.id } : {}),
        ...(step.contact ? { contact: true } : {})
      });
    }
  }

  /** Does the step of a number once the field has been quiet a while and the tank has reloaded. */
  function next(index: number) {
    if (index >= scene.steps.length) {
      waitQuiet(() => later(onDone, LINGER));
      return;
    }
    const step = scene.steps[index];
    waitQuiet(() => {
      act(step);
      acted = index + 1;
      busyAt = Date.now();
      // A drive takes as long as its steps
      later(() => next(index + 1), "move" in step ? step.move * 60 : 0);
    }, step.by);
  }

  function waitQuiet(then: () => void, actor?: Actor) {
    const now = Date.now();
    const wait = Math.max(busyAt + QUIET - now, actor ? (reloadUntil.get(actor) ?? 0) - now : 0);
    if (wait <= 0) then();
    else later(() => waitQuiet(then, actor), wait);
  }

  const settings: RoomSettings = { ...defaultSettings(), ...SETTINGS, ...scene.settings, maxPlayers: members.length };
  send("you", { type: "create", mode: "online", name: "You", public: false, settings });
  for (const member of members.slice(1)) {
    send(member, { type: "join", token, name: member === "them" ? "Target" : "Tank" });
  }

  return {
    api: {
      connected: true,
      mismatch: null,
      send: () => false,
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      }
    },
    room,
    start() {
      for (const message of kept.splice(0)) listeners.forEach((listener) => listener(message));
    },
    used: () => used,
    rolled: () => [...rolledBy.values()],
    acted: () => acted,
    close() {
      closed = true;
      for (const timer of timers) clearTimeout(timer);
      listeners.clear();
      rules.shutdown();
    }
  };
}
