import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { defaultSettings, RoomState } from "../../shared/protocol";
import CastRemote, { remoteStatus } from "./CastRemote";

// Only what the status reads: the rest of the room does not matter to it
const room = (state: Partial<RoomState>) =>
  ({
    phase: "playing",
    round: 2,
    settings: { ...defaultSettings, rounds: 10, maxPlayers: 8 },
    players: [
      { id: 1, name: "Ann" },
      { id: 2, name: "Bob" },
      { id: 3, name: "Cid" }
    ],
    turn: null,
    volley: null,
    defense: null,
    shop: null,
    alive: [1, 2, 3],
    ...state
  }) as RoomState;

describe("the status on the remote control of a cast", () => {
  it("tells whose turn it is in a round, as the TV does", () => {
    expect(remoteStatus(room({ turn: { player: 2, time: 30000 } }))).toBe("Round 2 of 10. Turn of Bob.");
    expect(remoteStatus(room({ defense: { time: 5000, owners: [1], done: [] } }))).toBe("Round 2 of 10. Auto Defense.");
    expect(remoteStatus(room({ volley: { time: 20000, ready: [3] } }))).toBe("Round 2 of 10. 1 of 3 ready.");
    // Between the shots and while the result of a round is shown
    expect(remoteStatus(room({}))).toBe("Round 2 of 10.");
  });

  it("tells how many are ready in the shop", () => {
    expect(remoteStatus(room({ phase: "shop", shop: { time: 60000, ready: [1, 3] } }))).toBe(
      "The shop is open. Round 3 of 10 starts when everyone is ready. 2 of 3 ready."
    );
  });

  it("tells the players in the lobby, and nothing at the end, which the outcome tells", () => {
    expect(remoteStatus(room({ phase: "lobby" }))).toMatch(/^3 of 8 players\./);
    expect(remoteStatus(room({ phase: "finished" }))).toBeNull();
    expect(remoteStatus(null)).toBe("Connecting to the TV…");
  });
});

describe("the remote control of a cast", () => {
  it("stops casting when a new game is started after this one has ended, so the TV does not keep showing its end", () => {
    const onStop = vi.fn();
    render(
      <CastRemote
        state={null}
        token={null}
        connected
        problem="This game has ended."
        onCommand={() => {}}
        onStop={onStop}
      />
    );
    fireEvent.click(screen.getByRole("link", { name: "Start a new game" }));
    expect(onStop).toHaveBeenCalledTimes(1);
  });
});
