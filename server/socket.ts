import { IncomingMessage, Server } from "http";
import { isIPv6 } from "net";
import { WebSocket, WebSocketServer } from "ws";

import { realClock } from "../shared/clock";
import {
  isClientMessage,
  PROTOCOL_PARAMETER,
  PROTOCOL_VERSION,
  RESTART_CLOSE_CODE,
  RoomState,
  ServerMessage,
  SHOTS_INTERVAL,
  SOCKET_PATH
} from "../shared/protocol";
import Metrics, { Metric, timedClock } from "./metrics";
import Recent from "./recent";
import Rooms, { RoomsOptions } from "./rooms";

/** The largest message a client can send, in bytes. The messages of the API are small. */
export const MAX_MESSAGE_SIZE = 1024;
/** How often it is checked that the clients are still there, in milliseconds. */
export const HEARTBEAT_INTERVAL = 30000;
/** How many messages a client can send in a second. The rest are dropped. */
export const MAX_MESSAGES_PER_SECOND = 40;

/**
 * How many connections one address can have at a time. A whole hotseat game is behind one address
 * (a screen and ten phones), and so are the pages its players have left open, so this is generous.
 */
export const MAX_CONNECTIONS_PER_ADDRESS = 60;
/** How many connections one address can open in a minute: all it can have at a time, and each of them once again. */
export const MAX_NEW_CONNECTIONS_PER_ADDRESS = 120;
/** How many connections there can be in all. A guess, until it is measured what the server can take (#579). */
export const MAX_CONNECTIONS = 2000;

/**
 * How many times a client can misbehave in a minute before it is disconnected. Each message that is not of the
 * API is one time, and so is each second in which it sends too many. The game itself does neither.
 */
export const MAX_OFFENCES = 10;
/** How many clients of an address can be disconnected for that before no more are let in, and for how long. */
export const MAX_OFFENDERS_PER_ADDRESS = 3;
export const OFFENDERS_PERIOD = 5 * 60 * 1000;
/** The code a client that misbehaves is disconnected with: "Policy Violation" of RFC 6455. */
export const OFFENCE_CLOSE_CODE = 1008;

/**
 * How long a client that is not in a room can be silent before it is disconnected, in milliseconds. A page of the
 * game is never this silent, whatever it shows: it sends a ping every 25 seconds, and every minute in the
 * background. A page that the browser has frozen connects again when it wakes up.
 */
export const IDLE_TIME = 5 * 60 * 1000;

const MINUTE = 60 * 1000;

export interface SocketOptions {
  /** The origins that may connect, e.g. https://scorch.mobile. Any origin may connect if none are given. */
  allowedOrigins?: string[];
  heartbeatInterval?: number;
  /**
   * Whether the server is behind a proxy that tells the address of the client in the header
   * CF-Connecting-IP or X-Forwarded-For, as it is in Render. Without it they are not believed: anyone could write them.
   */
  trustProxy?: boolean;
  maxConnectionsPerAddress?: number;
  maxNewConnectionsPerAddress?: number;
  maxConnections?: number;
  /** How long a client that is not in a room can be silent, in milliseconds. */
  idleTime?: number;
  /** Where the numbers of the server are counted. */
  metrics?: Metrics;
  /** The timing and the limits of the rooms, see Rooms. */
  rooms?: RoomsOptions<WebSocket>;
}

/** The origins of a comma separated list, e.g. of the environment variable ALLOWED_ORIGINS. */
export function parseOrigins(list: string | undefined) {
  return (list ?? "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);
}

export function isAllowedOrigin(origin: string | undefined, allowedOrigins: string[]) {
  return allowedOrigins.length === 0 || (origin !== undefined && allowedOrigins.includes(origin));
}

/**
 * The address by which a client is counted: that of IPv4 as it is, and of IPv6 only the network (/64), as one
 * who has any address of it has them all.
 */
function countedAddress(address: string) {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return mapped[1];
  if (!isIPv6(address)) return address;
  const [start, end] = address.split("%")[0].split("::");
  const groups = start ? start.split(":") : [];
  if (end !== undefined) {
    const last = end ? end.split(":") : [];
    // An IPv4 address at the end takes the place of two groups
    const length = last.length + (end.includes(".") ? 1 : 0);
    groups.push(...Array<string>(Math.max(0, 8 - groups.length - length)).fill("0"), ...last);
  }
  const network = groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16));
  return `${network.join(":")}::/64`;
}

