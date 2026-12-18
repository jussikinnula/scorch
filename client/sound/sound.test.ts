import { afterEach, describe, expect, it, vi } from "vitest";

// Loaded once before the tests, so that the first of them does not spend its time on making the module and what it
// imports ready: under a loaded machine that took longer than a test may. Each test loads it again, from scratch.
import "./sound";

describe("the sound settings", () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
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

  it("keeps the volume of this device and of a TV it casts to apart: Desktop and TV at first", async () => {
    expect(await loaded({})).toMatchObject({ volume: "desktop", castVolume: "tv" });
    expect(await loaded({ volume: "quiet", castVolume: "loud" })).toMatchObject({
      volume: "quiet",
      castVolume: "loud"
    });
    expect(await loaded({ volume: 11, castVolume: "max" })).toMatchObject({ volume: "desktop", castVolume: "tv" });
  });

  it("has the effects in stereo at first, and reads stereo or mono as it was saved (issue 411)", async () => {
    expect((await loaded({})).stereo).toBe("stereo");
    expect((await loaded({ stereo: "mono" })).stereo).toBe("mono");
    // The wide and the narrow stereo of the trial page are stereo
    expect((await loaded({ stereo: "wide" })).stereo).toBe("stereo");
    expect((await loaded({ stereo: "surround" })).stereo).toBe("stereo");
  });

  it("tells the effects whether they are in stereo when it is chosen", async () => {
    vi.resetModules();
    const { setSound } = await import("./sound");
    const { Effects } = await import("./effects");
    const setStereo = vi.spyOn(Effects.prototype, "setStereo");
    setSound({ stereo: "mono" });
    expect(setStereo).toHaveBeenLastCalledWith("mono");
  });

  it("plays at the volume of this device, and changes it when it is chosen", async () => {
    window.localStorage.setItem("scorch.sound", JSON.stringify({ volume: "quiet" }));
    vi.resetModules();
    const { mixer, setSound } = await import("./sound");
    const { Mixer } = await import("./mixer");
    const setVolume = vi.spyOn(Mixer.prototype, "setVolume");
    setSound({ castVolume: "loud" });
    expect(setVolume).toHaveBeenLastCalledWith("quiet");
    setSound({ volume: "tv" });
    expect(setVolume).toHaveBeenLastCalledWith("tv");
    expect(mixer).toBeInstanceOf(Mixer);
  });
});
