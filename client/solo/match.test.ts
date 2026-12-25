import { describe, expect, it, vi } from "vitest";

import {
  defaultSettings,
  FieldState,
  ROUND_PAUSE,
  RoomSettings,
  RoomState,
  ServerMessage,
  TankState,
  TURN_TIME
} from "../../shared/protocol";
import { DEATH_LINES, FIRE_LINES } from "../../shared/talk";
import { BOT_DELAY, createSoloMatch, FAST_BOT_DELAY, gather, hurries } from "./match";

/** A seed of a game of three where the first computer player stands between the human and the second. */
const SEED_BETWEEN = 8;

/**
 * Plays a game of three against Tossers in which the human destroys itself with its first shot, and tells what the
 * computers did after it and how long it took.
 */
const playAfterHuman = async (settings: RoomSettings, seed: number, fastComputers?: boolean) => {
  const STEP = 50;
  const match = createSoloMatch(settings, "tosser", { seed, fastComputers });
  const messages: ServerMessage[] = [];
  // The last room state is kept as it comes: a long round has thousands of messages, and the loop below asks for
  // the state at every step of it
  let room: RoomState | undefined;
  const state = () => room;
  let fired = false;
  let out: number | null = null;
  let time = 0;
  try {
    match.api.subscribe((message) => {
      messages.push(message);
      if (message.type === "room") room = message.state;
      if (message.type === "energy" && message.energy === 0) out ??= time;
    });
    match.api.send({ type: "resume", room: match.room, playerKey: match.playerKey });
    await vi.advanceTimersByTimeAsync(0);
    match.api.send({ type: "buy", weapon: "baby-nuke" });
    match.api.send({ type: "ready" });
    while (state()?.phase !== "finished" && time < 3600000) {
      if (!fired && state()?.turn?.player === 0) {
        fired = true;
        match.api.send({ type: "weapon", weapon: "baby-nuke" });
        match.api.send({ type: "aim", angle: 90, power: 100 });
        match.api.send({ type: "fire" });
      }
      await vi.advanceTimersByTimeAsync(STEP);
      time += STEP;
    }
    expect(out).not.toBeNull();
    const after = messages.slice(messages.findIndex((message) => message.type === "energy" && message.energy === 0));
    return {
      took: time - out!,
      // How often the page was told where the shots are: at four times the pace it is told of four ticks at once
      tellings: after.filter((message) => message.type === "shots").length,
      // Every shot of the computers, where it went off and what it left of the tanks and the money
      explosions: after.filter((message) => message.type === "explode"),
      tanks: messages.filter((message) => message.type === "terrain").at(-1)?.tanks,
      players: state()?.players
    };
  } finally {
    match.close();
  }
};

