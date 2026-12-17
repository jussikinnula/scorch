import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import { leadersOf, stepsOf } from "../components/Leaderboard";
import { sceneOf } from "../leaderboardScenes";
import { CHOICES, formatChoice, parseChoice, PROPOSED } from "../leaderboardTrial";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of the leaderboard", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/leaderboard";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "Leaderboard" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/leaderboard"]')).toBeNull();
  });

  it("has the choice in its address, and the look of now first", async () => {
    window.location.hash = "#/leaderboard";
    render(<App apiUrl="" />);
    const looks = within(await screen.findByRole("group", { name: "List" })).getAllByRole("button");
    expect(looks[0].textContent).toBe("0 · Now");
    fireEvent.click(looks[0]);
    expect(window.location.hash).toBe(`#/leaderboard/${formatChoice({ ...PROPOSED, look: 0 })}`);
    expect(parseChoice(formatChoice(PROPOSED))).toEqual(PROPOSED);
    for (const { options } of CHOICES) expect(options.length).toBeLessThanOrEqual(10);
  });

  it("gives the halo to everyone who leads, and to nobody before a round is won", () => {
    const players = sceneOf({ ...PROPOSED, happens: 3 }).after;
    expect([...leadersOf(players, "standard", false)]).toEqual([0, 2]);
    expect(leadersOf(sceneOf({ ...PROPOSED, happens: 5 }).after, "standard", false).size).toBe(0);
    expect([...leadersOf(sceneOf({ ...PROPOSED, happens: 7 }).after, "standard", true)]).toEqual([1, 3]);
  });

  it("moves one player at a time to the new order, or all at once", () => {
    expect(stepsOf([1, 2, 3], [3, 2, 1], false)).toEqual([
      [1, 2, 3],
      [3, 2, 1]
    ]);
    expect(stepsOf([1, 2, 3], [3, 2, 1], true)).toEqual([
      [1, 2, 3],
      [3, 1, 2],
      [3, 2, 1]
    ]);
  });
});
