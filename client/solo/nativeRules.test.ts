import { RELEASES, VERSION } from "../../godot/rules/releases";
import { readFileSync } from "node:fs";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createHost, HostMessage, shopRows } from "../../godot/rules/host";
import { ACCESSORIES } from "../../shared/accessories";
import { defaultSettings, isRoomSettings, RoomSettings, RoomState } from "../../shared/protocol";
import { TEAM_LIST } from "../../shared/teams";
import { WEAPONS } from "../../shared/weapons";
import { MISSIONS, spotOf } from "../tutorial/missions";
import { defaultSoloSetup, soloDefaults } from "./setup";

/** The program that runs the rules beside the native game (issue 529), without the program: its messages alone. */
describe("the rules beside the native game", () => {
  let told: HostMessage[];
  let host: ReturnType<typeof createHost>;
  const tell = (message: object) => host.receive(JSON.stringify(message));
  const last = <T extends HostMessage["type"]>(type: T) =>
    told.findLast((message): message is Extract<HostMessage, { type: T }> => message.type === type);

  beforeEach(() => {
    vi.useFakeTimers();
    told = [];
    host = createHost((message) => told.push(structuredClone(message)));
  });
  afterEach(() => {
    host.close();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("tells at first what the menu shows", () => {
    expect(told).toHaveLength(1);
    expect(last("rules:hello")).toMatchObject({
      settings: soloDefaults(),
      online: defaultSettings(),
      kindNames: expect.any(Array)
    });
    expect(last("rules:hello")!.weapons).toHaveLength(WEAPONS.length);
  });

  it("starts a match and tells its state, its field and the weapons of the player", async () => {
    tell({ type: "rules:start", settings: { ...soloDefaults(), maxPlayers: 3 }, kinds: ["moron", "cyborg"], seed: 1 });
    await vi.advanceTimersByTimeAsync(0);
    expect(last("room")!.state).toMatchObject({ phase: "playing", round: 1 });
    expect(last("room")!.state.players.map(({ name }) => name)).toEqual(["You", "Moron 1", "Cyborg 2"]);
    expect(last("field")!.field.tanks).toHaveLength(3);
    expect(last("weapons")!.selected).toBe("baby-missile");
  });

  it("lets a computer that tries its shots out think as it does in the web game", async () => {
    tell({
      type: "rules:start",
      settings: { ...soloDefaults(), maxPlayers: 2, maxWind: 0 },
      kinds: ["spoiler"],
      seed: 7
    });
    await vi.advanceTimersByTimeAsync(0);
    // Whoever begins, the Spoiler has its turn soon: the player fires straight up, or the Spoiler was the first
    tell({ type: "aim", angle: 90, power: 200 });
    tell({ type: "fire" });
    await vi.advanceTimersByTimeAsync(20000);
    // It hits with one of its first shots, which a computer that does not try them out does not
    expect(last("terrain")!.tanks.find(({ id }) => id === 0)!.energy).toBeLessThan(100);
  });

  it("goes through a game: the shop before a round, the rounds and the end", async () => {
    // With cash at the start the shop is open before the first round too
    tell({
      type: "rules:start",
      settings: { ...soloDefaults(), maxPlayers: 2, rounds: 2, cash: 10000 },
      kinds: ["moron"],
      seed: 3
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(last("room")!.state.phase).toBe("shop");
    const missiles = () => last("rules:shop")!.pages[0].rows.find(({ id }) => id === "missile")!;
    expect(missiles()).toMatchObject({ owned: 0, count: 5, price: 1875, buys: true, sells: false });
    tell({ type: "buy", weapon: "missile" });
    await vi.advanceTimersByTimeAsync(0);
    expect(missiles()).toMatchObject({ owned: 5, sold: 5, paid: 1500, sells: true });
    for (const round of [1, 2]) {
      tell({ type: "ready" });
      await vi.advanceTimersByTimeAsync(0);
      expect(last("room")!.state).toMatchObject({ phase: "playing", round });
      tell({ type: "massKill" });
      await vi.advanceTimersByTimeAsync(15000);
      expect(last("room")!.state.phase).toBe(round === 1 ? "shop" : "finished");
    }
  });

  it("turns the tank of the player over to a computer and back, also while the game is paused", async () => {
    tell({ type: "rules:start", settings: { ...soloDefaults(), maxPlayers: 2 }, kinds: ["moron"], seed: 1 });
    await vi.advanceTimersByTimeAsync(0);
    const controls = () => last("rules:tanks")!.tanks.map(({ name, own, control }) => [name, own, control]);
    expect(controls()).toEqual([
      ["You", true, "human"],
      ["Moron 1", false, "moron"]
    ]);
    tell({ type: "rules:pause", paused: true });
    tell({ type: "rules:assign", id: 0, control: "cyborg" });
    tell({ type: "rules:assign", id: 1, control: "tosser" });
    await vi.advanceTimersByTimeAsync(0);
    expect(controls()).toEqual([
      ["Cyborg 2", true, "cyborg"],
      ["Tosser 1", false, "tosser"]
    ]);
    expect(last("room")!.state.players.map(({ name }) => name)).toEqual(["Cyborg 2", "Tosser 1"]);
    told.length = 0;
    await vi.advanceTimersByTimeAsync(20000);
    expect(last("shots")).toBeUndefined();
    tell({ type: "rules:pause", paused: false });
    await vi.advanceTimersByTimeAsync(20000);
    // The computer has fired with the tank of the player too, and its aim is told
    expect(last("aim")).toMatchObject({ id: 0 });
    tell({ type: "rules:assign", id: 0, control: "human" });
    expect(controls()[0]).toEqual(["You", true, "human"]);
  });

  it("does not turn a tank over to what is no player", async () => {
    tell({ type: "rules:start", settings: { ...soloDefaults(), maxPlayers: 2 }, kinds: ["moron"], seed: 1 });
    await vi.advanceTimersByTimeAsync(0);
    told.length = 0;
    // The tank of a computer never goes to the player
    for (const [id, control] of [
      [1, "human"],
      [0, "wizard"],
      [2, "moron"],
      ["0", "moron"]
    ])
      tell({ type: "rules:assign", id, control });
    expect(last("rules:tanks")).toBeUndefined();
  });

  it("puts the tanks in the teams that were chosen", async () => {
    const settings = { ...soloDefaults(), maxPlayers: 4, teams: "standard" };
    tell({ type: "rules:start", settings, teams: [1, 1, 0, 0], seed: 1 });
    await vi.advanceTimersByTimeAsync(0);
    expect(last("room")!.state.players.map(({ team }) => team)).toEqual([1, 1, 0, 0]);
  });

  it("tells that the round goes faster when only computers are left, with Fast Computers", async () => {
    const settings = { ...soloDefaults(), maxPlayers: 3, turns: "live" };
    tell({ type: "rules:start", settings, computers: { fastComputers: true }, seed: 1 });
    await vi.advanceTimersByTimeAsync(0);
    expect(last("rules:pace")).toBeUndefined();
    tell({ type: "retreat" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(last("rules:pace")).toMatchObject({ pace: 4 });
  });

  it("tells the shop of an online game from what its server told", async () => {
    tell({ type: "rules:start", settings: { ...soloDefaults(), cash: 10000, maxPlayers: 2 }, seed: 1 });
    await vi.advanceTimersByTimeAsync(100);
    const messages = [last("joined")!, last("room")!, last("weapons")!];
    const { pages } = last("rules:shop")!;
    tell({ type: "rules:end" });
    told.length = 0;
    for (const message of messages) tell({ type: "rules:follow", message });
    expect(last("rules:shop")!.pages).toEqual(pages);
  });

  it("plays the scene of an item beside the match, again and again until it is stopped", async () => {
    tell({ type: "rules:start", settings: { ...soloDefaults(), cash: 10000, maxPlayers: 2 }, seed: 1 });
    await vi.advanceTimersByTimeAsync(0);
    told.length = 0;
    tell({ type: "rules:scene", id: "missile", run: 4 });
    await vi.advanceTimersByTimeAsync(20_000);
    const scene = () => told.flatMap((message) => (message.type === "rules:scene" ? [message] : []));
    expect(scene().every(({ run }) => run === 4)).toBe(true);
    const types = scene().map(({ message }) => message.type);
    expect(types).toContain("explode");
    expect(types.filter((type) => type === "field").length).toBeGreaterThan(1);
    // Nothing of it is told as if it were of the match
    expect(told.some(({ type }) => type === "field" || type === "shots" || type === "joined")).toBe(false);
    tell({ type: "rules:scene", run: 4 });
    told.length = 0;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(scene()).toEqual([]);
    // The match goes on where it was
    tell({ type: "buy", weapon: "missile" });
    await vi.advanceTimersByTimeAsync(0);
    expect(last("rules:shop")!.pages[0].rows.find(({ id }) => id === "missile")!.owned).toBe(5);
  });

  it("stands still while the game is paused, and tells what is left of the time after it", async () => {
    tell({ type: "rules:start", settings: { ...soloDefaults(), maxPlayers: 3, turns: "synchronous" }, seed: 1 });
    await vi.advanceTimersByTimeAsync(1000);
    tell({ type: "rules:pause", paused: true });
    await vi.advanceTimersByTimeAsync(100);
    const { volley } = last("room")!.state;
    const count = told.length;
    await vi.advanceTimersByTimeAsync(600_000);
    expect(told).toHaveLength(count);
    tell({ type: "rules:pause", paused: false });
    await vi.advanceTimersByTimeAsync(0);
    const after = last("room")!.state.volley!;
    expect(after.time).toBeGreaterThan(0);
    expect(after.time).toBeLessThanOrEqual(volley!.time);
  });

  it("plays a mission of the tutorial, and tells in the words of the web game how it stands", async () => {
    const { missions } = last("rules:hello")!;
    expect(missions.map(({ id }) => id)).toEqual(MISSIONS.map(({ id }) => id));
    // Its bar has no arrows beside the fuel
    const fuel = missions.find(({ id }) => id === "fuel")!.brief.join(" ");
    expect(fuel).toContain("Hold A or D");
    expect(fuel).not.toContain("beside Fuel");
    tell({ type: "rules:mission", id: "first-shot", tank: "car" });
    await vi.advanceTimersByTimeAsync(0);
    expect(last("rules:mission")).toMatchObject({ id: "first-shot", spot: null });
    expect(last("room")!.state.players.map(({ name, tank }) => [name, tank])[0]).toEqual(["You", "car"]);
    expect(last("rules:standing")).toMatchObject({ outcome: "playing", progress: "Shots left: 8/8", feedback: null });
    tell({ type: "aim", angle: 45, power: 100 });
    tell({ type: "fire" });
    await vi.advanceTimersByTimeAsync(8000);
    expect(last("rules:standing")).toMatchObject({
      progress: "Shots left: 7/8",
      feedback: expect.stringContaining("more power"),
      won: null
    });
    // Another game ends it, and nothing more is told of it
    tell({ type: "rules:start", settings: { ...soloDefaults(), maxPlayers: 2 }, seed: 1 });
    told.length = 0;
    await vi.advanceTimersByTimeAsync(8000);
    expect(last("rules:standing")).toBeUndefined();
    tell({ type: "rules:mission", id: "no-such" });
    expect(last("rules:problem")).toBeDefined();
  });

  it("counts down to the shot of the target in the shield mission, but not while the game is paused", async () => {
    tell({ type: "rules:mission", id: "shield" });
    await vi.advanceTimersByTimeAsync(2000);
    expect(last("rules:standing")!.progress).toBe("The target fires in 10 s");
    tell({ type: "rules:pause", paused: true });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(last("rules:standing")!.progress).toBe("The target fires in 10 s");
    tell({ type: "rules:pause", paused: false });
    tell({ type: "use", item: "shield" });
    await vi.advanceTimersByTimeAsync(9000);
    expect(last("rules:standing")!.progress).toBe("The target fires in 1 s");
    await vi.advanceTimersByTimeAsync(12_000);
    expect(last("rules:standing")).toMatchObject({
      outcome: "won",
      won: expect.stringContaining("The shield took the hit")
    });
  });

  it("tells where to drive in the mission of the fuel", async () => {
    tell({ type: "rules:mission", id: "fuel" });
    await vi.advanceTimersByTimeAsync(0);
    const { field } = last("field")!;
    expect(last("rules:mission")!.spot).toEqual(
      spotOf(
        MISSIONS.find(({ id }) => id === "fuel")!,
        field
      )
    );
    expect(last("rules:standing")!.progress).toBe("Fuel left: 100");
  });

  it("tells the version and what is new in each", () => {
    expect(last("rules:hello")!.version).toBe(VERSION);
    tell({ type: "rules:news" });
    expect(last("rules:news")!.releases).toEqual(RELEASES);
  });

  it("offers every setting of a game, and only what the rules take", () => {
    interface Row {
      setting?: keyof RoomSettings;
      computers?: string;
      choices?: [unknown, string][];
      from?: number;
      to?: number;
      step?: number;
    }
    const pages = JSON.parse(readFileSync("godot/game_settings.json", "utf8")) as { name: string; rows: Row[] }[];
    const rows = pages.flatMap((page) => page.rows);
    // How many play is told by the number of the computers
    const offered = [...rows.flatMap(({ setting }) => setting ?? []), "maxPlayers"];
    expect(offered.sort()).toEqual(Object.keys(soloDefaults()).sort());
    expect(rows.flatMap(({ computers }) => computers ?? []).sort()).toEqual(
      Object.keys(defaultSoloSetup().computers).sort()
    );
    for (const { setting, choices, from = 0, to = 0, step = 1 } of rows) {
      if (!setting) continue;
      const values = choices ? choices.map(([value]) => value) : [from, from + step, to];
      expect(values.includes(soloDefaults()[setting]) || !choices).toBe(true);
      for (const value of values)
        expect(isRoomSettings({ ...soloDefaults(), [setting]: value }), `${setting}: ${String(value)}`).toBe(true);
      if (!choices) expect(isRoomSettings({ ...soloDefaults(), [setting]: to + step })).toBe(false);
    }
  });

  it("shows the emblems of the teams as they are in the web game", () => {
    for (const { name, emblem } of TEAM_LIST) {
      const picture = readFileSync(`godot/teams/${name.toLowerCase()}.svg`, "utf8");
      for (const { d } of emblem) expect(picture).toContain(d);
    }
  });

  it("refuses what is not a message, and settings that are wrong", () => {
    host.receive("{");
    tell({ type: "win" });
    tell({ type: "rules:start", settings: { ...soloDefaults(), rounds: 0 } });
    expect(told.slice(1).map(({ type }) => type)).toEqual(["rules:problem", "rules:problem", "rules:problem"]);
  });

  it("hides in the shop what is of no use, as the web game does", () => {
    const me = { id: 0, money: 100000, tank: "bunker" };
    const state = { settings: soloDefaults(), players: [me], round: 1, shop: { time: 1, ready: [] } };
    const names = shopRows([...WEAPONS, ...ACCESSORIES], state as unknown as RoomState, 0, {}).map(({ id }) => id);
    expect(names).toContain("nuke");
    for (const id of ["baby-missile", "earth-disrupter", "fuel"]) expect(names).not.toContain(id);
  });

  it("tells with Free Market how the prices of the day are against those of the list", () => {
    const me = { id: 0, money: 100000, tank: "tank" };
    const rows = (prices?: Record<string, number>) => {
      const state = { settings: soloDefaults(), players: [me], round: 1, shop: { time: 1, ready: [], prices } };
      return shopRows(WEAPONS, state as unknown as RoomState, 0, {});
    };
    const list = WEAPONS.find(({ id }) => id === "nuke")!.price;
    const market = (price: number) => rows({ nuke: price }).find(({ id }) => id === "nuke")!.market;
    expect(market(list + 1)).toEqual({ list, way: 1 });
    expect(market(list - 1)).toEqual({ list, way: -1 });
    expect(market(list)).toEqual({ list, way: 0 });
    expect(rows().some(({ market }) => market)).toBe(false);
  });
});
