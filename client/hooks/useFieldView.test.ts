import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { defaultSettings, RoomState, ServerMessage } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { noAction } from "../components/Field";
import { Api } from "./useApiConnection";
import { useFieldView } from "./useFieldView";

vi.mock("../sound/sound", () => ({ effects: { fire: vi.fn(), click: vi.fn() } }));

describe("useFieldView", () => {
  it("clears the previous match even when both matches have the same round number", () => {
    let receive: (message: ServerMessage) => void = () => {};
    const api: Api = {
      connected: true,
      mismatch: null,
      send: () => true,
      subscribe: (listener) => {
        receive = listener;
        return () => {};
      }
    };
    const state: RoomState = {
      room: "test",
      mode: "online",
      phase: "playing",
      settings: { ...defaultSettings(), traces: true },
      players: [],
      screen: false,
      round: 1,
      turn: null,
      wind: 0,
      walls: "none",
      alive: [],
      shop: null,
      host: 0,
      public: true,
      startsIn: null
    };
    const field = createField([0, 1], () => 0.5, 0, "none");
    const { result } = renderHook(() => useFieldView(api, state.room));
    act(() => {
      receive({ type: "room", state });
      receive({ type: "field", field });
      receive({ type: "shots", shots: [{ id: 1, owner: 0, weapon: "baby-missile", x: 200, y: -300 }] });
      receive({ type: "say", id: 0, text: "Good game" });
      receive({ type: "explode", x: 200, y: 300, radius: 15, weapon: "baby-missile" });
      receive({ type: "roundOver", round: 1, winner: 0 });
      receive({ type: "room", state: { ...state, phase: "finished" } });
    });
    expect(result.current.action.traces.size).toBe(1);
    expect(result.current.action.explosions).toHaveLength(1);
    expect(result.current.flying).toBe(1);
    expect(result.current.bubbles).toEqual({ 0: "Good game" });
    expect(result.current.result?.winner).toBe(0);

    act(() => receive({ type: "room", state: { ...state, phase: "lobby", round: 0 } }));
    expect(result.current).toMatchObject({ field: null, flying: 0, bubbles: {}, result: null });
    expect(result.current.action).toEqual(noAction());

    const freshField = createField([0, 1], () => 0.6, 0, "none");
    act(() => {
      receive({ type: "room", state });
      receive({ type: "field", field: freshField });
    });
    expect(result.current.field).toBe(freshField);
    expect(result.current.action).toEqual(noAction());

    // With Trace Paths on a shot is traced while it flies, and not what it does in the ground after it has landed
    act(() => {
      receive({ type: "shots", shots: [{ id: 5, owner: 0, weapon: "digger", x: 200, y: 100 }] });
      receive({ type: "shots", shots: [{ id: 5, owner: 0, weapon: "digger", x: 220, y: 300 }] });
      receive({
        type: "shots",
        shots: [
          { id: 6, owner: 0, weapon: "digger", x: 225, y: 310, landed: true },
          { id: 7, owner: 0, weapon: "digger", x: 215, y: 312, landed: true }
        ]
      });
      receive({ type: "shots", shots: [{ id: 6, owner: 0, weapon: "digger", x: 240, y: 330, landed: true }] });
    });
    expect([...result.current.action.traces.keys()]).toEqual([5]);
    expect(result.current.action.traces.get(5)!.points).toEqual([
      { x: 200, y: 100 },
      { x: 220, y: 300 }
    ]);
    // The heads are still shown as they dig
    expect(result.current.flying).toBe(1);
  });
});
