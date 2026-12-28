// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import WebSocket from "ws";

import { realClock } from "../shared/clock";
import { SHOTS_INTERVAL, socketPath } from "../shared/protocol";
import { Backend, openClient, openController, openScreen, startBackend } from "../test/backend";
import Metrics, { Metric, timedClock } from "./metrics";

const find = (taken: Metric[], name: string, attributes?: Record<string, string>) =>
  taken.find((metric) => metric.name === name && JSON.stringify(metric.attributes) === JSON.stringify(attributes))
    ?.value;

describe("Metrics", () => {
  it("counts by reason, and starts again from nothing when the numbers are taken", () => {
    const metrics = new Metrics();
    metrics.count("refused", 1, "full");
    metrics.count("refused", 2, "full");
    metrics.count("refused", 1, "other");
    const taken = metrics.take();
    expect(find(taken, "refused", { reason: "full" })).toBe(3);
    expect(find(taken, "refused", { reason: "other" })).toBe(1);
    expect(metrics.take()).toEqual([]);
  });

  it("keeps the highest value, and tells the median, the slowest and the slowest hundredth of what is timed", () => {
    const metrics = new Metrics();
    [5, 9, 2].forEach((value) => metrics.high("buffered", value));
    for (let i = 0; i < 95; i++) metrics.time("tick", 2);
    for (let i = 0; i < 5; i++) metrics.time("tick", 80);
    const taken = metrics.take();
    expect(find(taken, "buffered")).toBe(9);
    expect(find(taken, "tick.p50")).toBeCloseTo(2, 1);
    expect(find(taken, "tick.p99")).toBeCloseTo(80, 0);
    expect(find(taken, "tick.max")).toBeCloseTo(80, 0);
  });
});

describe("timedClock", () => {
  it("tells how long what is repeated took, and repeats it as the clock does", async () => {
    const took: number[] = [];
    const run = vi.fn();
    const timer = timedClock(realClock, (ms) => took.push(ms)).every(run, 5);
    await vi.waitFor(() => expect(run.mock.calls.length).toBeGreaterThan(1));
    timer.cancel();
    expect(took.length).toBe(run.mock.calls.length);
    took.forEach((ms) => expect(ms).toBeGreaterThanOrEqual(0));
  });
});

describe("the metrics of the server", () => {
  let backend: Backend | null = null;

  afterEach(async () => {
    await backend?.stop();
    backend = null;
  });

  it("tells who are connected and what the rooms are doing", async () => {
    const metrics = new Metrics();
    backend = await startBackend({ metrics });
    // One on the front page, and a hotseat game with two phones
    await openClient(backend);
    const { screen } = await openScreen(backend);
    const { token } = await screen.next("token");
    const ann = await openController(backend, token, "Ann");
    const bob = await openController(backend, token, "Bob");
    let taken = metrics.take();
    expect(find(taken, "connections")).toBe(4);
    expect(find(taken, "players")).toBe(2);
    expect(find(taken, "rooms.all")).toBe(1);
    expect(find(taken, "rooms", { mode: "hotseat", phase: "lobby" })).toBe(1);
    expect(find(taken, "rooms", { mode: "online", phase: "lobby" })).toBe(0);
    expect(find(taken, "messages.received")).toBe(3);
    expect(find(taken, "bytes.sent")).toBeGreaterThan(100);
    expect(find(taken, "buffered.max")).toBeGreaterThanOrEqual(0);

    // One who leaves or is removed is not a player any more, though still connected
    ann.send({ type: "leave" });
    screen.send({ type: "kick", id: 1 });
    await bob.next("error");
    await vi.waitFor(() => {
      taken = metrics.take();
      expect(find(taken, "players")).toBe(0);
    });
    expect(find(taken, "connections")).toBe(4);
  });

  it("tells on the health check how many are connected and playing", async () => {
    backend = await startBackend();
    const health = async () => (await fetch(`${backend!.url}/health`)).json();
    const front = await openClient(backend);
    const { screen } = await openScreen(backend);
    const { token } = await screen.next("token");
    await openController(backend, token, "Ann");
    await openController(backend, token, "Bob");
    expect(await health()).toEqual({ status: "ok", clients: 4, players: 2, games: 0 });
    screen.send({ type: "start" });
    await screen.next("field");
    expect(await health()).toEqual({ status: "ok", clients: 4, players: 2, games: 1 });
    front.close();
    await vi.waitFor(async () => expect((await health()).clients).toBe(3));
  });

  it("times the ticks of the shots and the answers to the pings", async () => {
    const metrics = new Metrics();
    backend = await startBackend({ metrics, heartbeatInterval: 20, rooms: { shopTime: 0 } });
    const { screen } = await openScreen(backend);
    const { token } = await screen.next("token");
    const players = [await openController(backend, token, "Ann"), await openController(backend, token, "Bob")];
    screen.send({ type: "start" });
    await screen.next("field");
    // Only the one whose turn it is fires; the other is refused
    players.forEach((player) => player.send({ type: "fire" }));
    const names = new Set<string>();
    await vi.waitFor(
      () => {
        metrics.take().forEach((metric) => names.add(metric.name));
        expect(names).toContain("tick.p99");
        expect(names).toContain("ping.p99");
      },
      { timeout: 4000, interval: SHOTS_INTERVAL }
    );
  });

  it("counts why connections are refused and clients told an error", async () => {
    const metrics = new Metrics();
    backend = await startBackend({ metrics, maxConnections: 1 });
    const client = await openClient(backend);
    client.send({ type: "fire" });
    await client.next("error");
    await new Promise((resolve) =>
      new WebSocket(`${backend!.url.replace("http", "ws")}${socketPath()}`).once("error", resolve)
    );
    const taken = metrics.take();
    expect(find(taken, "errors", { reason: "not-allowed" })).toBe(1);
    expect(find(taken, "refused", { reason: "full" })).toBe(1);
  });
});
