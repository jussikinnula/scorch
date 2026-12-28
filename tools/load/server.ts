// The backend of the load test: the real one, with the limits out of the way, as all the bots come from one address.
// run.ts starts it as a process of its own and asks it for its numbers.
import { AddressInfo } from "net";
import { monitorEventLoopDelay } from "perf_hooks";

import { createApp } from "../../server/app";
import Metrics, { Metric } from "../../server/metrics";

export interface Sample {
  metrics: Metric[];
  /** The delay of the event loop, in milliseconds. */
  delay: { p50: number; p99: number; max: number };
  /** In bytes. */
  rss: number;
  heap: number;
  /** How much of one processor was used since the last sample: 1 is all of it. */
  cpu: number;
}

const RESOLUTION = 10;
const NO_LIMIT = 1000000;

const metrics = new Metrics();
const { server } = createApp({
  metrics,
  maxConnections: NO_LIMIT,
  maxConnectionsPerAddress: NO_LIMIT,
  maxNewConnectionsPerAddress: NO_LIMIT,
  rooms: {
    maxRooms: NO_LIMIT,
    maxOnlineRooms: NO_LIMIT,
    maxRoomsPerAddress: NO_LIMIT,
    maxOnlineRoomsPerAddress: NO_LIMIT,
    // Everyone has the large weapons from the start, as late in a long game
    kit: process.env.LOAD_KIT === "true"
  }
});

const delay = monitorEventLoopDelay({ resolution: RESOLUTION });
delay.enable();
let usage = process.cpuUsage();
let since = performance.now();

process.on("message", (what) => {
  // What is left after this is really held: without it the memory grows as long as there is room for it
  if (what === "clean") global.gc?.();
  // The histogram has the time between two looks, in nanoseconds, of which the resolution is not a delay
  const ms = (ns: number) => Math.max(0, ns / 1e6 - RESOLUTION);
  const used = process.cpuUsage(usage);
  const now = performance.now();
  const { rss, heapUsed } = process.memoryUsage();
  const sample: Sample = {
    metrics: metrics.take(),
    delay: { p50: ms(delay.percentile(50)), p99: ms(delay.percentile(99)), max: ms(delay.max) },
    rss,
    heap: heapUsed,
    cpu: (used.user + used.system) / 1000 / (now - since)
  };
  delay.reset();
  usage = process.cpuUsage();
  since = now;
  process.send!(sample);
});
// When the test ends, however it ends, so does the server
process.on("disconnect", () => process.exit(0));

server.listen(0, "127.0.0.1", () => process.send!({ port: (server.address() as AddressInfo).port }));