describe("single player match", () => {
  it("runs computer turns, finishes and rematches in memory with no guests or network room", async () => {
    vi.useFakeTimers();
    const settings = { ...defaultSettings(), maxPlayers: 2, rounds: 1, maxWind: 0, cash: 50000 };
    const match = createSoloMatch(settings, "tosser", { seed: 1 });
    const messages: ServerMessage[] = [];
    const send = match.api.send;
    const state = () => messages.filter((message) => message.type === "room").at(-1)?.state;
    try {
      send({ type: "resume", room: match.room, playerKey: match.playerKey });
      match.api.subscribe((message) => messages.push(message));
      await vi.advanceTimersByTimeAsync(0);
      expect(messages.some((message) => message.type === "joined" && message.id === 0)).toBe(true);
      expect(state()).toMatchObject({
        phase: "shop",
        public: false,
        players: [{ name: "You" }, { name: "Tosser 1" }],
        shop: { ready: [1] }
      });
      send({ type: "buy", weapon: "baby-nuke" });
      send({ type: "ready" });
      await vi.advanceTimersByTimeAsync(0);
      if (state()?.turn?.player === 0) await vi.advanceTimersByTimeAsync(TURN_TIME);
      await vi.advanceTimersByTimeAsync(12000);
      expect(messages.some((msg) => msg.type === "shots" && msg.shots.some((shot) => shot.owner === 1))).toBe(true);
      expect(state()?.turn?.player).toBe(0);
      send({ type: "weapon", weapon: "baby-nuke" });
      send({ type: "aim", angle: 90, power: 100 });
      send({ type: "fire" });
      // The tank explodes a while after it was destroyed, and the round is over only then
      await vi.advanceTimersByTimeAsync(14000);
      expect(state()).toMatchObject({ phase: "finished", players: [{ wins: 0 }, { wins: 1 }] });
      send({ type: "lobby" });
      await vi.advanceTimersByTimeAsync(0);
      expect(state()).toMatchObject({
        phase: "shop",
        room: match.room,
        round: 0,
        players: [
          { id: 0, wins: 0, money: 50000 },
          { id: 1, wins: 0 }
        ]
      });
    } finally {
      match.close();
      vi.useRealTimers();
    }
  });

  it("gives each opponent its kind and the name of it, and an Unknown a name that does not tell", async () => {
    vi.useFakeTimers();
    const settings = { ...defaultSettings(), maxPlayers: 6, cash: 50000 };
    const names = async (...args: [Parameters<typeof createSoloMatch>[1], number]) => {
      const match = createSoloMatch(settings, args[0], { seed: args[1] });
      const messages: ServerMessage[] = [];
      try {
        match.api.subscribe((message) => messages.push(message));
        match.api.send({ type: "resume", room: match.room, playerKey: match.playerKey });
        await vi.advanceTimersByTimeAsync(0);
        const state = messages.filter((message) => message.type === "room").at(-1)!.state;
        expect(state.shop?.ready).toEqual([1, 2, 3, 4, 5]);
        return state.players.map((player) => player.name);
      } finally {
        match.close();
      }
    };
    try {
      expect(await names(["cyborg", "unknown", "shooter"], 1)).toEqual([
        "You",
        "Cyborg 1",
        "Computer 2",
        "Shooter 3",
        // Those that are not told are as in a new game
        "Shooter 4",
        "Chooser 5"
      ]);
      expect(await names("poolshark", 1)).toEqual(["You", ...[1, 2, 3, 4, 5].map((n) => `Poolshark ${n}`)]);
      expect(await names("unknown", 2)).toEqual(["You", ...[1, 2, 3, 4, 5].map((n) => `Computer ${n}`)]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("runs simultaneous computer turns, respects the arms level and speeds up after the human is out", async () => {
    vi.useFakeTimers();
    const settings = {
      ...defaultSettings(),
      turns: "live" as const,
      armsLevel: 0,
      cash: 50000,
      maxPlayers: 3,
      maxWind: 0
    };
    const match = createSoloMatch(settings, "spoiler", { seed: 1, fastComputers: true });
    const messages: ServerMessage[] = [];
    const send = match.api.send;
    try {
      // The page is told the pace with what happened: usual while the player plays, and hurried when it is out
      const paces = new Set<string>();
      match.api.subscribe((message) => {
        messages.push(message);
        if (message.type !== "terrain") return;
        const left = message.tanks.filter((tank) => tank.energy > 0);
        const rushed = left.length >= 2 && !left.some((tank) => tank.id === 0);
        paces.add(`${rushed ? "hurried" : "usual"} ${match.api.pace?.()}`);
      });
      send({ type: "resume", room: match.room, playerKey: match.playerKey });
      await vi.advanceTimersByTimeAsync(0);
      expect(messages.filter((message) => message.type === "room").at(-1)?.state).toMatchObject({
        settings,
        phase: "shop",
        shop: { ready: [1, 2] },
        players: [{ money: 50000 }, {}, {}]
      });
      // The computer players have been shopping, each for itself
      const [, ...bots] = messages.filter((message) => message.type === "room").at(-1)!.state.players;
      for (const bot of bots) expect(bot.money).toBeLessThan(50000);
      send({ type: "buy", weapon: "baby-nuke" });
      send({ type: "ready" });
      send({ type: "weapon", weapon: "baby-nuke" });
      send({ type: "aim", angle: 90, power: 100 });
      send({ type: "fire" });
      await vi.advanceTimersByTimeAsync(8000);
      expect(messages.some((message) => message.type === "energy" && message.energy === 0)).toBe(true);
      expect(
        messages.some(
          (message) => message.type === "shots" && message.shots.filter((shot) => shot.owner !== 0).length >= 2
        )
      ).toBe(true);
      await vi.advanceTimersByTimeAsync(4500);
      const fired = new Set(
        messages.flatMap((message) =>
          message.type === "shots" ? message.shots.filter((shot) => shot.owner !== 0).map((shot) => shot.id) : []
        )
      );
      expect(fired.size).toBeGreaterThan(2);
      expect([...paces].sort()).toEqual(["hurried 4", "usual 1"]);
    } finally {
      match.close();
      vi.useRealTimers();
    }
  });

  it("lets only the computers talk with Talking Tanks set to Computers, and nobody when it is off", async () => {
    vi.useFakeTimers();
    const said = async (talkingTanks: "off" | "computers" | "all") => {
      const settings = { ...defaultSettings(), maxPlayers: 2, rounds: 1, maxWind: 0, talkingTanks };
      const match = createSoloMatch(settings, "tosser", { seed: 1 });
      const messages: ServerMessage[] = [];
      const send = match.api.send;
      const state = () => messages.filter((message) => message.type === "room").at(-1)?.state;
      try {
        match.api.subscribe((message) => messages.push(message));
        send({ type: "resume", room: match.room, playerKey: match.playerKey });
        await vi.advanceTimersByTimeAsync(0);
        // Each fires once: the human as soon as it is its turn, away from the computer or not
        for (let step = 0; step < 60 && state()?.phase === "playing"; step++) {
          if (state()?.turn?.player === 0 && state()!.turn!.time > 0) send({ type: "fire" });
          await vi.advanceTimersByTimeAsync(500);
          const owners = new Set(
            messages.flatMap((message) => (message.type === "shots" ? message.shots.map((shot) => shot.owner) : []))
          );
          if (owners.size === 2) break;
        }
        const says = messages.filter((message) => message.type === "say");
        for (const say of says) expect(FIRE_LINES.concat(DEATH_LINES)).toContain(say.text);
        return new Set(says.map((say) => say.id));
      } finally {
        match.close();
      }
    };
    try {
      expect(await said("off")).toEqual(new Set());
      expect(await said("computers")).toEqual(new Set([1]));
      expect(await said("all")).toEqual(new Set([0, 1]));
    } finally {
      vi.useRealTimers();
    }
  });

  it("leaves the money of the computers alone when Computers Buy is off", async () => {
    vi.useFakeTimers();
    const settings = { ...defaultSettings(), maxPlayers: 3, cash: 50000 };
    const money = async (computersBuy?: boolean) => {
      const match = createSoloMatch(settings, "spoiler", { seed: 1, computersBuy });
      const messages: ServerMessage[] = [];
      try {
        match.api.subscribe((message) => messages.push(message));
        match.api.send({ type: "resume", room: match.room, playerKey: match.playerKey });
        await vi.advanceTimersByTimeAsync(0);
        const state = messages.filter((message) => message.type === "room").at(-1)!.state;
        // They are ready for the round all the same
        expect(state).toMatchObject({ phase: "shop", shop: { ready: [1, 2] } });
        return state.players.slice(1).map((player) => player.money);
      } finally {
        match.close();
      }
    };
    try {
      expect(await money(false)).toEqual([50000, 50000]);
      // On is the default, as in the original
      for (const left of await money()) expect(left).toBeLessThan(50000);
    } finally {
      vi.useRealTimers();
    }
  });

  it("plays the same round in less time with Fast Computers, and at the usual pace without it", async () => {
    vi.useFakeTimers();
    // A sky of its own: under a random sky this round is a cavern, whose many shots are measured in the test below
    const settings = { ...defaultSettings(), maxPlayers: 3, rounds: 1, maxWind: 0, cash: 50000, sky: "plain" as const };
    const play = (fastComputers?: boolean) => playAfterHuman(settings, 3, fastComputers);
    try {
      const normal = await play();
      const fast = await play(true);
      expect(normal.explosions.length).toBeGreaterThan(1);
      expect(fast.explosions).toEqual(normal.explosions);
      expect(fast.tanks).toEqual(normal.tanks);
      expect(fast.players).toEqual(normal.players);
      // Everything of the rest of the round goes faster: the thinking of the computers, the flights, and the time
      // the explosions, the beams of destroyed tanks and the falling dirt keep the turn
      expect(fast.took).toBeLessThan(normal.took * 0.5);
      // The page sees the shots fly faster: it is told where they are as often as at the usual pace, and they
      // have gone further each time
      expect(fast.tellings).toBeLessThan(normal.tellings * 0.6);
      // Off is the default, as in the original: the round takes as long as it does when the setting is off
      expect((await play(false)).took).toBe(normal.took);
      expect(FAST_BOT_DELAY).toBeLessThan(BOT_DELAY);
    } finally {
      vi.useRealTimers();
    }
  });

  // The computers learn from where their last shot was seen, and the turn passes when the air is clear: at four
  // times the pace both fell on other steps, and the round went otherwise where shots dug or flew off the field
  // One test for each seed and sky: together they took seconds, and ran out of time when the machine was busy. The
  // round of seed 1 in the cavern takes over a second on its own, so each has 15 seconds, as the integration tests do
  it.each((["plain", "cavern"] as const).flatMap((sky) => [1, 2, 4].map((seed) => ({ sky, seed }))))(
    "plays the same round with Fast Computers under seed $seed and the $sky sky",
    async ({ sky, seed }) => {
      vi.useFakeTimers();
      try {
        const settings = { ...defaultSettings(), maxPlayers: 3, rounds: 1, maxWind: 0, cash: 50000, sky };
        const normal = await playAfterHuman(settings, seed);
        const fast = await playAfterHuman(settings, seed, true);
        expect(normal.explosions.length).toBeGreaterThan(1);
        expect(fast.explosions).toEqual(normal.explosions);
        expect(fast.tanks).toEqual(normal.tanks);
        expect(fast.players).toEqual(normal.players);
      } finally {
        vi.useRealTimers();
      }
    },
    15000
  );

  describe("with teams", () => {
    /** A game of three with the given teams, as far as its first room state after the shop of the computers. */
    const open = (
      settings: ReturnType<typeof defaultSettings>,
      teams: number[],
      kind: "moron" | "spoiler",
      seed = 1
    ) => {
      // On the Classic land of the seed, where the tanks stand as the tests need
      const match = createSoloMatch(settings, kind, { seed, teams, form: "classic" });
      const messages: ServerMessage[] = [];
      match.api.subscribe((message) => messages.push(message));
      match.api.send({ type: "resume", room: match.room, playerKey: match.playerKey });
      const state = () => messages.filter((message) => message.type === "room").at(-1)!.state;
      return { match, messages, state };
    };

    it("puts the human and the computer players in the teams that were chosen", async () => {
      vi.useFakeTimers();
      const settings = { ...defaultSettings(), maxPlayers: 4, teams: "standard" as const, cash: 50000 };
      const { match, state } = open(settings, [2, 0, 2, 1], "moron");
      try {
        await vi.advanceTimersByTimeAsync(0);
        expect(state().players.map((player) => player.team)).toEqual([2, 0, 2, 1]);
      } finally {
        match.close();
        vi.useRealTimers();
      }
    });

    it("has a computer player fire only at the other team, not at the human of its own", async () => {
      vi.useFakeTimers();
      // The human and the first computer are a team; the first computer stands between the human and the other
      const settings = { ...defaultSettings(), maxPlayers: 3, rounds: 1, maxWind: 0, teams: "standard" as const };
      const { match, messages } = open(settings, [0, 0, 1], "moron", SEED_BETWEEN);
      try {
        await vi.advanceTimersByTimeAsync(0);
        const field = messages.filter((message) => message.type === "field").at(-1)!.field;
        const [human, mate, enemy] = [0, 1, 2].map((id) => field.tanks.find((tank) => tank.id === id)!);
        expect(Math.sign(human.x - mate.x)).toBe(-Math.sign(enemy.x - mate.x));
        // The human does nothing: its turns run out, and the computers play
        for (let time = 0; time < 400000 && !messages.some((message) => message.type === "roundOver"); time += 500) {
          await vi.advanceTimersByTimeAsync(500);
        }
        const aims = messages.flatMap((message) => (message.type === "aim" && message.id === 1 ? [message] : []));
        expect(aims.length).toBeGreaterThan(0);
        // A Moron always fires towards its target: never towards the human
        for (const aim of aims) expect(aim.angle < 90).toBe(enemy.x > mate.x);
      } finally {
        match.close();
        vi.useRealTimers();
      }
    });

    it("has a computer player spend only its share of the account of a Corporate team", async () => {
      vi.useFakeTimers();
      const settings = { ...defaultSettings(), maxPlayers: 3, teams: "corporate" as const, cash: 10000 };
      // A Spoiler spends nearly all it has: of an account that were all its own, more than its half
      const { match, state } = open(settings, [0, 0, 1], "spoiler");
      try {
        await vi.advanceTimersByTimeAsync(0);
        const [human, mate, enemy] = state().players;
        expect(state()).toMatchObject({ phase: "shop", shop: { ready: [1, 2] } });
        // The account of the team had 20,000: the computer has been shopping, and left the half of the human
        expect(human.money).toBe(mate.money);
        expect(human.money).toBeLessThan(20000);
        expect(human.money).toBeGreaterThanOrEqual(10000);
        expect(enemy.money).toBeLessThan(10000);
      } finally {
        match.close();
        vi.useRealTimers();
      }
    });
  });

  it("turns the tank of the player over to a computer and back, and changes the kind of a computer", async () => {
    vi.useFakeTimers();
    const settings = { ...defaultSettings(), maxPlayers: 3, rounds: 1, maxWind: 0, turns: "live" as const };
    const match = createSoloMatch(settings, ["moron", "unknown"], { seed: 1 });
    const messages: ServerMessage[] = [];
    const send = match.api.send;
    const names = () =>
      messages
        .filter((message) => message.type === "room")
        .at(-1)
        ?.state.players.map((player) => player.name);
    const shotsOf = (id: number) =>
      new Set(
        messages.flatMap((message) =>
          message.type === "shots" ? message.shots.filter((shot) => shot.owner === id).map((shot) => shot.id) : []
        )
      ).size;
    try {
      match.api.subscribe((message) => messages.push(message));
      send({ type: "resume", room: match.room, playerKey: match.playerKey });
      await vi.advanceTimersByTimeAsync(0);
      expect(match.assignments()).toEqual([
        { id: 0, name: "You", own: true, control: "human" },
        { id: 1, name: "Moron 1", own: false, control: "moron" },
        { id: 2, name: "Computer 2", own: false, control: "unknown" }
      ]);
      expect(send({ type: "ready" })).toBe(true);
      await vi.advanceTimersByTimeAsync(BOT_DELAY * 4);
      // The player has not fired, so its tank has not
      expect(shotsOf(0)).toBe(0);

      // A computer tank is never the player's, and there is no such tank
      expect(match.assign(1, "human")).toBe(false);
      expect(match.assign(7, "moron")).toBe(false);

      expect(match.assign(0, "moron")).toBe(true);
      await vi.advanceTimersByTimeAsync(0);
      // The name follows: the tank of the player is numbered after the opponents
      expect(names()).toEqual(["Moron 3", "Moron 1", "Computer 2"]);
      expect(match.assignments()[0]).toEqual({ id: 0, name: "Moron 3", own: true, control: "moron" });
      // The controls of the player do nothing now
      expect(send({ type: "aim", angle: 10, power: 10 })).toBe(false);
      expect(send({ type: "fire" })).toBe(false);
      expect(send({ type: "retreat" })).toBe(false);
      messages.length = 0;
      await vi.advanceTimersByTimeAsync(BOT_DELAY + 100);
      expect(shotsOf(0)).toBe(1);
      // The page of the player is told what the computer aimed with its tank
      expect(messages.some((message) => message.type === "aim" && message.id === 0)).toBe(true);

      // The kind of a computer changes, and its name with it
      expect(match.assign(2, "cyborg")).toBe(true);
      expect(match.assign(1, "unknown")).toBe(true);
      await vi.advanceTimersByTimeAsync(0);
      expect(names()).toEqual(["Moron 3", "Computer 1", "Cyborg 2"]);

      // Taken back, the tank waits for the player again
      expect(match.assign(0, "human")).toBe(true);
      await vi.advanceTimersByTimeAsync(0);
      expect(names()).toEqual(["You", "Computer 1", "Cyborg 2"]);
      expect(match.assignments()[0]).toEqual({ id: 0, name: "You", own: true, control: "human" });
      await vi.advanceTimersByTimeAsync(8000);
      const before = shotsOf(0);
      await vi.advanceTimersByTimeAsync(BOT_DELAY * 4);
      expect(shotsOf(0)).toBe(before);
      const alive = messages.filter((message) => message.type === "energy").at(-1)?.energy !== 0;
      expect(send({ type: "aim", angle: 90, power: 100 })).toBe(true);
      if (alive) {
        send({ type: "fire" });
        await vi.advanceTimersByTimeAsync(100);
        expect(shotsOf(0)).toBe(before + 1);
      }
    } finally {
      match.close();
      vi.useRealTimers();
    }
  });

  it("holds the computers in the Auto Defense turn, and has a computer that owns it put up its best shield at once", async () => {
    vi.useFakeTimers();
    const settings: RoomSettings = {
      ...defaultSettings(),
      maxPlayers: 3,
      rounds: 2,
      maxWind: 0,
      cash: 100000,
      turns: "live"
    };
    const match = createSoloMatch(settings, "tosser", { seed: 1 });
    const messages: ServerMessage[] = [];
    const state = () => messages.filter((message) => message.type === "room").at(-1)?.state;
    const tanks = () => messages.filter((message) => message.type === "terrain").at(-1)?.tanks;
    try {
      match.api.subscribe((message) => messages.push(message));
      match.api.send({ type: "resume", room: match.room, playerKey: match.playerKey });
      await vi.advanceTimersByTimeAsync(0);
      for (const weapon of ["auto-defense", "shield", "heavy-shield"]) match.api.send({ type: "buy", weapon });
      match.api.send({ type: "ready" });
      await vi.advanceTimersByTimeAsync(0);
      expect(state()).toMatchObject({ phase: "playing", defense: { owners: [0], done: [] } });

      // The computers of the live mode do not fire while the owner of Auto Defense puts up its defences
      await vi.advanceTimersByTimeAsync(BOT_DELAY * 4);
      expect(messages.some((message) => message.type === "shots")).toBe(false);

      // Given the tank, a computer acts at once: the Heavy Shield goes up, and the turn is over
      match.assign(0, "tosser");
      await vi.advanceTimersByTimeAsync(0);
      expect(tanks()?.find((tank) => tank.id === 0)).toMatchObject({ shield: 200, shieldMax: 200 });
      expect(state()?.defense).toBeNull();
      await vi.advanceTimersByTimeAsync(BOT_DELAY * 4);
      expect(messages.some((message) => message.type === "shots")).toBe(true);
    } finally {
      match.close();
      vi.useRealTimers();
    }
  });

  it("ends the Auto Defense turn at once when only computers own Auto Defense", async () => {
    vi.useFakeTimers();
    const settings: RoomSettings = { ...defaultSettings(), maxPlayers: 3, rounds: 2, maxWind: 0, cash: 100000 };
    const match = createSoloMatch(settings, "tosser", { seed: 1 });
    const messages: ServerMessage[] = [];
    const states = () => messages.filter((message) => message.type === "room").map((message) => message.state);
    try {
      match.api.subscribe((message) => messages.push(message));
      match.api.send({ type: "resume", room: match.room, playerKey: match.playerKey });
      await vi.advanceTimersByTimeAsync(0);
      for (const weapon of ["auto-defense", "heavy-shield"]) match.api.send({ type: "buy", weapon });
      // The tank goes to a computer in the shop: it is ready for it, and the round starts
      match.assign(0, "tosser");
      await vi.advanceTimersByTimeAsync(0);
      // The turn was there, and was over in the same moment, with no time of the clock gone
      expect(states().some((state) => state.defense?.owners.includes(0))).toBe(true);
      expect(states().at(-1)).toMatchObject({ phase: "playing", defense: null });
      const tanks = messages.filter((message) => message.type === "terrain").at(-1)?.tanks;
      expect(tanks?.find((tank) => tank.id === 0)).toMatchObject({ shield: 200 });
    } finally {
      match.close();
      vi.useRealTimers();
    }
  });

  it("plays a game to its end by itself when a computer has the tank of the player, faster with Fast Computers", async () => {
    vi.useFakeTimers();
    const settings = { ...defaultSettings(), maxPlayers: 2, rounds: 2, maxWind: 0, cash: 50000 };
    const STEP = 50;
    /** Gives the tank away in the first shop, and tells how long the game took and how it went. */
    const play = async (fastComputers: boolean) => {
      const match = createSoloMatch(settings, "shooter", { seed: 2, fastComputers });
      const messages: ServerMessage[] = [];
      const state = () => messages.filter((message) => message.type === "room").at(-1)?.state;
      let time = 0;
      try {
        match.api.subscribe((message) => messages.push(message));
        match.api.send({ type: "resume", room: match.room, playerKey: match.playerKey });
        await vi.advanceTimersByTimeAsync(0);
        expect(state()).toMatchObject({ phase: "shop", shop: { ready: [1] } });
        // The computer does the shopping of the tank it is given, in this shop and in the next
        match.assign(0, "shooter");
        while (state()?.phase !== "finished" && time < 900000) {
          await vi.advanceTimersByTimeAsync(STEP);
          time += STEP;
        }
        expect(state()?.phase).toBe("finished");
        expect(state()!.players[0].money).not.toBe(50000);
        return {
          time,
          explosions: messages.filter((message) => message.type === "explode"),
          players: state()?.players
        };
      } finally {
        match.close();
      }
    };
    try {
      const normal = await play(false);
      const fast = await play(true);
      expect(normal.players!.reduce((wins, player) => wins + player.wins, 0)).toBeGreaterThan(0);
      // The same game, as when the tank of the player is gone: only the flights and the thinking are shorter
      expect(fast.explosions).toEqual(normal.explosions);
      expect(fast.players).toEqual(normal.players);
      expect(fast.time).toBeLessThan(normal.time * 0.75);
    } finally {
      vi.useRealTimers();
    }
  });

  it("lets the computers get ready in the synchronous mode, and fires everyone's shots when the human is ready too", async () => {
    vi.useFakeTimers();
    const settings = {
      ...defaultSettings(),
      turns: "synchronous" as const,
      maxPlayers: 3,
      rounds: 1,
      maxWind: 0,
      cash: 0
    };
    const match = createSoloMatch(settings, "tosser", { seed: 1 });
    const messages: ServerMessage[] = [];
    const send = match.api.send;
    const state = () => messages.filter((message) => message.type === "room").at(-1)?.state;
    const owners = () =>
      new Set(messages.flatMap((msg) => (msg.type === "shots" ? msg.shots.map((s) => s.owner) : [])));
    try {
      match.api.subscribe((message) => messages.push(message));
      send({ type: "resume", room: match.room, playerKey: match.playerKey });
      await vi.advanceTimersByTimeAsync(0);
      expect(state()).toMatchObject({ phase: "playing", volley: { ready: [] } });
      // The computers set their shots and wait for the human: nothing flies
      await vi.advanceTimersByTimeAsync(BOT_DELAY + 100);
      expect(state()?.volley?.ready).toEqual([1, 2]);
      await vi.advanceTimersByTimeAsync(5000);
      expect(owners().size).toBe(0);

      send({ type: "aim", angle: 90, power: 0 });
      send({ type: "fire" });
      await vi.advanceTimersByTimeAsync(100);
      expect(state()?.volley).toBeNull();
      expect([...owners()].sort()).toEqual([0, 1, 2]);

      // When everything has landed the computers set their next shots
      await vi.advanceTimersByTimeAsync(15000);
      expect(state()).toMatchObject({ phase: "playing" });
      expect(state()?.volley?.ready).toEqual(state()?.alive.filter((id) => id !== 0));
    } finally {
      match.close();
      vi.useRealTimers();
    }
  });

  it("plays a synchronous round to its end with the computers alone, in less time with Fast Computers", async () => {
    vi.useFakeTimers();
    const settings = {
      ...defaultSettings(),
      turns: "synchronous" as const,
      maxPlayers: 3,
      rounds: 1,
      maxWind: 0,
      cash: 50000
    };
    const STEP = 50;
    /** Plays a game in which the human destroys itself with its first shot, and tells how the computers went on. */
    const play = async (fastComputers: boolean) => {
      const match = createSoloMatch(settings, "tosser", { seed: 3, fastComputers });
      const messages: ServerMessage[] = [];
      const state = () => messages.filter((message) => message.type === "room").at(-1)?.state;
      let out: number | null = null;
      let time = 0;
      try {
        match.api.subscribe((message) => {
          messages.push(message);
          if (message.type === "energy" && message.energy === 0) out ??= time;
        });
        match.api.send({ type: "resume", room: match.room, playerKey: match.playerKey });
        await vi.advanceTimersByTimeAsync(0);
        match.api.send({ type: "buy", weapon: "baby-nuke" });
        match.api.send({ type: "ready" });
        match.api.send({ type: "weapon", weapon: "baby-nuke" });
        match.api.send({ type: "aim", angle: 90, power: 100 });
        match.api.send({ type: "fire" });
        while (state()?.phase !== "finished" && time < 600000) {
          await vi.advanceTimersByTimeAsync(STEP);
          time += STEP;
        }
        expect(state()?.phase).toBe("finished");
        expect(out).not.toBeNull();
        const volleys = messages.filter((message) => message.type === "room" && message.state.volley === null);
        return { took: time - out!, volleys: volleys.length };
      } finally {
        match.close();
      }
    };
    try {
      const normal = await play(false);
      const fast = await play(true);
      expect(normal.volleys).toBeGreaterThan(1);
      expect(fast.volleys).toBeGreaterThan(1);
      expect(fast.took).toBeLessThan(normal.took * 0.75);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("Fast Computers", () => {
  const field = (...energies: number[]) =>
    ({ tanks: energies.map((energy, id) => ({ id, energy })) }) as unknown as FieldState;

  it("tells the page of the ticks of one task as of one tick, and of a new field apart", () => {
    const tanks = (y: number) => [{ id: 1, y }] as unknown as TankState[];
    const shots = (x: number): ServerMessage => ({
      type: "shots",
      shots: [{ id: 1, owner: 1, weapon: "sandhog", x, y: 0 }]
    });
    const told = gather([
      { type: "explode", x: 1, y: 2, radius: 20, weapon: "sandhog" },
      { type: "terrain", changes: [{ op: "carve", x: 1, y: 2, r: 20 }], tanks: tanks(5), parachutes: [1] },
      shots(10),
      { type: "explode", x: 3, y: 4, radius: 20, weapon: "sandhog" },
      { type: "terrain", changes: [{ op: "settle" }], tanks: tanks(6) },
      shots(14),
      { type: "field", field: {} as FieldState },
      { type: "terrain", changes: [], tanks: tanks(7) },
      shots(1)
    ]);
    expect(told).toEqual([
      { type: "explode", x: 1, y: 2, radius: 20, weapon: "sandhog" },
      { type: "explode", x: 3, y: 4, radius: 20, weapon: "sandhog" },
      {
        type: "terrain",
        changes: [{ op: "carve", x: 1, y: 2, r: 20 }, { op: "settle" }],
        tanks: tanks(6),
        parachutes: [1]
      },
      shots(14),
      { type: "field", field: {} },
      { type: "terrain", changes: [], tanks: tanks(7) },
      shots(1)
    ]);
  });

  it("hurries a round the computers play among themselves", () => {
    // The player is out and two computers are left
    expect(hurries(true, false, field(0, 50, 30))).toBe(true);
    // A computer plays the tank of the player
    expect(hurries(true, true, field(80, 50))).toBe(true);
  });

  it("does not hurry while the player plays, without Fast Computers, or when one tank is left", () => {
    expect(hurries(true, false, field(80, 50, 30))).toBe(false);
    expect(hurries(false, false, field(0, 50, 30))).toBe(false);
    // The player was destroyed by the last computer: the round is over, and is seen at its own pace
    expect(hurries(true, false, field(0, 50))).toBe(false);
    expect(hurries(true, false, field(0, 50, 0))).toBe(false);
    expect(hurries(true, true, field(80, 0))).toBe(false);
  });
});

describe("the pause of a single player match", () => {
  /** A round of two without a shop, on its first turn. */
  const start = async (turns: RoomSettings["turns"], seed = 1) => {
    vi.useFakeTimers();
    const settings = { ...defaultSettings(), maxPlayers: 2, rounds: 1, maxWind: 0, turns };
    const match = createSoloMatch(settings, "tosser", { seed, shopTime: 0 });
    const messages: ServerMessage[] = [];
    match.api.subscribe((message) => messages.push(message));
    match.api.send({ type: "resume", room: match.room, playerKey: match.playerKey });
    await vi.advanceTimersByTimeAsync(0);
    const state = () => messages.findLast((message) => message.type === "room")?.state;
    return { match, messages, state };
  };

  it("stops the clock of the turn, and tells what is left of it afterwards", async () => {
    const { match, messages, state } = await start("classic");
    try {
      // The turn of the player, after that of the computer if it is the first
      while (state()?.turn?.player !== 0) await vi.advanceTimersByTimeAsync(50);
      await vi.advanceTimersByTimeAsync(10000);
      const left = state()!.turn!.time - 10000;
      match.pause(true);
      messages.length = 0;
      await vi.advanceTimersByTimeAsync(TURN_TIME * 3);
      expect(messages).toEqual([]);
      expect(match.api.send({ type: "fire" })).toBe(false);

      match.pause(false);
      await vi.advanceTimersByTimeAsync(0);
      expect(state()?.turn).toEqual({ player: 0, time: left });
      await vi.advanceTimersByTimeAsync(left - 100);
      expect(state()?.turn?.player).toBe(0);
      await vi.advanceTimersByTimeAsync(200);
      expect(state()?.turn?.player).toBe(1);
    } finally {
      match.close();
      vi.useRealTimers();
    }
  });

  it("keeps the result of a round for as long as it lasts, and then what was left of its time", async () => {
    const { match, state, messages } = await start("live");
    try {
      match.api.send({ type: "massKill" });
      for (let i = 0; i < 200 && !messages.some(({ type }) => type === "roundOver"); i++)
        await vi.advanceTimersByTimeAsync(100);
      expect(messages.some(({ type }) => type === "roundOver")).toBe(true);
      await vi.advanceTimersByTimeAsync(1000);
      match.pause(true);
      await vi.advanceTimersByTimeAsync(ROUND_PAUSE * 10);
      expect(state()?.phase).toBe("playing");

      match.pause(false);
      await vi.advanceTimersByTimeAsync(ROUND_PAUSE - 1200);
      expect(state()?.phase).toBe("playing");
      await vi.advanceTimersByTimeAsync(300);
      expect(state()?.phase).toBe("finished");
    } finally {
      match.close();
      vi.useRealTimers();
    }
  });

  it("stops the shots in the air, the reload and the computers", async () => {
    const { match, messages } = await start("live");
    try {
      match.api.send({ type: "aim", angle: 90, power: 600 });
      match.api.send({ type: "fire" });
      await vi.advanceTimersByTimeAsync(300);
      expect(messages.some((message) => message.type === "shots" && message.shots.length > 0)).toBe(true);
      const reload = messages.findLast((message) => message.type === "reload")!.time;
      match.pause(true);
      messages.length = 0;
      await vi.advanceTimersByTimeAsync(60000);
      expect(messages).toEqual([]);

      match.pause(false);
      await vi.advanceTimersByTimeAsync(0);
      expect(messages.find((message) => message.type === "reload")).toEqual({ type: "reload", time: reload - 300 });
      await vi.advanceTimersByTimeAsync(100);
      expect(messages.some((message) => message.type === "shots" && message.shots.length > 0)).toBe(true);
    } finally {
      match.close();
      vi.useRealTimers();
    }
  });
});
