import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import Solo from "./Solo";

describe("the teams of single player", () => {
  afterEach(cleanup);

  it("are set for the human and for each computer player, when the game has teams", () => {
    render(<Solo />);
    // Without teams there are none to choose
    expect(screen.queryByRole("group", { name: "Your team" })).toBeNull();
    expect(screen.queryByLabelText("Team of computer 1")).toBeNull();

    fireEvent.click(within(screen.getByRole("group", { name: "Teams" })).getByRole("button", { name: "Standard" }));
    const own = screen.getByRole("group", { name: "Your team" });
    expect(within(own).getByRole("button", { name: "Team Scorch" })).toHaveAttribute("aria-pressed", "true");
    // The computer players are in the two teams by turns, so that a new game has two even sides
    const teams = [1, 2, 3].map((number) => screen.getByLabelText<HTMLSelectElement>(`Team of computer ${number}`));
    expect(teams.map((select) => select.selectedOptions[0].textContent)).toEqual([
      "Team Earth",
      "Team Scorch",
      "Team Earth"
    ]);
    expect([...teams[0].options].map((option) => option.textContent)).toEqual(["Team Scorch", "Team Earth"]);
    const start = screen.getByRole("button", { name: "Start single player" });
    expect(start).toBeEnabled();
    expect(screen.queryByRole("alert")).toBeNull();

    // Teams that are not even cannot be played: the page tells so, and the game does not start
    fireEvent.change(teams[1], { target: { value: "1" } });
    expect(teams[1].selectedOptions[0].textContent).toBe("Team Earth");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The teams must be even: Team Scorch has 1 and Team Earth has 3."
    );
    expect(start).toBeDisabled();
    fireEvent.change(teams[0], { target: { value: "0" } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(start).toBeEnabled();
    // The human chooses with buttons, which have the names of the teams
    fireEvent.click(within(own).getByRole("button", { name: "Team Earth" }));
    expect(within(own).getByRole("button", { name: "Team Earth" })).toHaveAttribute("aria-pressed", "true");
    expect(start).toBeDisabled();
    // The kind of each computer player is still set by its own menu
    expect(screen.getByLabelText("Computer 1")).toHaveValue("moron");
  });
});
