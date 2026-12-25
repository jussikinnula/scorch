import * as os from "qjs:os";
import * as std from "qjs:std";

// Waits for the lines of the game in a thread of its own, as QuickJS cannot do it beside its timers on every system
const { parent } = os.Worker;
for (let line = std.in.getline(); line !== null; line = std.in.getline()) parent.postMessage(line);
parent.postMessage(null);
