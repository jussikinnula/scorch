import { act, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BALLS, BANGS, CHIRPS, EXPLOSIONS } from "../preview/soundVariants";
import { effects } from "../sound/sound";
import SoundPreview from "./SoundPreview";

describe("the trial page of the sounds", () => {
  afterEach(() => {
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("has the sound of now and three or four variants of each", () => {
    for (const list of [EXPLOSIONS, BANGS, CHIRPS, BALLS]) {
      expect(list[0].id).toBe("now");
      expect(list[0].play).toBeUndefined();
      expect(list.length - 1).toBeGreaterThanOrEqual(3);
      expect(list.length - 1).toBeLessThanOrEqual(4);
      for (const variant of list.slice(1)) expect(variant.play).toBeTypeOf("function");
    }
  });

  it("plays each sound and uses the chosen ones in the game", () => {
    const setTrial = vi.spyOn(effects, "setTrial");
    render(<SoundPreview />);
    expect(screen.getByRole("heading", { name: "Sounds" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Missile" })).toHaveLength(EXPLOSIONS.length);
    expect(screen.getAllByRole("button", { name: "Nuke" })).toHaveLength(BANGS.length);
    expect(screen.getAllByRole("button", { name: "A throw" })).toHaveLength(CHIRPS.length);

    // Choosing explosion B: the game is given it, and the choice is remembered on the page
    act(() => fireEvent.click(screen.getAllByRole("radio")[2]));
    const trial = setTrial.mock.calls[setTrial.mock.calls.length - 1][0];
    expect(trial?.explode).toBe(EXPLOSIONS[2].play);
    expect(trial?.nukeBang).toBeUndefined();
    expect(JSON.parse(window.sessionStorage.getItem("scorch.sound-trial")!)).toMatchObject({ explode: "b" });
  });
});