/**
 * The address a client connected from. Behind a trusted proxy it is what the proxy tells: Render has
 * Cloudflare in front of it, which writes the address in the header CF-Connecting-IP over whatever the client
 * wrote there itself.
 *
 * Without that header it is the first address of X-Forwarded-For. A client can write that one itself, as
 * the proxies only add to its end, so then the limits by address stop only accidents and casual misuse.
 * The last address is not used instead: it can be that of a proxy, and everyone would share its limits.
 */
export function addressOf(request: IncomingMessage, trustProxy: boolean) {
  const header = (name: string) => (trustProxy ? String(request.headers[name] ?? "") : "");
  const told = header("cf-connecting-ip").trim() || header("x-forwarded-for").split(",")[0].trim();
  return countedAddress(told || request.socket.remoteAddress || "unknown");
}

/** How much the server is in use now, for the health check: only numbers, as anyone can read them. */
export interface Stats {
  /** All the connections, also the pages that are in no game. */
  clients: number;
  /** The players who are connected, in the lobbies too. */
  players: number;
  /** The games that are being played by somebody who is connected, the shop between the rounds included. */
  games: number;
}

/** The errors that tell a client that it is not in its room any more, when they are not an answer to what it asked. */
const OUT_OF_ROOM: readonly string[] = ["no-room", "no-session", "left-out", "replaced"];

const MODES = ["hotseat", "online"] as const;
const PHASES = ["lobby", "playing", "shop", "finished"] as const;

/**
 * Closes the connection of every client with RESTART_CLOSE_CODE, before the server is stopped to be
 * updated. The rooms cannot be kept: they are in the memory of the server alone. A client that is told
 * why can say that the game was lost to an update rather than only that it has ended.
 */
export function closeForRestart(sockets: WebSocketServer) {
  sockets.clients.forEach((client) => client.close(RESTART_CLOSE_CODE, "The server is being updated"));
}

/**
 * The WebSocket API. The messages are described in shared/protocol.ts and docs/PROTOCOL.md.
 *
 * The server greets a new client with "hello" and answers a "ping" with a "pong". The messages
 * about the rooms are handled by Rooms. What is refused is answered with an "error". A client that
 * speaks another version of the API than the server gets only the greeting and the pongs, and
 * "wrong-version" for everything else it sends.
 */
