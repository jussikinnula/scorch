// The load test of the backend: starts a backend of its own on this machine, and lets more and more bots play on it
// until it is too slow. See README.md. It takes no address, so that it cannot be run against the real one.
import { ChildProcess, spawn } from "child_process";
import { existsSync, mkdirSync, rmdirSync, writeFileSync } from "fs";
import { monitorEventLoopDelay } from "perf_hooks";
import path from "path";
import { parseArgs } from "util";

import { pause, RoomOfBots, RoomPlan, Tally } from "./bots";
import type { Sample } from "./server";

/** What is good enough (#579): the slowest hundredth of the delays, in milliseconds, and the part of the memory. */
const MAX_DELAY = 50;
const MAX_MEMORY = 0.7;

interface Scene {
  about: string;
  room: RoomPlan;
  /** Everyone has the large weapons from the start. */
  kit?: boolean;
  /** How many rooms there are in each step. */
  steps: number[];
  /** What happens in the middle of each step. */
  event?: "reconnect";
  /** The rooms are closed and new ones opened all the time, in the place of steps. */
  churn?: boolean;
}

const LARGE_GAME: RoomPlan = {
  mode: "online",
  players: 10,
  spectators: 10,
  settings: { turns: "live", cash: 1000000 }
};

const SCENES: Record<string, Scene> = {
  small: {
    about: "Online games of 4 in turns, as most games are",
    room: { mode: "online", players: 4 },
    steps: [25, 50, 100, 200, 400, 800]
  },
  synchronous: {
    about: "Online games of 4 where everyone fires at the same time",
    room: { mode: "online", players: 4, settings: { turns: "synchronous" } },
    steps: [25, 50, 100, 200, 400, 800]
  },
  hotseat: {
    about: "Live hotseat games of a screen and 6 phones",
    room: { mode: "hotseat", players: 6, settings: { turns: "live" } },
    steps: [10, 25, 50, 100, 200, 400]
  },
  heavy: {
    about: "Full live games: 10 players with the large weapons and 10 spectators",
    room: LARGE_GAME,
    kit: true,
    steps: [1, 2, 5, 10, 20, 50, 100]
  },
  reconnect: {
    about: "As small, and all the players lose their connection at once and come back",
    room: { mode: "online", players: 4 },
    steps: [25, 50, 100, 200, 400],
    event: "reconnect"
  },
  slow: {
    about: "As heavy, and 5 of the spectators of each game stop reading what they are sent",
    room: { ...LARGE_GAME, stalled: 5 },
    kit: true,
    steps: [1, 2, 5, 10]
  },
  soak: {
    about: "Live games of 4 that are closed and opened all the time, to see whether the memory comes back",
    room: { mode: "online", players: 4, settings: { turns: "live" } },
    kit: true,
    steps: [20],
    churn: true
  }
};

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    cpu: { type: "string", default: "0.5" },
    memory: { type: "string", default: "512" },
    seconds: { type: "string", default: "12" },
    minutes: { type: "string", default: "10" },
    rooms: { type: "string" },
    churn: { type: "string", default: "1" }
  }
});
const scene = SCENES[positionals[0]];
if (!scene) {
  console.info("Which scene?");
  for (const [name, { about }] of Object.entries(SCENES)) console.info(`  ${name.padEnd(12)} ${about}`);
  process.exit(1);
}
const cpu = Number(values.cpu);
const memory = Number(values.memory);
const seconds = Number(values.seconds);
const steps = values.rooms ? values.rooms.split(",").map(Number) : scene.steps;

/**
 * Limits a process to a part of a processor or of the memory, with the control groups (v1) of Linux. Returns whether
 * it could. The group is left empty when the process ends, and is removed then.
 */
const groups: string[] = [];
function limit(kind: "cpu" | "memory", pid: number, files: Record<string, number>) {
  const group = `/sys/fs/cgroup/${kind}/scorch-load-${process.pid}`;
  try {
    if (!existsSync(`/sys/fs/cgroup/${kind}/cgroup.procs`)) return false;
    mkdirSync(group);
    groups.push(group);
    for (const [file, value] of Object.entries(files)) writeFileSync(`${group}/${file}`, String(value));
    writeFileSync(`${group}/cgroup.procs`, String(pid));
    return true;
  } catch {
    return false;
  }
}

/** Starts the server as it is started in production, and limits it as the plan of the host does. */
async function startServer() {
  const root = path.resolve(__dirname, "../..");
  const server = spawn(
    process.execPath,
    ["--expose-gc", "-r", "ts-node/register/transpile-only", path.join(__dirname, "server.ts")],
    {
      cwd: root,
      stdio: ["ignore", "inherit", "inherit", "ipc"],
      env: { ...process.env, TS_NODE_PROJECT: "tsconfig.server.json", LOAD_KIT: String(scene.kit ?? false) }
    }
  );
  // The memory from the start, as what is taken before the limit is not counted; the processor when it has started
  const limited = limit("memory", server.pid!, { "memory.limit_in_bytes": memory * 1024 * 1024 });
  const { port } = await new Promise<{ port: number }>((resolve) => server.once("message", resolve as never));
  const both = limit("cpu", server.pid!, { "cpu.cfs_period_us": 100000, "cpu.cfs_quota_us": cpu * 100000 }) && limited;
  server.once("exit", (code, signal) => {
    if (stopping) return;
    console.info(`\nThe server stopped by itself (${signal ?? code}): out of memory, or a crash.`);
    finish(server, 1);
  });
  return { server, port, limited: both };
}

