// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import WebSocket from "ws";

import { PROTOCOL_VERSION, RESTART_CLOSE_CODE, socketPath } from "../shared/protocol";
import { Backend, startBackend } from "../test/backend";
import { IncomingMessage } from "http";
import { createConnection } from "net";

import {
  addressOf,
  isAllowedOrigin,
  MAX_MESSAGES_PER_SECOND,
  MAX_OFFENCES,
  MAX_OFFENDERS_PER_ADDRESS,
  OFFENCE_CLOSE_CODE,
  parseOrigins
} from "./socket";

describe("parseOrigins", () => {
  it("splits a comma separated list", () => {
    expect(parseOrigins("https://example.org/, http://localhost:4100")).toEqual([
      "https://example.org",
      "http://localhost:4100"
    ]);
  });

  it("is empty when nothing is given", () => {
    expect(parseOrigins(undefined)).toEqual([]);
    expect(parseOrigins(" ")).toEqual([]);
  });
});

describe("isAllowedOrigin", () => {
  it("allows everything when no origins are listed", () => {
    expect(isAllowedOrigin("https://anything.example", [])).toBe(true);
    expect(isAllowedOrigin(undefined, [])).toBe(true);
  });

  it("allows only the listed origins", () => {
    expect(isAllowedOrigin("https://example.org", ["https://example.org"])).toBe(true);
    expect(isAllowedOrigin("https://evil.example", ["https://example.org"])).toBe(false);
    expect(isAllowedOrigin(undefined, ["https://example.org"])).toBe(false);
  });
});

