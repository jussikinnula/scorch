import { cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { PlayerInfo } from "../../shared/protocol";
import PlayerList from "./PlayerList";

describe("the list of the players", () => {
  afterEach(cleanup);

  it("has the emblem of the team beside the name, so that a name that is cut does not cut it (#348)", () => {
    const player: PlayerInfo = {
      id: 0,
      name: "MAXIMILIAN JUNIO",
      connected: true,
      wins: 0,
      money: 0,
      score: 0,
      interest: 0,
      tank: "tank",
      team: 1
    };
    render(<PlayerList players={[player]} self={0} teams />);
    const emblem = screen.getByRole("img", { name: "Team Aegis" });
    const name = screen.getByText(/MAXIMILIAN JUNIO/);
    expect(name).toHaveClass("players__name");
    expect(name).not.toContainElement(emblem as unknown as HTMLElement);
    expect(name.parentElement).toContainElement(emblem as unknown as HTMLElement);
  });
});
