// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import WebSocket from "ws";

import { PROTOCOL_VERSION, RESTART_CLOSE_CODE, socketPath } from "../shared/protocol";
import { Backend, startBackend } from "../test/backend";
import { IncomingMessage } from "http";

import { addressOf, isAllowedOrigin, MAX_MESSAGES_PER_SECOND, parseOrigins } from "./socket";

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
    expect(await response.json()).toEqual({ status: "ok" });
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
});