describe("addressOf", () => {
  const request = (forwarded?: string) =>
    ({
      headers: forwarded === undefined ? {} : { "x-forwarded-for": forwarded },
      socket: { remoteAddress: "10.0.0.7" }
    }) as unknown as IncomingMessage;

  it("is the address of the connection, whatever a header says, when there is no proxy to trust", () => {
    expect(addressOf(request(), false)).toBe("10.0.0.7");
    expect(addressOf(request("203.0.113.9"), false)).toBe("10.0.0.7");
  });

  it("is the first address a trusted proxy tells, and that of the connection when it tells none", () => {
    expect(addressOf(request("203.0.113.9, 198.51.100.2"), true)).toBe("203.0.113.9");
    expect(addressOf(request("203.0.113.9"), true)).toBe("203.0.113.9");
    expect(addressOf(request(), true)).toBe("10.0.0.7");
    expect(addressOf(request(""), true)).toBe("10.0.0.7");
  });

  it("is what Cloudflare tells, whatever the client has written in X-Forwarded-For", () => {
    const made = (forwarded: string) =>
      ({
        headers: { "x-forwarded-for": forwarded, "cf-connecting-ip": "203.0.113.9" },
        socket: { remoteAddress: "10.0.0.7" }
      }) as unknown as IncomingMessage;
    expect(addressOf(made("1.2.3.4, 203.0.113.9"), true)).toBe("203.0.113.9");
    expect(addressOf(made("5.6.7.8, 203.0.113.9"), true)).toBe("203.0.113.9");
    expect(addressOf(made("1.2.3.4"), false)).toBe("10.0.0.7");
  });

  it("is the same for all the addresses of an IPv6 network", () => {
    const address = (told: string) => addressOf(request(told), true);
    expect(address("2001:db8:1:2:aaaa::1")).toBe("2001:db8:1:2::/64");
    expect(address("2001:0db8:0001:0002:0:0:0:9")).toBe("2001:db8:1:2::/64");
    expect(address("2001:db8:1:3::1")).toBe("2001:db8:1:3::/64");
    expect(address("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(address("::1")).toBe("0:0:0:0::/64");
    expect(address("::ffff:203.0.113.9")).toBe("203.0.113.9");
  });
});

describe("the WebSocket API", () => {
  const ORIGIN = "https://example.org";
  let backend: Backend | null = null;

  afterEach(async () => {
    await backend?.stop();
    backend = null;
  });

  /** Connects, sends the given messages after the greeting and collects the given number of answers. */
  const talk = (path: string, origin: string, answers: number, send: string[] = []) =>
    new Promise<unknown[]>((resolve, reject) => {
      const received: unknown[] = [];
      const socket = new WebSocket(`${backend!.url.replace("http", "ws")}${path}`, { origin });
      socket.on("error", reject);
      socket.on("message", (data) => {
        received.push(JSON.parse(String(data)));
        if (received.length === 1) send.forEach((message) => socket.send(message));
        if (received.length === answers) {
          socket.close();
          resolve(received);
        }
      });
    });

  /**
   * Waits until the backend has the given number of clients. A client that closes its socket is gone for the
   * backend only some round trips later, and under load a new client can come before that. The backend drops a
   * client in the same event in which the rooms are told it has gone, so after this they know it too.
   */
  const connected = async (clients: number) => {
    while (backend!.connections() !== clients) await new Promise((resolve) => setTimeout(resolve, 5));
  };

  it("answers the health check", async () => {
    backend = await startBackend();
    const response = await fetch(`${backend.url}/health`);
    expect(await response.json()).toEqual({ status: "ok", clients: 0, players: 0, games: 0 });
  });

  it("greets a client and answers a ping", async () => {
    backend = await startBackend({ allowedOrigins: [ORIGIN] });
    expect(await talk(socketPath(), ORIGIN, 2, ['{"type":"ping"}'])).toEqual([
      { type: "hello", protocol: PROTOCOL_VERSION },
      { type: "pong" }
    ]);
  });

  it("refuses what is not a message of the API", async () => {
    backend = await startBackend();
    const messages = await talk(socketPath(), ORIGIN, 4, ["not json", "null", '{"type":"nonsense"}']);
    expect(messages.slice(1)).toEqual(Array(3).fill({ type: "error", code: "bad-message" }));
  });

  it("refuses the messages of the game from a client that is not in one", async () => {
    backend = await startBackend();
    const messages = await talk(socketPath(), ORIGIN, 3, [
      '{"type":"aim","angle":45}',
      '{"type":"say","text":"Hello"}'
    ]);
    expect(messages.slice(1)).toEqual([
      { type: "error", code: "not-allowed", re: "aim" },
      { type: "error", code: "not-allowed", re: "say" }
    ]);
  });

  it("creates a room for a screen and lets a controller join it", async () => {
    backend = await startBackend();
    const screen = await talk(socketPath(), ORIGIN, 4, ['{"type":"create","mode":"hotseat"}']);
    expect(screen.map((message) => (message as { type: string }).type)).toEqual(["hello", "created", "room", "token"]);

    // The screen has gone, but its room and the token are still there
    await connected(0);
    const { token } = screen[3] as { token: string };
    const controller = await talk(socketPath(), ORIGIN, 3, [JSON.stringify({ type: "join", token, name: "Ann" })]);
    expect(controller[1]).toMatchObject({ type: "joined", id: 0 });
    expect(controller[2]).toMatchObject({
      type: "room",
      state: { phase: "lobby", screen: false, players: [{ id: 0, name: "Ann", connected: true }] }
    });
  });

  it("drops the messages of a client that sends too many", async () => {
    backend = await startBackend();
    const pings = Array(MAX_MESSAGES_PER_SECOND + 20).fill('{"type":"ping"}');
    const messages = await talk(socketPath(), ORIGIN, MAX_MESSAGES_PER_SECOND + 2, pings);
    expect(messages.filter((message) => (message as { type: string }).type === "pong").length).toBeLessThanOrEqual(
      MAX_MESSAGES_PER_SECOND
    );
    expect(messages).toContainEqual({ type: "error", code: "rate-limited" });
  });

  it("does nothing a client of another version asks for, but tells its own version", async () => {
    backend = await startBackend();
    const create = '{"type":"create","mode":"hotseat"}';
    for (const path of ["/ws", "/ws?protocol=0", `/ws?protocol=${PROTOCOL_VERSION + 1}`, "/ws?protocol=x"]) {
      expect(await talk(path, ORIGIN, 3, [create, '{"type":"ping"}']), path).toEqual([
        { type: "hello", protocol: PROTOCOL_VERSION },
        { type: "error", code: "wrong-version", re: "create" },
        { type: "pong" }
      ]);
    }
  });

  it("tells a client of another version that it is out of date even when its messages are not of this version", async () => {
    backend = await startBackend();
    // A message that a newer version may have, a message whose fields have changed, and what is not JSON
    const messages = ['{"type":"somethingNew"}', '{"type":"create","mode":"elsewhere"}', "not json"];
    expect(await talk(`/ws?protocol=${PROTOCOL_VERSION + 1}`, ORIGIN, 4, messages)).toEqual([
      { type: "hello", protocol: PROTOCOL_VERSION },
      ...Array(3).fill({ type: "error", code: "wrong-version" })
    ]);
  });

  it("tells the clients that it is being updated when it is stopped for that", async () => {
    backend = await startBackend();
    const socket = new WebSocket(`${backend.url.replace("http", "ws")}${socketPath()}`, { origin: ORIGIN });
    await new Promise((resolve) => socket.once("message", resolve));
    const closed = new Promise<[number, string]>((resolve) =>
      socket.once("close", (code, reason) => resolve([code, String(reason)]))
    );
    await backend.restart();
    expect(await closed).toEqual([RESTART_CLOSE_CODE, "The server is being updated"]);
  });

  it("refuses other origins and other paths", async () => {
    backend = await startBackend({ allowedOrigins: [ORIGIN] });
    await expect(talk(socketPath(), "https://evil.example", 1)).rejects.toThrow("403");
    await expect(talk("/other", ORIGIN, 1)).rejects.toThrow("403");
  });

  it("refuses an address that is not one, and stays up", async () => {
    backend = await startBackend();
    const answer = await new Promise<string>((resolve) => {
      const socket = createConnection(backend!.port, "127.0.0.1", () =>
        socket.write(
          "GET // HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n" +
            "Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n"
        )
      );
      socket.once("data", (data) => resolve(String(data)));
    });
    expect(answer).toContain("403");
    expect((await fetch(`${backend.url}/health`)).status).toBe(200);
  });

  it("takes only so many connections from one address", async () => {
    backend = await startBackend({ maxConnectionsPerAddress: 2 });
    const address = `${backend.url.replace("http", "ws")}${socketPath()}`;
    const open = (url: string) =>
      new Promise<WebSocket | null>((resolve) => {
        const socket = new WebSocket(url);
        socket.once("open", () => resolve(socket));
        socket.once("error", () => resolve(null));
      });
    const first = await open(address);
    const second = await open(address);
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(await open(address)).toBeNull();

    // When one goes, another fits
    first!.close();
    await connected(1);
    const again = await open(address);
    expect(again).not.toBeNull();
    second!.close();
    again!.close();
  });

  /** Opens a connection, or tells the status with which it was refused. */
  const connect = (path = socketPath()) =>
    new Promise<WebSocket | number>((resolve) => {
      const socket = new WebSocket(`${backend!.url.replace("http", "ws")}${path}`);
      socket.on("error", () => undefined);
      socket.once("message", () => resolve(socket));
      socket.once("unexpected-response", (_, response) => resolve(response.statusCode ?? 0));
    });
  const open = async (path?: string) => {
    const socket = await connect(path);
    if (typeof socket === "number") throw new Error(`Refused with ${socket}`);
    return socket;
  };
  const closing = (socket: WebSocket) => new Promise<number>((resolve) => socket.once("close", resolve));

  it("takes only so many new connections from one address in a minute", async () => {
    backend = await startBackend({ maxNewConnectionsPerAddress: 2 });
    for (let i = 0; i < 2; i++) (await open()).close();
    await connected(0);
    expect(await connect()).toBe(429);
  });

  it("takes only so many connections in all", async () => {
    backend = await startBackend({ maxConnections: 1 });
    const first = await open();
    expect(await connect()).toBe(503);
    first.close();
    await connected(0);
    await open();
  });

  it("disconnects a client that keeps sending what is not of the API, and then lets no more in from its address", async () => {
    backend = await startBackend();
    const good = await open();
    for (let i = 0; i < MAX_OFFENDERS_PER_ADDRESS; i++) {
      const socket = await open();
      const closed = closing(socket);
      for (let j = 0; j < MAX_OFFENCES; j++) socket.send("nonsense");
      expect(await closed).toBe(OFFENCE_CLOSE_CODE);
    }
    expect(await connect()).toBe(429);
    // Those who are there already, e.g. the others of the same house, play on
    expect(good.readyState).toBe(WebSocket.OPEN);
  });

  it("does not disconnect a client for a few wrong messages, nor one of another version for any", async () => {
    backend = await startBackend();
    const answered = async (socket: WebSocket, times: number) => {
      let answers = 0;
      const all = new Promise<void>((resolve) =>
        socket.on("message", () => {
          answers += 1;
          if (answers === times) resolve();
        })
      );
      for (let i = 0; i < times; i++) socket.send("nonsense");
      await all;
      expect(socket.readyState).toBe(WebSocket.OPEN);
    };
    await answered(await open(), MAX_OFFENCES - 1);
    await answered(await open("/ws?protocol=0"), MAX_OFFENCES + 5);
  });

  it("disconnects a client that goes on sending too many messages", async () => {
    backend = await startBackend();
    const socket = await open();
    const closed = closing(socket);
    let time = Date.now();
    const now = vi.spyOn(Date, "now").mockImplementation(() => time);
    try {
      for (let second = 0; second < MAX_OFFENCES; second++) {
        const told = new Promise((resolve) =>
          socket.on("message", (data) => String(data).includes("rate-limited") && resolve(null))
        );
        for (let i = 0; i <= MAX_MESSAGES_PER_SECOND; i++) socket.send('{"type":"ping"}');
        await told;
        time += 1000;
      }
      expect(await closed).toBe(OFFENCE_CLOSE_CODE);
    } finally {
      now.mockRestore();
    }
  });

  it("disconnects a client that is silent, but not one that pings or is in a room", async () => {
    backend = await startBackend({ heartbeatInterval: 50, idleTime: 400 });
    const silent = await open();
    const pinging = await open();
    const screen = await open();
    screen.send('{"type":"create","mode":"hotseat"}');
    const pings = setInterval(() => pinging.send('{"type":"ping"}'), 50);
    await closing(silent);
    // Longer than a silent client is given
    await new Promise((resolve) => setTimeout(resolve, 600));
    clearInterval(pings);
    expect(pinging.readyState).toBe(WebSocket.OPEN);
    expect(screen.readyState).toBe(WebSocket.OPEN);
    // One that has left its room is not in one any more
    const closed = closing(screen);
    screen.send('{"type":"leave"}');
    await closed;
  });
});
