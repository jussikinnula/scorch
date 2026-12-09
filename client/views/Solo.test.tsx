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
    expect(within(own).getByRole("button", { name: "Team A" })).toHaveAttribute("aria-pressed", "true");
    // The computer players are in the first two teams by turns, so that a new game has two sides
    const teams = [1, 2, 3].map((number) => screen.getByLabelText<HTMLSelectElement>(`Team of computer ${number}`));
    expect(teams.map((select) => select.selectedOptions[0].textContent)).toEqual(["Team B", "Team A", "Team B"]);
    expect([...teams[0].options].map((option) => option.textContent)).toEqual(["Team A", "Team B", "Team C", "Team D"]);

    fireEvent.change(teams[1], { target: { value: "3" } });
    expect(teams[1].selectedOptions[0].textContent).toBe("Team D");
    fireEvent.click(within(own).getByRole("button", { name: "Team C" }));
    expect(within(own).getByRole("button", { name: "Team C" })).toHaveAttribute("aria-pressed", "true");
    // The kind of each computer player is still set by its own menu
    expect(screen.getByLabelText("Computer 1")).toHaveValue("moron");
  });
});
