/**
 * Signs programs of the native game for Windows in their place, by the same tool and certificate as the application of
 * the web game (desktop/sign.mjs), which has signed in before this:
 *
 *   node tools/godot/sign-windows.mjs <file>...
 */
import process from "node:process";

import { sign, ssign } from "../../desktop/sign.mjs";

if (!ssign) throw new Error("SSIGN does not tell where the tool is");
const files = process.argv.slice(2);
if (files.length === 0) throw new Error("No files to sign");
// One at a time: they share the session of the tool
for (const path of files) await sign({ path });
