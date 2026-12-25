import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createHost, HostMessage, shopRows } from "../../godot/rules/host";
import { ACCESSORIES } from "../../shared/accessories";
import { RoomState } from "../../shared/protocol";
import { WEAPONS } from "../../shared/weapons";
import { soloDefaults } from "./setup";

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
    expect(last("rules:hello")).toMatchObject({ settings: soloDefaults(), kindNames: expect.any(Array) });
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
});
