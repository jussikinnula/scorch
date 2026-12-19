import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  window.localStorage.clear();
  vi.resetModules();
});

describe("traceStyle", () => {
  it("is solid until a look is chosen, and the chosen look is kept on the device (issue 438)", async () => {
    const trial = await import("./traceTrial");
    expect(trial.traceStyle()).toEqual({ alpha: 1, newest: false });
    trial.setTraceStyle({ alpha: 0.65, newest: true });
    vi.resetModules();
    const again = await import("./traceTrial");
    expect(again.traceStyle()).toEqual({ alpha: 0.65, newest: true });
    again.setTraceStyle(again.SOLID);
    expect(window.localStorage.length).toBe(0);
  });

  it("is solid when what is kept is not one of the levels", async () => {
    window.localStorage.setItem("scorch.traceTrial", JSON.stringify({ alpha: 0.1 }));
    const trial = await import("./traceTrial");
    expect(trial.traceStyle()).toEqual({ alpha: 1, newest: false });
  });
});
