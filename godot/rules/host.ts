import { ACCESSORIES } from "../../shared/accessories";
import { buyOffer, isForSale, isUseless, Item, priceNow, sellCount, sellPrice } from "../../shared/economy";
import {
  canMove,
  defaultSettings,
  FieldPoint,
  isClientMessage,
  isRoomSettings,
  PLAYER_TANK_TYPES,
  PROTOCOL_VERSION,
  RoomSettings,
  RoomState,
  ServerMessage
} from "../../shared/protocol";
import { fieldSize } from "../../shared/sim/field";
import { WEAPONS } from "../../shared/weapons";
import { Release } from "../../client/releases";
import { Demo, playScene, sceneOf } from "../../client/arsenal/demo";
import { AimRequest, chooseAim, COMPUTER_KINDS, ComputerChoice, KIND_NAMES } from "../../client/solo/aim";
import { Assignment, ComputerOptions, Control, createSoloMatch } from "../../client/solo/match";
import { restoreSoloSetup, soloDefaults } from "../../client/solo/setup";
import { TANK_NAMES } from "../../client/tanks";
import { createJudge } from "../../client/tutorial/judge";
import { createMissionMatch } from "../../client/tutorial/match";
import { Mission, missionSettings, MISSIONS, spotOf } from "../../client/tutorial/missions";
import { progressText, wonText } from "../../client/tutorial/texts";
import { RELEASES, VERSION } from "./releases";

/**
 * The rules of single player for the native game (issue 529): the same client/solo/match.ts, and so the same
 * server/rooms.ts, that the web game plays by, in a program beside the game. The game and it send each other JSON, a
 * message on a line (node.ts and qjs.ts): the messages of docs/PROTOCOL.md, and those here, whose names begin with
 * "rules:". What the shop asks for each item and what everything is called is told too, so that the game knows no rule.
 */

/** A row of the shop, as client/components/Shop.tsx shows it. */
export interface ShopRow {
  id: string;
  name: string;
  owned: number;
  /** A bundle, or the part of one that still fits, and its price. */
  count: number;
  price: number;
  /** How many are sold at a time, and for how much. */
  sold: number;
  paid: number;
  /** Whether the player can buy it and sell it now. */
  buys: boolean;
  sells: boolean;
  /** With Free Market: the list price of a bundle, and whether that of the day is above it (1), below it (-1) or the same. */
  market?: { list: number; way: number };
}

export type HostMessage =
  | ServerMessage
  | {
      type: "rules:hello";
      protocol: number;
      /** The version of the game, from the changelog. */
      version: string;
      /** The missions of the tutorial (client/tutorial), in their order. */
      missions: Pick<Mission, "id" | "title" | "brief" | "objective" | "shots">[];
      /** The settings of a new single player game, and what each opponent is in it. */
      settings: RoomSettings;
      /** The settings of a new online game. */
      online: RoomSettings;
      kinds: ComputerChoice[];
      /** The options of the computers, and the team of each tank, the player first. */
      computers: ComputerOptions;
      teams: number[];
      kindNames: [ComputerChoice, string][];
      tankNames: [string, string][];
      /** The weapons and the accessories, in the order of the lists. endless: everyone always has it. */
      weapons: { id: string; name: string; endless: boolean }[];
      accessories: { id: string; name: string; kind: string; targeted: boolean }[];
    }
  | { type: "rules:shop"; pages: { heading: string; rows: ShopRow[] }[] }
  /** What plays each tank, for Reassign Players: at the start of a game, and after each change. */
  | { type: "rules:tanks"; tanks: Assignment[] }
  /** What the field of a scene of the reference is told (client/arsenal/demo.ts), with the number it was asked for by. */
  | { type: "rules:scene"; run: number; message: ServerMessage }
  /** How many times the usual pace the round goes at from now on (Fast Computers). */
  | { type: "rules:pace"; pace: number }
  /** The mission that begins, and the spot to drive to if it has one. */
  | { type: "rules:mission"; id: string; spot: FieldPoint | null }
  /** How the mission stands, in the words of the web game: what is left, what the last miss tells, and how it ended. */
  | {
      type: "rules:standing";
      outcome: "playing" | "won" | "failed";
      progress: string | null;
      feedback: string | null;
      won: string | null;
    }
  /** What changed in each version, when the page What's new asks for it. */
  | { type: "rules:news"; releases: Release[] }
  | { type: "rules:problem"; text: string };

/** The brief of a mission, with how the native game drives: its bar has no buttons for it. */
const briefOf = ({ brief }: Mission) =>
  brief.map((line) =>
    line.replace(
      "Hold the arrows beside Fuel to drive (on a phone they are under More).",
      "Hold A or D, or the left stick of a controller, to drive."
    )
  );

