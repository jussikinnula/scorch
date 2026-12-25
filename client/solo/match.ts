import Rooms, { HURRIED_PACE, RoomsOptions } from "../../server/rooms";
import { createPausableClock, Timer } from "../../shared/clock";
import {
  ClientMessage,
  DEFAULT_TANK,
  RoomSettings,
  RoomState,
  FieldState,
  ServerMessage,
  TANK_TYPES,
  TankType
} from "../../shared/protocol";
import { createRandom } from "../../shared/sim/random";
import { areAllies, teamsInPlay } from "../../shared/teams";
import { Api } from "../hooks/useApiConnection";
import { AimRequest, Attempt, chooseAim, ComputerChoice, ComputerKind, drawKinds, KIND_NAMES, SIMULATES } from "./aim";
import { bestShield, chooseShopping, chooseWeapon } from "./shop";

const HUMAN = "human";
/** How long a computer player thinks before it fires, in milliseconds. */
export const BOT_DELAY = 650;
/** The same with Fast Computers, once no human is left in the round. */
export const FAST_BOT_DELAY = 120;

/** The settings of the original that are about the computer players: only single player has them. */
export interface ComputerOptions {
  /** Computers Buy: whether the computer players spend their money in the shop. On in the original. */
  computersBuy: boolean;
  /** Fast Computers: whether a round speeds up once only computers are left in it. Off in the original. */
  fastComputers: boolean;
}

export const defaultComputerOptions = (): ComputerOptions => ({ computersBuy: true, fastComputers: false });

/**
 * What the opponents of a new single player game are: the three first are one of each of the levels the game had
 * before the kinds (Moron, Tosser and Spoiler were Easy, Normal and Hard), then the other kinds, and Tossers after them.
 */
export const DEFAULT_KINDS: readonly ComputerChoice[] = [
  "moron",
  "tosser",
  "spoiler",
  "shooter",
  "chooser",
  "poolshark",
  "cyborg",
  "tosser",
  "tosser"
];

const humanIsOut = (field: FieldState) => field.tanks.some((tank) => tank.id === 0 && tank.energy <= 0);

/**
 * Whether the flights run faster and the computers think for a shorter time (Fast Computers): when the round is
 * the computers' own, as the player is out or has turned its tank over to a computer, and two or more tanks are
 * still in it. With one left the round is over, and its last explosions are seen at their own pace.
 *
 * @param played Whether a computer plays the tank of the player.
 */
export const hurries = (fastComputers: boolean, played: boolean, field: FieldState) =>
  fastComputers && (played || humanIsOut(field)) && field.tanks.filter((tank) => tank.energy > 0).length >= 2;

/**
 * What the page is told of the messages of one task. A hurried round plays several ticks of the usual pace in the
 * time of one, each told as at the usual pace, as the computers learn from them. The page draws a shot moving
 * from where it was last told to where it is now over the time of a tick: told of every tick at once, it would
 * draw the shots at the usual pace with a jump after each, and redraw the field for each. So it is told where
 * the shots are once, and what happened to the dirt and the tanks once, after the explosions, as a single tick
 * at four times the pace would tell them. A new field begins anew: nothing of an old round is put with it.
 */
export function gather(messages: readonly ServerMessage[]): ServerMessage[] {
  const gathered: ServerMessage[] = [];
  let part: ServerMessage[] = [];
  const close = () => {
    const shots = part.findLastIndex((message) => message.type === "shots");
    const terrain = part.findLastIndex((message) => message.type === "terrain");
    const terrains = part.filter((message) => message.type === "terrain");
    part.forEach((message, index) => {
      if (message.type === "shots" && index !== shots) return;
      if (message.type !== "terrain") gathered.push(message);
      else if (index === terrain) {
        const parachutes = terrains.flatMap((told) => told.parachutes ?? []);
        gathered.push({
          type: "terrain",
          changes: terrains.flatMap((told) => told.changes),
          tanks: message.tanks,
          ...(parachutes.length > 0 ? { parachutes: [...new Set(parachutes)] } : {})
        });
      }
    });
    part = [];
  };
  for (const message of messages) {
    if (message.type === "field") close();
    part.push(message);
  }
  close();
  return gathered;
}

/** What plays a tank: the player, or a computer of a kind. */
export type Control = "human" | ComputerChoice;

/** A tank in the list of Reassign Players: whose it is, and what plays it now. */
export interface Assignment {
  id: number;
  name: string;
  /** Whether it is the tank the player started with: only that one can be played by the player. */
  own: boolean;
  control: Control;
}

