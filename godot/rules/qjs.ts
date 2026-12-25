import "./qjsGlobals";

import * as os from "qjs:os";
import * as std from "qjs:std";

import { createHost } from "./host";

// The rules in QuickJS-ng, a runtime of 2 MB. As in node.ts, the program ends when the pipe of the game closes
const host = createHost((message) => {
  std.out.puts(`${JSON.stringify(message)}\n`);
  std.out.flush();
});
const reader = new os.Worker("./qjsRead.mjs");
reader.onmessage = ({ data }) => {
  if (typeof data === "string") host.receive(data);
  else std.exit(0);
};
