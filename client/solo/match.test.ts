import { describe, expect, it, vi } from "vitest";

import { defaultSettings, ServerMessage, TURN_TIME } from "../../shared/protocol";
import { createSoloMatch } from "./match";

describe("single player match", () => {
  it("runs computer turns, finishes and rematches in memory with no guests or network room", async () => {
    vi.useFakeTimers();
    const settings = { ...defaultSettings(), maxPlayers: 2, rounds: 1, maxWind: 0, cash: 50000 };
    const match = createSoloMatch(settings, "normal", { seed: 1 });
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
        players: [{ name: "You" }, { name: "Computer 1", money: expect.any(Number) }],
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
      await vi.advanceTimersByTimeAsync(8000);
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
});
