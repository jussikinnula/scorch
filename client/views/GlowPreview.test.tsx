import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import { GLOW_LOOK } from "../components/landGlow";
import { FIELD_HEIGHT, FIELD_WIDTH } from "../../shared/sim/field";
import { STEPS_PER_SECOND, stepShots } from "../../shared/sim/shots";
import type { FieldState } from "../../shared/protocol";
import GlowPreview, { craterTimes, LOOKS, shot } from "./GlowPreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of the light of fires at night", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/glow";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "The light of fires at night" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/glow"]')).toBeNull();
  });

  it("shows the looks side by side beside the land of now, one of them the game's", () => {
    render(<GlowPreview />);
    for (const title of ["0 · Now", "A · Faint", "B · Warm", "C · Bright", "D · Far"])
      expect(screen.getByText(title, { selector: "figcaption" })).toBeTruthy();
    expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(LOOKS.length);
    expect(LOOKS.filter((look) => look.look === GLOW_LOOK)).toHaveLength(1);
    expect(LOOKS[0].look).toBeNull();
  });

  it("chooses the sky, the fire and the size, and fires again", () => {
    render(<GlowPreview />);
    for (const name of ["Cavern", "Napalm", "Burning wreck", "Nuke", "Big screen", "Fire again (Space)"]) {
      fireEvent.click(screen.getByRole("button", { name }));
      expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(LOOKS.length);
    }
    fireEvent.keyDown(window, { key: " " });
  });

  it("opens the crater of a ball when the game does, not when it goes off", () => {
    // The game: a shot that falls on flat ground, stepped by the simulation, and when the dirt changes
    for (const weapon of ["missile", "baby-nuke", "nuke"]) {
      const field: FieldState = {
        width: FIELD_WIDTH,
        height: FIELD_HEIGHT,
        terrain: Array.from({ length: FIELD_WIDTH }, () => [500, FIELD_HEIGHT]),
        tanks: [],
        wind: 0
      } as unknown as FieldState;
      let shots = [{ id: 1, owner: 0, weapon, x: 640, y: 300, vx: 0, vy: 0 }];
      let [went, opened, settled] = [-1, -1, -1];
      for (let step = 0; shots.length > 0 && step < STEPS_PER_SECOND * 10; step++) {
        const result = stepShots(field, shots);
        shots = result.shots;
        for (const event of result.events) {
          if (event.event === "explode") went = step;
          if (event.event === "terrain" && opened < 0) opened = step;
          else if (event.event === "terrain") settled = step;
        }
      }
      const radius = Math.round((weapon === "missile" ? 20 : weapon === "nuke" ? 75 : 40) * 2);
      const times = craterTimes(radius, weapon);
      const ms = (steps: number) => (steps * 1000) / STEPS_PER_SECOND;
      expect(times.opens, weapon).toBeCloseTo(ms(opened - went), 5);
      expect(times.settles, weapon).toBeCloseTo(ms(Math.max(settled, opened) - went), 5);
      expect(times.opens).toBeGreaterThan(0);
    }
  });

  it("shows the land whole until the crater opens, as the light falls on the dirt as it is drawn", () => {
    const land: FieldState = {
      width: FIELD_WIDTH,
      height: FIELD_HEIGHT,
      terrain: Array.from({ length: FIELD_WIDTH }, () => [500, FIELD_HEIGHT]),
      tanks: [],
      wind: 0
    } as unknown as FieldState;
    for (const what of ["missile", "nuke"] as const) {
      const { action, fields } = shot(land, what, 0);
      expect(action.explosions).toHaveLength(1);
      expect(fields[0]).toEqual({ after: 0, field: land });
      expect(fields[1].after).toBe(craterTimes(action.explosions[0].radius, what).opens);
      expect(fields[1].field.terrain[640][0]).toBeGreaterThan(500);
    }
  });
});
