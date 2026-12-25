import { createInterface } from "node:readline";

import { createHost } from "./host";

// The rules in Node. When the game is gone, also by a crash, its end of the pipe closes and so does this
const host = createHost((message) => process.stdout.write(`${JSON.stringify(message)}\n`));
createInterface({ input: process.stdin })
  .on("line", (line) => host.receive(line))
  .on("close", () => process.exit(0));