let stopping = false;
function finish(server: ChildProcess, code: number) {
  stopping = true;
  const end = () => {
    groups.forEach((group) => {
      try {
        rmdirSync(group);
      } catch {
        // It is only left behind
      }
    });
    process.exit(code);
  };
  if (server.exitCode !== null || server.signalCode !== null) return end();
  server.once("exit", end);
  // The server ends by itself when it is let go, so that a profile of it is written (see README.md)
  server.disconnect();
  setTimeout(() => server.kill("SIGKILL"), 10000);
}

const sample = (server: ChildProcess, clean = false) =>
  new Promise<Sample>((resolve) => {
    server.once("message", resolve as never);
    server.send(clean ? "clean" : "take");
  });

const percentile = (values: number[], part: number) =>
  [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * part))] ?? 0;
const mb = (bytes: number) => bytes / 1024 / 1024;

async function main() {
  const { server, port, limited } = await startServer();
  process.once("SIGINT", () => finish(server, 130));
  const url = `ws://127.0.0.1:${port}`;
  const tally = new Tally();
  const rooms: RoomOfBots[] = [];
  /** The bots share this process: when it is late itself, it is not the server that is measured. */
  const own = monitorEventLoopDelay({ resolution: 10 });
  own.enable();

  console.info(`${positionals[0]}: ${scene.about}`);
  console.info(
    limited
      ? `The server has ${cpu} of a processor and ${memory} MB.`
      : "The server is NOT limited: this machine has no control groups (v1) that can be written. Look at the cpu column."
  );
  const COLUMNS = [
    "rooms",
    "kept",
    "clients",
    "cpu %",
    "loop p50",
    "loop p99",
    "loop max",
    "ping p99",
    "tick p99",
    "slow ticks"
  ];
  COLUMNS.push("rss MB", "heap MB", "buffer MB", "msg/s", "MB/s", "shots/s", "back s", "bots p99");
  const row = (cells: string[]) => console.info(cells.map((cell, i) => cell.padStart(COLUMNS[i].length)).join("  "));
  row(COLUMNS);

  const open = async () => {
    const room = new RoomOfBots(url, tally);
    rooms.push(room);
    await room.open(scene.room);
  };
  const fill = async (count: number) => {
    // A few at a time, so that the rooms do not take their turns in step
    while (rooms.length < count) await Promise.all(Array.from({ length: Math.min(5, count - rooms.length) }, open));
  };

  /** Measures for some time, and tells whether it was good enough. */
  const measure = async (time: number, event?: () => Promise<void>) => {
    await sample(server);
    tally.reset();
    own.reset();
    // One player of up to 50 rooms asks every half a second how long the server takes to answer
    const pings = setInterval(() => rooms.slice(-50).forEach((room) => void room.players[0]?.ping()), 500);
    const start = performance.now();
    let back = "-";
    if (event) {
      await pause(2000);
      const cut = performance.now();
      await event();
      back = ((performance.now() - cut) / 1000).toFixed(1);
    }
    await pause(Math.max(0, time - (performance.now() - start)));
    clearInterval(pings);
    const passed = (performance.now() - start) / 1000;
    const { shots, errors, lost } = tally;
    const { metrics, delay, rss, heap, cpu: used } = await sample(server, scene.churn);
    const value = (name: string) => metrics.find((metric) => metric.name === name)?.value ?? 0;
    const late = own.percentile(99) / 1e6 - 10;
    row([
      String(rooms.length),
      String(value("rooms.all")),
      String(value("connections")),
      (used * 100).toFixed(0),
      delay.p50.toFixed(0),
      delay.p99.toFixed(0),
      delay.max.toFixed(0),
      percentile(tally.pings, 0.99).toFixed(0),
      value("tick.p99").toFixed(1),
      String(value("tick.slow")),
      mb(rss).toFixed(0),
      mb(heap).toFixed(0),
      mb(value("buffered.max")).toFixed(1),
      (value("messages.sent") / passed).toFixed(0),
      mb(value("bytes.sent") / passed).toFixed(1),
      (shots / passed).toFixed(1),
      back,
      late.toFixed(0)
    ]);
    if (lost > 0 || Object.keys(errors).length > 0)
      console.info(`  connections lost: ${lost}, errors: ${JSON.stringify(errors)}`);
    if (late > MAX_DELAY / 2)
      console.info("  The bots were late themselves: this step does not tell of the server alone.");
    const problems = [
      ...(delay.p99 > MAX_DELAY ? [`the delay is over ${MAX_DELAY} ms`] : []),
      ...(mb(rss) > MAX_MEMORY * memory ? [`the memory is over ${MAX_MEMORY * 100} %`] : [])
    ];
    return problems;
  };

  if (scene.churn) {
    await fill(steps[0]);
    const end = Date.now() + Number(values.minutes) * 60 * 1000;
    let opened = steps[0];
    while (Date.now() < end) {
      const churning = setInterval(
        () => {
          rooms.shift()?.close();
          opened += 1;
          open().catch(() => undefined);
        },
        1000 / Number(values.churn)
      );
      await measure(Math.min(30000, Math.max(5000, end - Date.now())));
      clearInterval(churning);
    }
    console.info(`${opened} rooms were opened.`);
  } else {
    let good = 0;
    for (const count of steps) {
      await fill(count);
      await pause(3000);
      const problems = await measure(
        seconds * 1000,
        scene.event && (async () => void (await Promise.all(rooms.map((room) => room.reconnectPlayers()))))
      );
      if (problems.length > 0) {
        console.info(`${good} rooms are good enough. With ${count}, ${problems.join(" and ")}.`);
        finish(server, 0);
        return;
      }
      good = count;
    }
    console.info(`${good} rooms are good enough, and that was the last step.`);
  }
  finish(server, 0);
}

void main();