/** What the player cannot do while a computer plays its tank: everything that drives the tank or shops for it. */
const DRIVES: readonly ClientMessage["type"][] = [
  "aim",
  "weapon",
  "fire",
  "use",
  "lower",
  "done",
  "parachutes",
  "move",
  "retreat",
  "buy",
  "sell",
  "ready"
];

/**
 * A private rules-engine instance for one browser tab. Its members never have network connections.
 *
 * @param choices What each opponent is, in order, or one choice for all of them. Those that are not told are as in DEFAULT_KINDS.
 */
export function createSoloMatch(
  settings: RoomSettings,
  choices: ComputerChoice | readonly ComputerChoice[],
  options?: RoomsOptions<string> & {
    /** The tank of the human player. */
    tank?: TankType;
    /**
     * The team of each player, for a game of teams: that of the human first, then those of the opponents in
     * order. Those that are not told are put in teams as the players of any game are.
     */
    teams?: readonly number[];
    /**
     * Whether the computer tanks never fire: the practice targets of the tutorial. They still shop and get ready,
     * so that a game with a shop goes on.
     */
    holdFire?: boolean;
    /** The names of the opponents in order, in place of those of their kinds: e.g. "Target" in the tutorial. */
    names?: readonly string[];
  } & Partial<ComputerOptions>
) {
  const {
    tank: humanTank = DEFAULT_TANK,
    teams,
    computersBuy = true,
    fastComputers = false,
    holdFire = false,
    names: givenNames,
    ...roomOptions
  } = options ?? {};
  // The rules run the flights faster and the computers think for a shorter time, but in the same order
  // and so does a round that the player has turned over to a computer
  const hurried = (current: FieldState) => hurries(Boolean(fastComputers), controls.has(0), current);
  // The rules, the computers and every time of the game run on it, so that stopping it pauses the whole game
  const clock = createPausableClock();
  const listeners = new Set<(message: ServerMessage) => void>();
  const random = createRandom(options?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]);
  const chosen = Array.from({ length: settings.maxPlayers - 1 }, (_, index) =>
    typeof choices === "string" ? choices : (choices[index] ?? DEFAULT_KINDS[index % DEFAULT_KINDS.length])
  );
  // A computer player has the name of its kind, as in the original; an Unknown does not tell
  const nameOf = (choice: ComputerChoice, id: number) =>
    `${choice === "unknown" ? "Computer" : KIND_NAMES[choice]} ${id}`;
  const bots = chosen.map((choice, index) => givenNames?.[index] ?? nameOf(choice, index + 1));
  const members = [HUMAN, ...bots];
  /**
   * The tanks a computer plays, by the id of the player (the human is 0, and is here while a computer plays its
   * tank): what it was set to, and the kind it is. What an Unknown is stays here: nothing shows it.
   */
  const controls = new Map<number, { choice: ComputerChoice; kind: ComputerKind }>();
  drawKinds(chosen, random).forEach((kind, index) => controls.set(index + 1, { choice: chosen[index], kind }));
  const kindOf = (id: number) => controls.get(id)?.kind ?? "tosser";
  /** The names as they are now: a tank whose computer was changed has the name of the new one. The rules keep the first. */
  const names = new Map<number, string>();
  /** For the Cyborgs: the energy each computer tank had last, who had shots in the air last, and who has hurt whom in this round. */
  const energies = new Map<number, number>();
  const attackers = new Map<number, Set<number>>();
  let flying: number[] = [];
  const attempts = new Map<number, Attempt>();
  const active = new Map<number, Attempt>();
  let roundOver = false;
  let state: RoomState | undefined;
  /** When the rules told the state, on the clock of the game: the times left in it are from then. */
  let stateAt = 0;
  let field: FieldState | undefined;
  let identity: Extract<ServerMessage, { type: "joined" }> | undefined;
  let token = "";
  let closed = false;
  let initializing = true;
  let openingLightning: Extract<ServerMessage, { type: "beam" }> | undefined;
  let shopProcessed = false;
  const botWeapons = new Map<string, Record<string, number>>();
  const reloadUntil = new Map<string, number>();
  const pending = new Map<number, { timer: Timer; worker?: Worker }>();

  /** What the rules told the page during the task that runs now: it is told all of it at once when the task is over. */
  let told: ServerMessage[] = [];
  const deliver = (message: ServerMessage) => {
    const snapshot = structuredClone(message);
    if (snapshot.type === "room")
      for (const player of snapshot.state.players) player.name = names.get(player.id) ?? player.name;
    if (told.push(snapshot) > 1) return;
    queueMicrotask(() => {
      const messages = gather(told);
      told = [];
      if (!closed) for (const message of messages) listeners.forEach((listener) => listener(message));
    });
  };

  /** Tells the page the state of the room again, with the times that are left now. */
  const retellState = () => {
    if (!state) return;
    const gone = clock.now() - stateAt;
    const told = structuredClone(state);
    for (const timed of [told.turn, told.defense, told.volley, told.shop])
      if (timed) timed.time = Math.max(0, timed.time - gone);
    deliver({ type: "room", state: told });
  };

  const rules = new Rooms<string>(
    (member, message) => {
      if (closed) return;
      // Kept for the tank of the player too: a computer that is given it knows what it has
      if (message.type === "weapons") botWeapons.set(member, { ...message.counts });
      if (message.type === "energy") {
        // Nothing tells a tank who hurt it: it blames those whose shots were in the air last
        const id = members.indexOf(member);
        if (message.energy < (energies.get(id) ?? message.energy)) {
          const blamed = attackers.get(id) ?? new Set<number>();
          for (const owner of flying) if (owner !== id) blamed.add(owner);
          attackers.set(id, blamed);
        }
        energies.set(id, message.energy);
      }
      if (message.type === "reload") {
        reloadUntil.set(member, clock.now() + message.time);
        if (controls.has(members.indexOf(member))) {
          cancelBot(members.indexOf(member));
          queueMicrotask(advanceBots);
        }
      }
      if (member !== HUMAN) return;
      if (message.type === "joined") identity = message;
      if (message.type === "token") token = message.token;
      if (message.type === "room") {
        if (message.state.round !== state?.round) {
          field = undefined;
          active.clear();
          attempts.clear();
          energies.clear();
          attackers.clear();
          flying = [];
          roundOver = false;
        }
        state = message.state;
        stateAt = clock.now();
        if (state.phase !== "shop") shopProcessed = false;
        queueMicrotask(advanceBots);
      }
      // Rooms owns and mutates the field. The UI gets a detached snapshot, and the worker gets its own copy.
      if (message.type === "field") field = message.field;
      if (message.type === "roundOver") {
        roundOver = true;
        queueMicrotask(advanceBots);
      }
      if (settings.turns === "classic" && message.type === "explode" && message.part === undefined) {
        for (const attempt of active.values()) attempt.impactX = message.x;
      }
      // While the shots of the synchronous mode are set, what flies is not a shot of anyone who is ready
      if (message.type === "shots" && !state?.volley) {
        if (message.shots.length > 0) flying = [...new Set(message.shots.map(({ owner }) => owner))];
        for (const [shooter, attempt] of active) {
          const shot = message.shots.find(({ owner }) => owner === shooter);
          if (shot) attempt.impactX = shot.x;
          else {
            attempts.set(shooter, attempt);
            active.delete(shooter);
          }
        }
      }

      if (!initializing) deliver(message);
      else if (message.type === "beam" && message.weapon === "lightning") openingLightning = message;
    },
    () => {},
    // The rules are told who the computers are, for Talking Tanks set to Computers
    { ...roomOptions, clock, fastForward: hurried, isComputer: (member) => member !== HUMAN }
  );

  function cancelBot(id: number) {
    const job = pending.get(id);
    if (!job) return;
    job.timer.cancel();
    job.worker?.terminate();
    pending.delete(id);
  }

  /** A computer player does its shopping and is ready. */
  function shopFor(id: number) {
    const member = members[id];
    const counts = botWeapons.get(member) ?? {};
    const self = state?.players.find((player) => player.id === id);
    // With Corporate teams the money is that of the whole team: a computer player spends its share of it
    // at the most, so that it does not empty the account before its teammates have bought
    const sharing =
      self && state && teamsInPlay(settings.teams, state.players) === "corporate"
        ? state.players.filter((player) => player.team === self.team).length
        : 1;
    const money = Math.floor((self?.money ?? 0) / sharing);
    // Without Computers Buy a computer player keeps its money, and fires what it has
    // With Free Market the computers pay the prices of the day, as everyone does
    const wanted = computersBuy
      ? chooseShopping(kindOf(id), money, settings.armsLevel, counts, random, state?.shop?.prices)
      : [];
    for (const item of wanted) rules.handle(member, { type: "buy", weapon: item });
    rules.handle(member, { type: "ready" });
  }

  function advanceBots() {
    if (closed || !state) return;
    if (state.phase === "shop" && !shopProcessed) {
      shopProcessed = true;
      for (const id of [...controls.keys()].sort((a, b) => a - b)) shopFor(id);
    }
    // In the Auto Defense turn a computer that owns it acts at once: it puts up the best shield it has, and is done
    const { defense } = state;
    if (state.phase === "playing" && defense) {
      for (const id of defense.owners) {
        if (!controls.has(id) || defense.done.includes(id)) continue;
        const shield = bestShield(botWeapons.get(members[id]) ?? {});
        if (shield && !field?.tanks.some((tank) => tank.id === id && tank.shield > 0)) {
          rules.handle(members[id], { type: "use", item: shield });
        }
        rules.handle(members[id], { type: "done" });
      }
    }

    const ready =
      state.phase === "playing" && !roundOver && field && !state.defense && !holdFire
        ? field.tanks
            .filter(
              ({ id, energy }) =>
                controls.has(id) &&
                energy > 0 &&
                (settings.turns === "live" ||
                  (state?.turn?.player === id && state.turn.time > 0) ||
                  // In the synchronous mode a computer sets a shot when it is not ready yet
                  (state?.volley != null && !state.volley.ready.includes(id)))
            )
            .map(({ id }) => id)
        : [];
    for (const id of pending.keys()) if (!ready.includes(id)) cancelBot(id);
    for (const id of ready) if (!pending.has(id) && field) scheduleBot(id, field);
  }

  /** The player who leads the game, for a Cyborg to go for: the first in the ranking, once someone has won or scored. Not the Cyborg itself. */
  function leaderFor(id: number) {
    const first = [...(state?.players ?? [])].sort((a, b) => b.wins - a.wins || b.score - a.score)[0];
    return first && first.id !== id && (first.wins > 0 || first.score > 0) ? first.id : undefined;
  }

  /** The players a computer player does not aim at now: those of its team, while the rules count them as on its side. */
  function alliesOf(id: number, current: FieldState) {
    const players = state?.players ?? [];
    const mode = teamsInPlay(settings.teams, players);
    const teamOf = Object.fromEntries(players.map((player) => [player.id, player.team]));
    const alive = current.tanks.filter((tank) => tank.energy > 0).map((tank) => tank.id);
    return alive.filter((other) => areAllies(mode, teamOf, alive, id, other));
  }

  function scheduleBot(id: number, current: FieldState) {
    const member = members[id];
    const delay = hurried(current) ? FAST_BOT_DELAY : BOT_DELAY;
    const wait = settings.turns === "live" ? Math.max(delay, (reloadUntil.get(member) ?? 0) - clock.now()) : delay;
    const timer = clock.after(() => {
      if (!field || closed) return;
      const counts = botWeapons.get(member) ?? {};
      const kind = kindOf(id);
      const weapon = chooseWeapon(kind, counts, random);
      const request: AimRequest = {
        field,
        shooter: id,
        kind,
        weapon,
        attempt: attempts.get(id),
        leader: kind === "cyborg" ? leaderFor(id) : undefined,
        attackers: kind === "cyborg" ? [...(attackers.get(id) ?? [])] : undefined,
        allies: alliesOf(id, field),
        seed: Math.floor(random() * 2 ** 32)
      };
      const fire = (aim: ReturnType<typeof chooseAim>) => {
        if (closed || pending.get(id) !== job || state?.phase !== "playing" || roundOver) return;
        cancelBot(id);
        if (!aim || !field?.tanks.some((tank) => tank.id === id && tank.energy > 0)) return;
        if (settings.turns === "classic" && (state.turn?.player !== id || !state.turn.time)) return;
        if (settings.turns === "synchronous" && (!state.volley || state.volley.ready.includes(id))) return;
        const { target, angle, power } = aim;
        active.set(id, { target, angle, power, impactX: field.tanks.find((t) => t.id === id)?.x ?? 0 });
        rules.handle(member, { type: "weapon", weapon });
        rules.handle(member, { type: "aim", angle, power });
        // The rules do not tell a player its own aim back: the page of the player is told what the computer aimed
        if (member === HUMAN) deliver({ type: "aim", id, angle, power });
        rules.handle(member, { type: "fire" });
      };
      // Without a worker the kinds that try their shots out would stop the page while they think: they aim
      // without trying, shot by shot as a Tosser where they would have tried
      const fallback = () => fire(chooseAim({ ...request, simulate: false }));
      if (SIMULATES.includes(kind) && typeof Worker !== "undefined") {
        try {
          const worker = new Worker(new URL("./aim.worker.ts", import.meta.url), { type: "module" });
          job.worker = worker;
          // What it thought out during a pause waits for the end of the pause
          worker.onmessage = ({ data }: MessageEvent<ReturnType<typeof chooseAim>>) => {
            if (clock.paused) job.timer = clock.after(() => fire(data), 0);
            else fire(data);
          };
          worker.onerror = () => {
            if (clock.paused) job.timer = clock.after(fallback, 0);
            else fallback();
          };
          worker.postMessage(request);
          return;
        } catch {
          fallback();
          return;
        }
      }
      fallback();
    }, wait);
    const job: { timer: Timer; worker?: Worker } = { timer };
    pending.set(id, job);
  }

  rules.handle(HUMAN, {
    type: "create",
    mode: "online",
    name: "You",
    public: false,
    settings,
    tank: humanTank
  });
  if (teams?.[0] !== undefined) rules.handle(HUMAN, { type: "team", team: teams[0] });
  // A computer player has any of the tanks, the triple turret too, which only computers have
  bots.forEach((bot, index) => {
    const tank = TANK_TYPES[Math.floor(random() * TANK_TYPES.length)];
    const team = teams?.[index + 1];
    // The team is told with the joining: the game starts by itself when the last one has joined
    rules.handle(bot, { type: "join", token, name: bot, tank, ...(team === undefined ? {} : { team }) });
  });
  if (!identity) throw new Error("The local player could not be created");
  const { room, playerKey } = identity;
  initializing = false;

  const api: Api = {
    connected: true,
    mismatch: null,
    send: (message) => {
      if (closed) return false;
      // While a computer plays the tank of the player, the controls of the player do nothing
      if (controls.has(0) && DRIVES.includes(message.type)) return false;
      // Nor do they during a pause, but for the aim: what was changed just before it is told a moment later
      if (clock.paused && message.type !== "aim" && DRIVES.includes(message.type)) return false;
      const handled = rules.handle(HUMAN, message);
      if (openingLightning && message.type === "resume" && message.room === room && message.playerKey === playerKey) {
        deliver(openingLightning);
        openingLightning = undefined;
      }
      return handled;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    pace: () => (field && hurried(field) ? HURRIED_PACE : 1)
  };
  return {
    api,
    room,
    playerKey,
    /** Whether the rest of a round goes faster once only computers are left in it (Fast Computers). */
    fastComputers: Boolean(fastComputers),
    /** The tanks of the game for Reassign Players, in the order of the players. */
    assignments(): Assignment[] {
      return members.map((member, id) => ({
        id,
        name: names.get(id) ?? (id === 0 ? "You" : member),
        own: id === 0,
        control: controls.get(id)?.choice ?? "human"
      }));
    },
    /**
     * Reassign Players of the original: who plays a tank from now on, in the middle of a game. The tank of the
     * player goes to a computer of a kind and comes back; a computer tank becomes another kind, and never the
     * player's. The name follows: a computer tank has the name of its kind, and the tank of the player is "You"
     * again when it is taken back. The tank, its weapons, its money and its score stay as they are.
     */
    assign(id: number, control: Control) {
      if (closed || id < 0 || id >= members.length) return false;
      if (control === "human" && id !== 0) return false;
      if ((controls.get(id)?.choice ?? "human") === control) return true;
      // What the computer that played it was about to do is dropped, and what it had learned of its shots
      cancelBot(id);
      attempts.delete(id);
      if (control === "human") {
        controls.delete(id);
        names.delete(id);
      } else {
        const taken = !controls.has(id);
        controls.set(id, { choice: control, kind: drawKinds([control], random)[0] });
        // The tank of the player is numbered after the opponents
        names.set(id, nameOf(control, id === 0 ? members.length : id));
        // The shop of a tank that is given away there is done by its computer; the others have done theirs
        if (taken && state?.phase === "shop") shopFor(id);
      }
      retellState();
      advanceBots();
      return true;
    },
    /**
     * Sends what a computer player does, for one that holds its fire: the scripted shot of a practice target of the
     * tutorial. It goes to the rules as any player's action does.
     */
    act(id: number, message: ClientMessage) {
      if (closed || id === 0 || !controls.has(id)) return false;
      return rules.handle(members[id], message);
    },
    /** Stops the game or lets it go on: the shots, the clocks, the reloads and the computers all stand still. */
    pause(paused: boolean) {
      if (closed || paused === clock.paused) return;
      if (paused) return clock.pause();
      clock.resume();
      // The page counts the times down by itself: it is told what is left of them
      retellState();
      const reload = (reloadUntil.get(HUMAN) ?? 0) - clock.now();
      if (reload > 0) deliver({ type: "reload", time: reload });
    },
    close() {
      closed = true;
      for (const id of pending.keys()) cancelBot(id);
      listeners.clear();
      rules.shutdown();
    }
  };
}