export function createSocketServer(server: Server, options: SocketOptions = {}) {
  const {
    allowedOrigins = [],
    heartbeatInterval = HEARTBEAT_INTERVAL,
    trustProxy = false,
    maxConnectionsPerAddress = MAX_CONNECTIONS_PER_ADDRESS,
    maxNewConnectionsPerAddress = MAX_NEW_CONNECTIONS_PER_ADDRESS,
    maxConnections = MAX_CONNECTIONS,
    idleTime = IDLE_TIME,
    metrics = new Metrics()
  } = options;
  /** The address of each client, and how many clients each address has. */
  const addresses = new WeakMap<WebSocket, string>();
  const connections = new Map<string, number>();
  /** The connections each address has opened, the offences of each client, and the clients disconnected for them. */
  const opened = new Recent<string>(MINUTE);
  const offences = new Recent<WebSocket>(MINUTE);
  const offenders = new Recent<string>(OFFENDERS_PERIOD);
  /** When each client last sent something. */
  const heard = new WeakMap<WebSocket, number>();
  /**
   * The state of the room that each client is in, as it was last told, and what the client is there. Read from
   * what the rooms send, as they are the rules of the game and know nothing of silent clients or metrics.
   */
  const states = new WeakMap<WebSocket, RoomState>();
  const roles = new WeakMap<WebSocket, "screen" | "player" | "spectator">();
  const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_SIZE });
  const alive = new WeakSet<WebSocket>();
  /** When each client was last sent a ping of the heartbeat. */
  const pinged = new WeakMap<WebSocket, number>();
  const send = (client: WebSocket, message: ServerMessage) => {
    if (message.type === "room") states.set(client, message.state);
    else if (message.type === "created") roles.set(client, "screen");
    else if (message.type === "joined") roles.set(client, "player");
    else if (message.type === "watching") roles.set(client, "spectator");
    else if (message.type === "error") {
      metrics.count("errors", 1, message.code);
      if (message.re === undefined && OUT_OF_ROOM.includes(message.code)) states.delete(client);
    }
    if (client.readyState !== WebSocket.OPEN) return;
    const text = JSON.stringify(message);
    client.send(text);
    metrics.count("messages.sent");
    metrics.count("bytes.sent", Buffer.byteLength(text));
    // What a slow connection has not taken yet waits in the memory of the server
    metrics.high("buffered.max", client.bufferedAmount);
  };
  const rooms = new Rooms<WebSocket>(send, (client) => client.close(), {
    addressOf: (client) => addresses.get(client),
    ...options.rooms,
    clock: timedClock(options.rooms?.clock ?? realClock, (ms) => {
      metrics.time("tick", ms);
      if (ms > SHOTS_INTERVAL) metrics.count("tick.slow");
    })
  });

  /** Who are connected now, and the rooms that somebody is connected to, once each. */
  const present = () => {
    const clients = [...sockets.clients].filter((client) => states.has(client));
    const inRole = (role: string) => clients.filter((client) => roles.get(client) === role).length;
    const visible = new Map(clients.map((client) => [states.get(client)!.room, states.get(client)!]));
    return { players: inRole("player"), spectators: inRole("spectator"), visible: [...visible.values()] };
  };

  metrics.observe(() => {
    const gauge = (name: string, value: number, attributes?: Record<string, string>): Metric => ({
      name,
      kind: "gauge",
      value,
      ...(attributes && { attributes })
    });
    const { players, spectators, visible } = present();
    return [
      gauge("connections", sockets.clients.size),
      gauge("players", players),
      gauge("spectators", spectators),
      // All the rooms, also those that everyone is away from
      gauge("rooms.all", rooms.size),
      ...MODES.flatMap((mode) =>
        PHASES.map((phase) =>
          gauge("rooms", visible.filter((room) => room.mode === mode && room.phase === phase).length, {
            mode,
            phase
          })
        )
      )
    ];
  });
  /** When a client started its current second of sending, and how many messages it has sent in it. */
  const rates = new WeakMap<WebSocket, { start: number; count: number }>();

  /** Counts an offence of a client, and disconnects it when it has too many of them. */
  const offend = (client: WebSocket) => {
    offences.add(client);
    if (offences.count(client) < MAX_OFFENCES) return;
    const address = addresses.get(client);
    if (address !== undefined) offenders.add(address);
    metrics.count("disconnected", 1, "offence");
    client.close(OFFENCE_CLOSE_CODE, "Too many messages, or not of the game");
  };

  /** Whether a client has sent too many messages within a second. It is told so once. */
  const isFlooding = (client: WebSocket) => {
    const now = Date.now();
    let rate = rates.get(client);
    if (!rate || now - rate.start >= 1000) {
      rate = { start: now, count: 0 };
      rates.set(client, rate);
    }
    rate.count += 1;
    if (rate.count === MAX_MESSAGES_PER_SECOND + 1) {
      send(client, { type: "error", code: "rate-limited" });
      offend(client);
    }
    return rate.count > MAX_MESSAGES_PER_SECOND;
  };

  server.on("upgrade", (request: IncomingMessage, socket, head) => {
    const refuse = (status: string, reason: string) => {
      metrics.count("refused", 1, reason);
      // The client may be gone already, which would otherwise be an error that nobody handles
      socket.on("error", () => undefined);
      socket.write(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
      socket.destroy();
    };
    // What a client asks for need not be an address at all, e.g. "//"
    const pathname = URL.parse(request.url ?? "/", "http://localhost")?.pathname;
    if (pathname !== SOCKET_PATH || !isAllowedOrigin(request.headers.origin, allowedOrigins)) {
      refuse("403 Forbidden", "origin-or-path");
      return;
    }
    const address = addressOf(request, trustProxy);
    const tooMany =
      (connections.get(address) ?? 0) >= maxConnectionsPerAddress
        ? "address-connections"
        : opened.count(address) >= maxNewConnectionsPerAddress
          ? "address-new-connections"
          : offenders.count(address) >= MAX_OFFENDERS_PER_ADDRESS
            ? "address-offenders"
            : undefined;
    if (tooMany) {
      refuse("429 Too Many Requests", tooMany);
      return;
    }
    if (sockets.clients.size >= maxConnections) {
      refuse("503 Service Unavailable", "full");
      return;
    }
    sockets.handleUpgrade(request, socket, head, (client) => sockets.emit("connection", client, request));
  });

  sockets.on("connection", (client: WebSocket, request: IncomingMessage) => {
    // A client tells the version of the API it speaks in the address. One that speaks another version
    // than the server, or does not tell, is greeted, so that it learns the version of the server,
    // but nothing it asks for is done.
    const { searchParams } = new URL(request.url ?? "/", "http://localhost");
    const sameVersion = searchParams.get(PROTOCOL_PARAMETER) === String(PROTOCOL_VERSION);

    const address = addressOf(request, trustProxy);
    addresses.set(client, address);
    connections.set(address, (connections.get(address) ?? 0) + 1);
    opened.add(address);
    heard.set(client, Date.now());

    alive.add(client);
    client.on("pong", () => {
      alive.add(client);
      const at = pinged.get(client);
      if (at !== undefined) metrics.time("ping", performance.now() - at);
      pinged.delete(client);
    });
    client.on("error", () => client.terminate());
    client.on("close", () => {
      const left = (connections.get(address) ?? 1) - 1;
      if (left > 0) connections.set(address, left);
      else connections.delete(address);
      offences.forget(client);
      rooms.disconnect(client);
    });
    client.on("message", (data) => {
      // One that is being disconnected may still send, until it has answered
      if (client.readyState !== WebSocket.OPEN) return;
      heard.set(client, Date.now());
      metrics.count("messages.received");
      metrics.count("bytes.received", (data as Buffer).length);
      if (isFlooding(client)) return;

      let message: unknown;
      try {
        message = JSON.parse(String(data));
      } catch {
        message = undefined;
      }
      const valid = isClientMessage(message) ? message : undefined;

      // The version is checked before the message: the messages of another version can be different, and a
      // client of one should learn that it is out of date rather than that its message is wrong. A ping is
      // the same in every version, and is answered so that the client keeps its connection.
      if (!sameVersion) {
        if (valid?.type === "ping") send(client, { type: "pong" });
        // A message that is not one of this version has no type to tell back
        else send(client, { type: "error", code: "wrong-version", ...(valid && { re: valid.type }) });
        return;
      }

      if (!valid) {
        send(client, { type: "error", code: "bad-message" });
        offend(client);
        return;
      }
      if (valid.type === "leave") states.delete(client);
      if (valid.type === "ping") send(client, { type: "pong" });
      // What the rooms do not handle, the client in its role or in its phase may not do
      else if (!rooms.handle(client, valid)) send(client, { type: "error", code: "not-allowed", re: valid.type });
    });
    send(client, { type: "hello", protocol: PROTOCOL_VERSION });
  });

  // A client that has gone without closing the connection is noticed when it does not answer a ping
  const heartbeat = setInterval(() => {
    opened.prune();
    offenders.prune();
    sockets.clients.forEach((client) => {
      if (!alive.has(client)) {
        metrics.count("disconnected", 1, "lost");
        client.terminate();
        return;
      }
      if (!states.has(client) && Date.now() - (heard.get(client) ?? 0) > idleTime) {
        metrics.count("disconnected", 1, "idle");
        client.close(1000, "Nothing was heard of the client");
        return;
      }
      alive.delete(client);
      pinged.set(client, performance.now());
      client.ping();
    });
  }, heartbeatInterval);

  sockets.on("close", () => {
    clearInterval(heartbeat);
    rooms.shutdown();
  });
  server.on("close", () => sockets.close());

  const stats = (): Stats => {
    const { players, visible } = present();
    const games = visible.filter((room) => room.phase === "playing" || room.phase === "shop").length;
    return { clients: sockets.clients.size, players, games };
  };

  return { sockets, stats };
}
