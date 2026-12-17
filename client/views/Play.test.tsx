import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ClientMessage, defaultSettings, PlayerInfo, RoomState, ServerMessage } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { Api } from "../hooks/useApiConnection";
import { effects } from "../sound/sound";
import Play from "./Play";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the target of a guidance system in a game that shows the field", () => {
  afterEach(cleanup);

  const player = (id: number, name: string): PlayerInfo => ({
    id,
    name,
    connected: true,
    wins: 0,
    money: 0,
    score: 0,
    interest: 0,
    tank: "tank",
    team: 0
  });
  const state: RoomState = {
    room: "test",
    mode: "online",
    phase: "playing",
    settings: { ...defaultSettings(), turns: "live" },
    players: [player(0, "Ann"), player(1, "Bob")],
    screen: false,
    round: 1,
    turn: null,
    volley: null,
    defense: null,
    wind: 0,
    walls: "none",
    alive: [0, 1],
    shop: null,
    host: 0,
    public: false,
    startsIn: null,
    again: null
  };

  /** Ann in a round of two, with the guidance systems she is given: the page, and what it has sent. */
  const play = (counts: Record<string, number>) => {
    let receive: (message: ServerMessage) => void = () => {};
    const listeners = new Set<(message: ServerMessage) => void>();
    const sent: ClientMessage[] = [];
    const api: Api = {
      connected: true,
      mismatch: null,
      send: (message) => {
        sent.push(message);
        return true;
      },
      subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      }
    };
    receive = (message) => listeners.forEach((listener) => listener(message));
    const field = createField([0, 1], () => 0.5, 0, "none");
    render(<Play api={api} room="test" localPlayerKey="key" />);
    act(() => {
      receive({ type: "joined", room: "test", id: 0, playerKey: "key" });
      receive({ type: "room", state });
      receive({ type: "field", field });
      receive({ type: "aim", id: 0, angle: 60, power: 300 });
      receive({ type: "energy", energy: 100, shield: 0 });
      receive({
        type: "weapons",
        selected: "baby-missile",
        counts,
        parachutes: { deployed: true, threshold: 5 }
      });
    });
    const canvas = screen.getByRole("img", { name: "The playing field" }) as HTMLCanvasElement;
    // The canvas is on the page at half the size of the field, 20 pixels in and 100 down
    canvas.width = 640;
    canvas.height = 360;
    canvas.getBoundingClientRect = () => new DOMRect(20, 100, 640, 360);
    return { canvas, sent, field, receive };
  };
  /** A click on the canvas at a point of the field. */
  const clickField = (canvas: HTMLCanvasElement, x: number, y: number) =>
    fireEvent.click(canvas, { clientX: 20 + x / 2, clientY: 100 + y / 2 });
  const lists = () => screen.getAllByRole("combobox") as HTMLSelectElement[];
  const fired = (sent: ClientMessage[]) => sent.filter((message) => message.type === "fire");

  it("chooses the point that is clicked on the field, and fires at it", () => {
    const { canvas, sent } = play({ "lazy-boy": 2 });
    // Without a guidance system a click on the field does nothing
    clickField(canvas, 600, 200);
    fireEvent.change(lists()[0], { target: { value: "lazy-boy" } });
    expect(screen.getByRole("button", { name: /Choose a target/ })).toBeDisabled();
    expect(canvas).toHaveClass("field--pointing");

    clickField(canvas, 600, 200);
    expect(lists()[1].selectedOptions[0]).toHaveTextContent("Point 600, 200");
    // Another click moves the point
    clickField(canvas, 800, 100);
    expect(lists()[1].selectedOptions[0]).toHaveTextContent("Point 800, 100");

    fireEvent.click(screen.getByRole("button", { name: "Fire" }));
    expect(fired(sent)).toEqual([{ type: "fire", guidance: "lazy-boy", target: { x: 800, y: 100 } }]);
    // None is chosen after the shot, and the field is not pointed at any more
    expect(lists()).toHaveLength(1);
    expect(canvas).not.toHaveClass("field--pointing");
  });

  it("hears what the player says once, though both the field and the controls are told of it", () => {
    const bubble = vi.spyOn(effects, "bubble").mockImplementation(() => {});
    const { receive } = play({});
    act(() => receive({ type: "say", id: 0, text: "Catch!" }));
    expect(bubble).toHaveBeenCalledTimes(1);
    act(() => receive({ type: "say", id: 1, text: "Missed." }));
    expect(bubble).toHaveBeenCalledTimes(2);
    bubble.mockRestore();
  });

  it("goes back from a point to a tank by its name, and to no target", () => {
    const { canvas, sent } = play({ "lazy-boy": 2 });
    fireEvent.change(lists()[0], { target: { value: "lazy-boy" } });
    clickField(canvas, 600, 200);
    fireEvent.change(lists()[1], { target: { value: "" } });
    expect(screen.getByRole("button", { name: /Choose a target/ })).toBeDisabled();
    expect([...lists()[1].options].map((option) => option.textContent)).toEqual(["Tap the field…", "Bob"]);

    clickField(canvas, 600, 200);
    fireEvent.change(lists()[1], { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Fire" }));
    expect(fired(sent)).toEqual([{ type: "fire", guidance: "lazy-boy", target: 1 }]);
  });

  it("does not point at the field for Heat Guidance, which finds its own target", () => {
    const { canvas, sent } = play({ "heat-guidance": 6 });
    fireEvent.change(lists()[0], { target: { value: "heat-guidance" } });
    expect(canvas).not.toHaveClass("field--pointing");
    clickField(canvas, 600, 200);
    fireEvent.click(screen.getByRole("button", { name: "Fire" }));
    expect(fired(sent)).toEqual([{ type: "fire", guidance: "heat-guidance" }]);
  });
});
