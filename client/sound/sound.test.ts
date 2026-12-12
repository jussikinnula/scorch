import { afterEach, describe, expect, it, vi } from "vitest";

// Loaded once before the tests, so that the first of them does not spend its time on making the module and what it
// imports ready: under a loaded machine that took longer than a test may. Each test loads it again, from scratch.
import "./sound";

describe("the sound settings", () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.resetModules();
  });

  async function loaded(saved: unknown) {
    window.localStorage.setItem("scorch.sound", JSON.stringify(saved));
    vi.resetModules();
    return (await import("./sound")).soundSettings();
  }

  it("reads the flight sounds that were saved", async () => {
    expect((await loaded({ flightSounds: "speed" })).flightSounds).toBe("speed");
    expect((await loaded({ flightSounds: "height" })).flightSounds).toBe("height");
  });

  it("reads a flight tone that was saved as on or off before there was a choice of how as by the height or off", async () => {
    expect((await loaded({ music: true, effects: true, flightTone: true })).flightSounds).toBe("height");
    expect((await loaded({ flightTone: false })).flightSounds).toBe("off");
  });

  it("has the flight sounds off when nothing or something unknown was saved", async () => {
    expect((await loaded({})).flightSounds).toBe("off");
    expect((await loaded({ flightSounds: "loud" })).flightSounds).toBe("off");
  });
});