/** How often the countdown of a mission is looked at, in milliseconds. */
const COUNTDOWN = 250;

/** The rows of a page of the shop: what is sold in this game and is of use in it, and what the player has all the same. */
export function shopRows(
  items: readonly Item[],
  state: RoomState,
  self: number,
  counts: Record<string, number>
): ShopRow[] {
  const { settings, shop, round } = state;
  const me = state.players.find((player) => player.id === self);
  if (!me || !shop) return [];
  const ready = shop.ready.includes(self);
  const hidden = (item: Item) => !settings.uselessItems && isUseless(item, settings);
  return items
    .filter(
      (item) =>
        (isForSale(item, settings.armsLevel) && !hidden(item) && (canMove(me.tank) || item.id !== "fuel")) ||
        (counts[item.id] ?? 0) > 0
    )
    .map((item) => {
      const owned = counts[item.id] ?? 0;
      const price = shop.prices?.[item.id] ?? priceNow(item, settings.rounds - round, settings.interest);
      const offer = buyOffer(item, owned, price);
      const sold = sellCount(item, owned);
      return {
        id: item.id,
        name: item.name,
        owned,
        ...(offer ?? { count: item.bundle, price }),
        sold,
        paid: sellPrice(item, sold, price),
        buys:
          !ready && offer !== null && me.money >= offer.price && isForSale(item, settings.armsLevel) && !hidden(item),
        sells: !ready && owned > 0,
        ...(shop.prices ? { market: { list: item.price, way: Math.sign(price - item.price) } } : {})
      };
    });
}

/**
 * The computers that try their shots out do it in a Worker in a browser, so that the page does not stop. Here nothing
 * is drawn, so they think where the rules are: this stands for the Worker of client/solo/match.ts.
 */
class ThinksHere {
  onmessage: ((event: { data: ReturnType<typeof chooseAim> }) => void) | null = null;
  onerror: (() => void) | null = null;
  private stopped = false;
  postMessage(request: AimRequest) {
    setTimeout(() => {
      if (!this.stopped) this.onmessage?.({ data: chooseAim(request) });
    }, 0);
  }
  terminate() {
    this.stopped = true;
  }
}

