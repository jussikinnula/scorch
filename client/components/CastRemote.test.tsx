import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { defaultSettings, RoomState } from "../../shared/protocol";
import { setSound, soundSettings } from "../sound/sound";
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

  it("tells the time to choose Play again, as the TV does, and keeps New game", () => {
    const player = (id: number, name: string, wins: number) => ({
      id,
      name,
      connected: true,
      wins,
      money: 0,
      score: 0,
      interest: 0,
      tank: "tank" as const,
      team: 0
    });
    const onCommand = vi.fn();
    render(
      <CastRemote
        state={room({
          phase: "finished",
          settings: { ...defaultSettings(), rounds: 1 },
          players: [player(1, "Ann", 1), player(2, "Bob", 0)],
          again: { time: 12000, chosen: [2], joined: [], full: false }
        })}
        token="abcdef"
        connected
        problem={null}
        onCommand={onCommand}
        onStop={() => {}}
      />
    );
    expect(screen.getByText("Ann wins the game")).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Play again" })).toHaveTextContent(
      "The next game starts in 12 s with those who choose Play again on their phones. In it: Bob."
    );
    fireEvent.click(screen.getByRole("button", { name: "New game" }));
    expect(onCommand).toHaveBeenCalledWith({ type: "lobby" });
  });

  it("shows the QR code for joining the next game during the countdown, as the TV does, until it is full", () => {
    const player = (id: number, name: string, wins: number) => ({
      id,
      name,
      connected: true,
      wins,
      money: 0,
      score: 0,
      interest: 0,
      tank: "tank" as const,
      team: 0
    });
    const state = (full: boolean) =>
      room({
        phase: "finished",
        settings: { ...defaultSettings(), rounds: 1 },
        // Dee joined during the countdown: she is in the next game, but not in the result of the last
        players: [player(1, "Ann", 1), player(2, "Bob", 0), player(3, "Dee", 0)],
        again: { time: 12000, chosen: [3], joined: [3], full }
      });
    const remote = (full: boolean) => (
      <CastRemote state={state(full)} token="abcdef" connected problem={null} onCommand={() => {}} onStop={() => {}} />
    );
    const { rerender } = render(remote(false));
    const code = screen.getByRole("img", { name: "QR code for joining the next game" });
    expect(code.getAttribute("data-value")).toMatch(/#\/join\/abcdef$/);
    expect(screen.getByText(/New players can join the next game/)).toHaveTextContent("ABC DEF");
    expect(screen.getByRole("status", { name: "Play again" })).toHaveTextContent("In it: Dee.");
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      expect.stringContaining("Ann"),
      expect.stringContaining("Bob")
    ]);
    rerender(remote(true));
    expect(screen.queryByRole("img", { name: "QR code for joining the next game" })).toBeNull();
    expect(screen.getByText("The next game is full.")).toBeInTheDocument();
  });

  it("has Stop casting and the volume of the TV in the bar at the top in every phase, before the rest of the remote", () => {
    for (const phase of ["lobby", "playing", "shop", "finished"] as const) {
      const onStop = vi.fn();
      const { container, unmount } = render(
        <CastRemote state={room({ phase })} token="abc" connected problem={null} onCommand={() => {}} onStop={onStop} />
      );
      const bar = container.querySelector(".cast-bar") as HTMLElement;
      expect(bar).not.toBeNull();
      // The bar comes first, so that it is in view at the top, and it is the only Stop casting
      expect(container.firstElementChild?.firstElementChild).toBe(bar);
      expect(screen.getAllByRole("button", { name: "Stop casting" })).toHaveLength(1);
      fireEvent.click(within(bar).getByRole("button", { name: "Stop casting" }));
      expect(onStop).toHaveBeenCalledTimes(1);
      expect(within(bar).getByRole("group", { name: "Volume" })).toBeInTheDocument();
      unmount();
    }
  });

  it("sets the volume of the TV, which is TV at first, and leaves the volume of this computer as it is", () => {
    setSound({ volume: "desktop", castVolume: "tv" });
    render(<CastRemote state={room({})} token="abc" connected problem={null} onCommand={() => {}} onStop={() => {}} />);
    const volume = screen.getByRole("group", { name: "Volume" });
    expect(within(volume).getByRole("button", { name: "TV" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(volume).getByRole("button", { name: "Quiet" }));
    expect(soundSettings()).toMatchObject({ volume: "desktop", castVolume: "quiet" });
    setSound({ castVolume: "tv" });
  });

  it("keeps Stop casting in the bar when the game is gone", () => {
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
    fireEvent.click(screen.getByRole("button", { name: "Stop casting" }));
    expect(onStop).toHaveBeenCalledTimes(1);
  });
});
