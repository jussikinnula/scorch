/**
 * Records what a spectator of a game is told, and plays it again, so that this screen and the web game can be
 * looked at in exactly the same moment, as many times as is needed (issue 529):
 *
 *   node godot/record.mjs record game.jsonl abc123 40 [ws://localhost:4101]   (the code of the game, seconds)
 *   node godot/record.mjs play game.jsonl [port] [from second]                (4198; watch any code, e.g. aaaaaa)
 *
 * Each line of a recording is the milliseconds since the start of the field, and the message.
 */
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import process from "node:process";
import { WebSocket, WebSocketServer } from "ws";

const PROTOCOL_VERSION = 54;
const [task, file, ...rest] = process.argv.slice(2);

if (task === "record") {
  const [code, seconds, server = "ws://localhost:4101"] = rest;
  writeFileSync(file, "");
  let start = 0;
  const socket = new WebSocket(`${server}/ws?protocol=${PROTOCOL_VERSION}`);
  socket.on("message", (data) => {
    const message = JSON.parse(String(data));
    if (message.type === "hello") socket.send(JSON.stringify({ type: "watch", token: code }));
    if (message.type === "field" && start === 0) start = Date.now();
    if (message.type !== "hello") appendFileSync(file, `${JSON.stringify([start && Date.now() - start, message])}\n`);
  });
  setTimeout(() => process.exit(0), Number(seconds) * 1000);
} else if (task === "play") {
  const [port = "4198", from = "0"] = rest;
  const lines = readFileSync(file, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  const skipped = Number(from) * 1000;
  const server = createServer((_, response) => response.end("ok"));
  new WebSocketServer({ server, path: "/ws" }).on("connection", (client) => {
    client.send(JSON.stringify({ type: "hello", protocol: PROTOCOL_VERSION }));
    client.on("message", (data) => {
      const { type } = JSON.parse(String(data));
      if (type === "ping") client.send(JSON.stringify({ type: "pong" }));
      if (type !== "watch") return;
      console.info(`A screen watches from ${Date.now()}`);
      lines.forEach(([at, message]) =>
        setTimeout(() => client.send(JSON.stringify(message)), Math.max(0, at - skipped))
      );
    });
  });
  server.listen(Number(port), () => console.info(`Playing ${file} at ws://localhost:${port}`));
} else {
  console.error("Say record or play, see the start of this file");
  process.exit(1);
}
