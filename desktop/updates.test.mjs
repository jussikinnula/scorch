import { EventEmitter } from "node:events";

import { describe, expect, it, vi } from "vitest";

import { createUpdates } from "./updates.mjs";

function setUp(checkForUpdates = async () => null) {
  const updater = Object.assign(new EventEmitter(), {
    checkForUpdates: vi.fn(checkForUpdates),
    quitAndInstall: vi.fn()
  });
  const told = [];
  return { updater, told, updates: createUpdates(updater, (state) => told.push(state)) };
}

describe("the updates of the application", () => {
  it("are downloaded, and installed only when asked", async () => {
    const { updater, told, updates } = setUp();
    await updates.check();
    updater.emit("checking-for-update");
    updater.emit("update-available", { version: "1.2.0" });
    updates.restart();
    updater.emit("download-progress", { percent: 40 });
    updater.emit("update-downloaded", { version: "1.2.0" });
    expect(told).toEqual([
      { status: "checking" },
      { status: "downloading", percent: 0 },
      { status: "downloading", percent: 40 },
      { status: "ready", version: "1.2.0" }
    ]);
    expect(updater.quitAndInstall).not.toHaveBeenCalled();
    updates.restart();
    expect(updater.quitAndInstall).toHaveBeenCalledOnce();
  });

  it("are not looked for again while one is on its way or ready", async () => {
    const { updater, updates } = setUp();
    updater.emit("update-available", { version: "1.2.0" });
    await updates.check();
    updater.emit("update-downloaded", { version: "1.2.0" });
    await updates.check();
    expect(updater.checkForUpdates).not.toHaveBeenCalled();
    updater.emit("error", new Error("late"));
    expect(updates.state()).toEqual({ status: "ready", version: "1.2.0" });
  });

  it("may fail without a harm, and are looked for again", async () => {
    const { updater, updates } = setUp(async () => {
      throw new Error("no network");
    });
    await updates.check();
    expect(updates.state()).toEqual({ status: "failed" });
    await updates.check();
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(2);

    // The download fails after the look succeeded
    const later = setUp(async () => ({ downloadPromise: Promise.reject(new Error("cut")) }));
    await later.updates.check();
    expect(later.updates.state()).toEqual({ status: "failed" });
  });
});
