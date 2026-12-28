// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

import Metrics from "./metrics";
import { Backend, startBackend } from "../test/backend";
import { RoomOfBots, Tally } from "../tools/load/bots";

describe("the bots of the load test", () => {
  let backend: Backend | null = null;
  let room: RoomOfBots | null = null;

  afterEach(async () => {
    room?.close();
    await backend?.stop();
  });

  // Without this a change of the protocol could leave the bots standing still, and the server would look fast
  it.each(["online", "hotseat"] as const)(
    "play a game: %s",
    async (mode) => {
      const metrics = new Metrics();
      const seen = new Set<string>();
      backend = await startBackend({ metrics, rooms: { kit: true } });
      const tally = new Tally();
      room = new RoomOfBots(backend.url.replace("http", "ws"), tally);
      await room.open({ mode, players: 2, spectators: 1, settings: { turns: "live" } });
      await room.players[0].ping();
      expect(tally.pings).toHaveLength(1);
      await vi.waitFor(
        () => {
          metrics.take().forEach((metric) => seen.add(metric.name));
          expect(tally.shots).toBeGreaterThan(0);
          // Something flies
          expect(seen).toContain("tick.p99");
        },
        { timeout: 10000, interval: 100 }
      );
      await room.reconnectPlayers();
      expect(tally.lost).toBe(0);
      // A shot can come too late, as those of people do, but the messages themselves have to be right
      for (const code of ["bad-message", "not-allowed", "wrong-version", "rate-limited"])
        expect(tally.errors).not.toHaveProperty(code);
    },
    15000
  );
});
