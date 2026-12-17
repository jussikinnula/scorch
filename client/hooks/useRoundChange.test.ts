import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { defaultSettings, RoomState, ScoringMode, ServerMessage } from "../../shared/protocol";
import { Api } from "./useApiConnection";
import { useRoundChange } from "./useRoundChange";

const state = (phase: RoomState["phase"], round: number, score: number, scoring: ScoringMode = "standard") =>
  ({
    type: "room",
    state: {
      room: "test",
      phase,
      round,
      settings: { ...defaultSettings(), scoring },
      players: [{ id: 0, name: "Ann", connected: true, wins: round - 1, money: score, score, interest: 0 }]
    } as unknown as RoomState
  }) satisfies ServerMessage;
const over = (round: number): ServerMessage => ({ type: "roundOver", round, winner: 0 });

/** A view of the room, what it knows of the round that ended, and the way to tell it and to cut its connection. */
function view() {
  const listeners = new Set<(message: ServerMessage) => void>();
  const subscribe: Api["subscribe"] = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const { result, rerender } = renderHook(
    ({ connected }) => useRoundChange({ connected, mismatch: null, send: () => true, subscribe }, "test"),
    { initialProps: { connected: true } }
  );
  return {
    score: () => result.current && result.current.players[0].score,
    tell: (...messages: ServerMessage[]) =>
      act(() => messages.forEach((message) => listeners.forEach((listener) => listener(message)))),
    connected: (connected: boolean) => rerender({ connected })
  };
}

describe("how the players were when a round began", () => {
  it("is what was told first of the round, after the shop, and not what the hits of the round gave", () => {
    const { tell, score } = view();
    tell(state("shop", 2, 9000), state("shop", 2, 7000), state("playing", 2, 7000), state("playing", 2, 8500));
    expect(score()).toBeNull();
    tell(over(2), state("playing", 2, 13500));
    expect(score()).toBe(7000);
    // The next round without a shop between
    tell(state("playing", 3, 13500), state("playing", 3, 14000), over(3));
    expect(score()).toBe(13500);
  });

  it("is the same when the state with the wins comes before the result", () => {
    const { tell, score } = view();
    tell(state("shop", 2, 7000), state("playing", 2, 7000), state("playing", 2, 13500), over(2));
    expect(score()).toBe(7000);
  });

  it("is not known when the page was opened in the middle of the round, but is again from the next", () => {
    const { tell, score } = view();
    tell(state("playing", 4, 8000), over(4));
    expect(score()).toBeNull();
    tell(state("shop", 5, 8000), state("playing", 5, 8000), over(5));
    expect(score()).toBe(8000);
  });

  it("is nothing before the first round, but for the net worth of Greedy scoring", () => {
    const standard = view();
    standard.tell(state("playing", 1, 300), over(1));
    expect(standard.score()).toBe(0);
    const greedy = view();
    greedy.tell(state("playing", 1, 300, "greedy"), over(1));
    expect(greedy.score()).toBeNull();
  });

  it("is kept when the connection is lost and is back in the same round, and not in a later one", () => {
    const { tell, score, connected } = view();
    tell(state("shop", 2, 7000), state("playing", 2, 7000));
    connected(false);
    connected(true);
    tell(state("playing", 2, 9000), over(2));
    expect(score()).toBe(7000);
    connected(false);
    connected(true);
    tell(state("playing", 4, 20000), over(4));
    expect(score()).toBeNull();
  });
});