/** Runs the matches, one at a time. What it returns is given each message of the game. */
export function createHost(send: (message: HostMessage) => void) {
  (globalThis as { Worker?: unknown }).Worker = ThinksHere;
  let match: ReturnType<typeof createSoloMatch> | null = null;
  let endMission = () => {};
  let state: RoomState | null = null;
  let self = 0;
  let counts: Record<string, number> = {};
  let pace = 1;
  let demo: Demo | null = null;

  const tellShop = () => {
    if (state?.phase !== "shop") return;
    const { shop } = state;
    if (!shop) return;
    const page = (heading: string, items: readonly Item[]) => ({
      heading,
      rows: shopRows(items, state!, self, counts)
    });
    const pages = [page("Weapons", WEAPONS), page("Miscellaneous", ACCESSORIES)];
    send({ type: "rules:shop", pages: pages.filter(({ rows }) => rows.length > 0) });
  };

  const close = () => {
    endMission();
    endMission = () => {};
    match?.close();
    match = null;
    state = null;
    counts = {};
    pace = 1;
  };

  const endScene = () => {
    demo?.close();
    demo = null;
  };

  /** Plays the scene of an item again and again until another is asked for, or none. It is a game beside the match. */
  const playItem = ({ id, run }: Record<string, unknown>) => {
    endScene();
    const scene = typeof id === "string" ? sceneOf(id) : null;
    if (!scene) return;
    const play = () => {
      endScene();
      demo = playScene(scene, play);
      demo.api.subscribe((message) => send({ type: "rules:scene", run: Number(run), message }));
      demo.start();
    };
    play();
  };

  /** What the shop needs of a message of the game, played here or on a server. */
  const follow = (message: ServerMessage) => {
    if (message.type === "joined") self = message.id;
    if (message.type === "room") state = message.state;
    if (message.type === "weapons") counts = message.counts;
    if (message.type === "room" || message.type === "weapons") tellShop();
  };

  const start = (wanted: Record<string, unknown>) => {
    close();
    const { settings, tank, seed } = wanted;
    if (!isRoomSettings(settings)) return send({ type: "rules:problem", text: "The settings of the game are wrong" });
    const { kinds, computers, teams } = restoreSoloSetup(wanted);
    match = createSoloMatch(settings, kinds, {
      ...computers,
      ...(settings.teams === "none" ? {} : { teams }),
      tank: PLAYER_TANK_TYPES.find((type) => type === tank),
      ...(Number.isInteger(seed) ? { seed: seed as number } : {})
    });
    play(match);
  };

  /** Tells the game everything of a match from now on, and lets it begin. */
  const play = (started: ReturnType<typeof createSoloMatch>) => {
    started.api.subscribe((message) => {
      const now = started.api.pace?.() ?? 1;
      if (now !== pace) send({ type: "rules:pace", pace: (pace = now) });
      send(message);
      follow(message);
    });
    send({ type: "rules:tanks", tanks: started.assignments() });
    started.api.send({ type: "resume", room: started.room, playerKey: started.playerKey });
  };

  /** A mission of the tutorial: a match on a field of its own, and its judge, which follows what the game is told. */
  const startMission = ({ id, tank }: Record<string, unknown>) => {
    close();
    const mission = MISSIONS.find((each) => each.id === id);
    if (!mission) return send({ type: "rules:problem", text: `No such mission: ${String(id)}` });
    const started = createMissionMatch(
      mission,
      PLAYER_TANK_TYPES.find((type) => type === tank)
    );
    match = started;
    let told = "";
    const tell = () => {
      const standing = judge.standing();
      const { outcome, feedback } = standing;
      const message: HostMessage = {
        type: "rules:standing",
        outcome,
        progress: progressText(mission, standing, started.firesIn()),
        feedback,
        won: outcome === "won" ? wonText(mission, standing) : null
      };
      if (JSON.stringify(message) === told) return;
      told = JSON.stringify(message);
      send(message);
    };
    const judge = createJudge(mission, tell);
    const countdown = mission.goal.kind === "shield" ? setInterval(tell, COUNTDOWN) : undefined;
    endMission = () => {
      judge.dispose();
      clearInterval(countdown);
    };
    send({
      type: "rules:mission",
      id: mission.id,
      spot: spotOf(mission, fieldSize(missionSettings(mission).fieldSize))
    });
    tell();
    started.api.subscribe(judge.observe);
    play(started);
  };

  /** Reassign Players: a tank is turned over to a computer of a kind, or that of the player back to the player. */
  const assign = ({ id, control }: Record<string, unknown>) => {
    const known = control === "human" || control === "unknown" || COMPUTER_KINDS.some((kind) => kind === control);
    if (!match || !known || !Number.isInteger(id) || !match.assign(id as number, control as Control)) return;
    send({ type: "rules:tanks", tanks: match.assignments() });
  };

  const { kinds, computers, teams } = restoreSoloSetup(null);
  send({
    type: "rules:hello",
    protocol: PROTOCOL_VERSION,
    version: VERSION,
    missions: MISSIONS.map((mission) => {
      const { id, title, objective, shots } = mission;
      return { id, title, brief: briefOf(mission), objective, shots };
    }),
    settings: soloDefaults(),
    online: defaultSettings(),
    kinds,
    computers,
    teams,
    kindNames: ([...COMPUTER_KINDS, "unknown"] as ComputerChoice[]).map((kind) => [kind, KIND_NAMES[kind]]),
    tankNames: PLAYER_TANK_TYPES.map((type) => [type, TANK_NAMES[type]]),
    weapons: WEAPONS.map(({ id, name, bundle }) => ({ id, name, endless: !Number.isFinite(bundle) })),
    accessories: ACCESSORIES.map(({ id, name, kind, guidance }) => ({
      id,
      name,
      kind,
      targeted: kind === "guidance" && guidance !== "heat"
    }))
  });

  return {
    receive(line: string) {
      let message: Record<string, unknown>;
      try {
        message = JSON.parse(line) as Record<string, unknown>;
      } catch {
        return send({ type: "rules:problem", text: "A message was not JSON" });
      }
      if (message.type === "rules:start") start(message);
      else if (message.type === "rules:mission") startMission(message);
      else if (message.type === "rules:news") send({ type: "rules:news", releases: RELEASES });
      else if (message.type === "rules:end") close();
      else if (message.type === "rules:assign") assign(message);
      else if (message.type === "rules:scene") playItem(message);
      // An online game is played on a server, whose messages the game passes on for the rows of the shop
      else if (message.type === "rules:follow") follow(message.message as ServerMessage);
      // The clock of the rules stands still, as with the pause of the web game
      else if (message.type === "rules:pause") match?.pause(message.paused === true);
      // As the server does: nothing that is not a message of the protocol goes to the rules
      else if (isClientMessage(message)) match?.api.send(message);
      else send({ type: "rules:problem", text: `Not a message of the protocol: ${String(message.type)}` });
    },
    close() {
      endScene();
      close();
    }
  };
}
