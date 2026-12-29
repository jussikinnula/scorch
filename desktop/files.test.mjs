import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { fileOf, isOwn, isSite, ORIGIN, typeOf } from "./files.mjs";

const WEB = resolve("somewhere", "web");

describe("the files of the application", () => {
  it("are those of the build", () => {
    expect(fileOf(`${ORIGIN}/`, WEB)).toBe(join(WEB, "index.html"));
    expect(fileOf(`${ORIGIN}/#/solo`, WEB)).toBe(join(WEB, "index.html"));
    expect(fileOf(`${ORIGIN}/assets/a%20b.js?x=1`, WEB)).toBe(join(WEB, "assets", "a b.js"));
  });

  it("are never outside the folder of the build", () => {
    for (const path of ["..%2fmain.mjs", "assets/..%2f..%2fmain.mjs", "..%5cmain.mjs", "a%00.js", "%"]) {
      const file = fileOf(`${ORIGIN}/${path}`, WEB);
      // A backslash is a part of a name where it does not separate folders
      expect(file === null || file.startsWith(join(WEB, "/")), path).toBe(true);
    }
    expect(fileOf(`${ORIGIN}/..%2fmain.mjs`, WEB)).toBeNull();
    expect(fileOf("scorch://other/index.html", WEB)).toBeNull();
    expect(fileOf("file:///etc/passwd", WEB)).toBeNull();
  });

  it("have the types a browser needs", () => {
    expect(typeOf("a/index-1.2.js")).toBe("text/javascript");
    expect(typeOf("assets/hero-720.h264.mp4")).toBe("video/mp4");
    expect(typeOf("a/font.woff2")).toBe("font/woff2");
    expect(typeOf("a/what.ever")).toBe("application/octet-stream");
  });

  it("are the only thing the window shows: a site opens in the browser, and nothing else opens at all", () => {
    expect(isOwn(`${ORIGIN}/#/solo`)).toBe(true);
    expect(isOwn("https://scorch.mobile/")).toBe(false);
    expect(isSite("https://scorch.mobile/")).toBe(true);
    for (const address of ["file:///c:/windows/notepad.exe", "ms-settings:", "javascript:1", "", ORIGIN])
      expect(isSite(address), address).toBe(false);
  });

  it("have an address that the backend allows", () => {
    const allowed = /key: ALLOWED_ORIGINS\s+value: (.*)/.exec(readFileSync("render.yaml", "utf8"))[1].trim().split(",");
    expect(allowed).toContain(ORIGIN);
  });
});
