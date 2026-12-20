import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { defaultSettings, RoomState, ServerMessage, SHOTS_INTERVAL } from "../../shared/protocol";
import { createField, TANK_HEIGHT } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import {
  DEATH_KINDS,
  deathShot,
  EXPLOSION_GROWTH,
  explosionTime,
  funkyFlight,
  funkyUp,
  Shot,
  SPEED_PER_POWER,
  stepShots,
  STEPS_PER_SECOND
} from "../../shared/sim/shots";
import { groundAt } from "../../shared/sim/terrain";
import { noAction, TRACE_ALPHA, traceLook } from "../components/Field";
import { Api } from "./useApiConnection";
import { useFieldView } from "./useFieldView";

const heard = vi.hoisted(() => {
  const sounds = [
    "launch",
    "click",
    "explode",
    "nuke",
    "plasma",
    "burn",
    "zap",
    "chirp",
    "funkyBall",
    "fall",
    "destroyed",
    "tankHit",
    "shieldHit",
    "shieldDown",
    "shieldUp",
    "battery",
    "driving",
    "bounce",
    "push",
    "dirt",
    "thunder",
    "struck",
    "flight",
    "rolling",
    "digging",
    "bubble",
    "silence"
  ] as const;
  return Object.fromEntries(sounds.map((sound) => [sound, vi.fn()])) as Record<
    (typeof sounds)[number],
    ReturnType<typeof vi.fn>
  >;
});
// The flight sounds the user has chosen, as the hook reads them when the shots are told
const chosen = vi.hoisted(() => ({ flightSounds: "height" as "off" | "height" | "speed" }));
vi.mock("../sound/sound", () => ({ effects: heard, soundSettings: () => chosen }));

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
      volley: null,
      defense: null,
      wind: 0,
      walls: "none",
      alive: [],
      shop: null,
      host: 0,
      public: true,
      startsIn: null,
      again: null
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

  it("has the flight tone follow the speed of a shot when the flight sounds are by the speed", () => {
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
    const field = createField([0, 1], () => 0.5, 0, "none");
    const [first] = field.tanks;
    renderHook(() => useFieldView(api, "test"));
    chosen.flightSounds = "speed";
    try {
      act(() => {
        receive({ type: "field", field });
        heard.flight.mockClear();
        // Just fired: its speed is not known yet, so the tone is not told
        receive({ type: "shots", shots: [{ id: 1, owner: 0, weapon: "baby-missile", x: first.x, y: first.y - 20 }] });
      });
      expect(heard.flight).not.toHaveBeenCalled();
      // Then it is told by how far the shot went in a telling, however high it is
      const move = (SPEED_PER_POWER * 500 * SHOTS_INTERVAL) / 1000;
      act(() =>
        receive({
          type: "shots",
          shots: [{ id: 1, owner: 0, weapon: "baby-missile", x: first.x, y: first.y - 20 - move }]
        })
      );
      expect(heard.flight.mock.calls[heard.flight.mock.calls.length - 1][0]).toBeCloseTo(1010 + 74 * 10);
      act(() => receive({ type: "shots", shots: [] }));
      expect(heard.flight).toHaveBeenLastCalledWith(null, undefined);
    } finally {
      chosen.flightSounds = "height";
    }
  });

  it("hears what an explosion hits together with it, and not when it has faded (issue 290)", () => {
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
    const field = createField([0, 1], () => 0.5, 0, "none");
    const [first, second] = field.tanks;
    renderHook(() => useFieldView(api, "test"));
    Object.values(heard).forEach((sound) => sound.mockClear());
    const explode = { type: "explode", x: second.x, y: second.y - 5, radius: 40, weapon: "missile" } as const;
    act(() => {
      receive({ type: "field", field });
      receive(explode);
    });
    expect(heard.explode).toHaveBeenCalledTimes(1);
    expect(heard.tankHit).toHaveBeenCalledTimes(1);
    expect(heard.tankHit.mock.calls[0][0]).toBeGreaterThan(50);
    expect(heard.shieldHit).not.toHaveBeenCalled();

    // The energy is taken only when the explosion has faded, after the crater: that is not heard again
    const up = { ...second, energy: 40, shield: 500, shieldMax: 500 };
    act(() => {
      receive({ type: "terrain", changes: [{ op: "carve", x: second.x, y: second.y, r: 40 }], tanks: [first, second] });
      receive({ type: "terrain", changes: [], tanks: [first, up] });
    });
    expect(heard.tankHit).toHaveBeenCalledTimes(1);

    // A shield takes the next one: it zaps, and the tank inside does not clang
    act(() => receive(explode));
    expect(heard.shieldHit).toHaveBeenCalledTimes(1);
    expect(heard.tankHit).toHaveBeenCalledTimes(1);

    // Its owner's own shot goes through it
    act(() => {
      receive({
        type: "shots",
        shots: [{ id: 5, owner: second.id, weapon: "missile", x: second.x, y: second.y - 30 }]
      });
      receive(explode);
    });
    expect(heard.shieldHit).toHaveBeenCalledTimes(1);
    expect(heard.tankHit).toHaveBeenCalledTimes(2);

    // One that reaches no tank hits nothing
    act(() => receive({ ...explode, x: (first.x + second.x) / 2 }));
    expect(heard.explode).toHaveBeenCalledTimes(4);
    expect(heard.tankHit).toHaveBeenCalledTimes(2);
    expect(heard.shieldHit).toHaveBeenCalledTimes(1);
  });

  it("reads the wedge of a charge from the changes of the terrain told after it (issue 454)", () => {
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
    const field = createField([0, 1], () => 0.5, 0, "none");
    const [first] = field.tanks;
    const { result } = renderHook(() => useFieldView(api, "test"));
    act(() => receive({ type: "explode", x: first.x, y: first.y - 20, radius: 8, weapon: "riot-charge" }));
    const [charge] = result.current.action.explosions;
    expect(charge.wedge).toBeUndefined();
    // Circles that grow along the way up and to the right, as the simulation carves them
    const changes = [0, 1, 2].map((i) => ({
      op: "carve" as const,
      x: first.x + i * 20,
      y: first.y - 20 - i * 20,
      r: 8 + i * 6
    }));
    act(() => receive({ type: "terrain", changes, tanks: field.tanks }));
    expect(charge.wedge).toMatchObject({ x: first.x, y: first.y - 20, dirt: false });
    expect(charge.wedge?.direction).toBeCloseTo(-Math.PI / 4);
  });

  it("hears the clang of a tank only when the projectile strikes it, not when it lands beside it (issue 474)", () => {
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
    const field = createField([0, 1], () => 0.5, 0, "none");
    const [, second] = field.tanks;
    renderHook(() => useFieldView(api, "test"));
    act(() => receive({ type: "field", field }));
    Object.values(heard).forEach((sound) => sound.mockClear());
    // A Nuke and a Missile on the ground beside the tank: the blast reaches it, but nothing struck it
    act(() => receive({ type: "explode", x: second.x + 25, y: second.y, radius: 150, weapon: "nuke" }));
    act(() => receive({ type: "explode", x: second.x - 20, y: second.y, radius: 40, weapon: "missile" }));
    expect(heard.nuke).toHaveBeenCalledTimes(1);
    expect(heard.explode).toHaveBeenCalledTimes(1);
    expect(heard.tankHit).not.toHaveBeenCalled();
    // On its top it clangs
    act(() => receive({ type: "explode", x: second.x - 10, y: second.y - TANK_HEIGHT, radius: 150, weapon: "nuke" }));
    expect(heard.tankHit).toHaveBeenCalledTimes(1);
    // With a Mag Deflector up, what gets through to the tank clangs too
    act(() => {
      receive({
        type: "terrain",
        changes: [],
        tanks: field.tanks.map((each) =>
          each.id === second.id ? { ...each, shield: 10, shieldMax: 100, repels: 1.6 } : each
        )
      });
      receive({ type: "explode", x: second.x + 25, y: second.y, radius: 40, weapon: "missile" });
    });
    expect(heard.tankHit).toHaveBeenCalledTimes(1);
    act(() => receive({ type: "explode", x: second.x, y: second.y - 4, radius: 40, weapon: "missile" }));
    expect(heard.tankHit).toHaveBeenCalledTimes(2);
  });

  it("hears each effect where it happens on the field: a shot at its tank, an explosion and a hit where they are (issue 411)", () => {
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
    const field = createField([0, 1], () => 0.5, 0, "none");
    const [first, second] = field.tanks;
    const where = (x: number) => x / field.width;
    renderHook(() => useFieldView(api, "test"));
    act(() => receive({ type: "field", field }));
    Object.values(heard).forEach((sound) => sound.mockClear());
    act(() =>
      receive({
        type: "shots",
        shots: [{ id: 7, owner: first.id, weapon: "missile", x: first.x + 3, y: first.y - TANK_HEIGHT - 4 }]
      })
    );
    expect(heard.launch.mock.calls).toEqual([["shot", where(first.x + 3)]]);
    act(() => receive({ type: "explode", x: second.x + 6, y: second.y - 5, radius: 40, weapon: "missile" }));
    expect(heard.explode.mock.calls).toEqual([[40, where(second.x + 6)]]);
    // The clang is of the tank, where it stands
    expect(heard.tankHit.mock.calls[0][1]).toBe(where(second.x));
    // A speech bubble above a tank is heard from it
    act(() => receive({ type: "say", id: first.id, text: "Hi" }));
    expect(heard.bubble.mock.calls).toEqual([[where(first.x)]]);
    expect(where(first.x)).toBeLessThan(0.5);
    expect(where(second.x)).toBeGreaterThan(0.5);
  });

  it("hears a tank drive with the engine of its type, put up a shield and use a battery (issue 300)", () => {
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
    const field = createField([0, 1], () => 0.5, 0, "none");
    const [first, second] = field.tanks;
    const told = (changed: object) =>
      act(() => receive({ type: "terrain", changes: [], tanks: [first, { ...second, energy: 60, ...changed }] }));
    renderHook(() => useFieldView(api, "test"));
    act(() => {
      receive({
        type: "room",
        state: {
          room: "test",
          round: 1,
          settings: defaultSettings(),
          players: [{ id: second.id, tank: "hover" }]
        } as unknown as RoomState
      });
      receive({ type: "field", field });
    });
    told({});
    Object.values(heard).forEach((sound) => sound.mockClear());
    told({ x: second.x + 2 });
    told({ x: second.x + 4 });
    // Heard where the tank is, as a share of the width of the field (issue 411)
    const where = (x: number) => x / field.width;
    expect(heard.driving.mock.calls).toEqual([
      ["hover", where(second.x + 2)],
      ["hover", where(second.x + 4)]
    ]);
    told({ x: second.x + 4, energy: 70 });
    expect(heard.battery).toHaveBeenCalledTimes(1);
    told({ x: second.x + 4, energy: 70, shield: 200, shieldMax: 200 });
    expect(heard.shieldUp.mock.calls).toEqual([[200, where(second.x + 4)]]);
    expect(heard.driving).toHaveBeenCalledTimes(2);
    expect(heard.shieldHit).not.toHaveBeenCalled();
    act(() => receive({ type: "explode", x: second.x, y: second.y, radius: 40, weapon: "missile" }));
    told({ x: second.x + 4, energy: 70 });
    expect(heard.shieldDown.mock.calls).toEqual([[200, where(second.x + 4)]]);
    expect(heard.battery).toHaveBeenCalledTimes(1);
  });

  it("makes the sounds of a round from what the server tells", () => {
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
    const field = createField([0, 1], () => 0.5, 0, "none");
    const [first, second] = field.tanks;
    const { result } = renderHook(() => useFieldView(api, "test"));
    Object.values(heard).forEach((sound) => sound.mockClear());

    // A shot is fired with the sound of its sort of weapon, and the flight tone is told how high it flies
    act(() => {
      receive({ type: "field", field });
      receive({
        type: "shots",
        shots: [{ id: 1, owner: 0, weapon: "baby-missile", x: first.x + 10, y: first.y - 40 }]
      });
    });
    expect(heard.launch.mock.calls).toEqual([["pop", expect.any(Number)]]);
    // The tone of the original: 1,010 Hz where the shot left, the top of the tank, and higher above it
    const pitch = heard.flight.mock.calls[heard.flight.mock.calls.length - 1][0] as number;
    expect(pitch).toBeGreaterThan(1010);
    expect(pitch).toBeLessThan(1400);
    act(() =>
      receive({
        type: "shots",
        shots: [{ id: 1, owner: 0, weapon: "baby-missile", x: first.x + 50, y: first.y - 340 }]
      })
    );
    expect(heard.flight.mock.calls[heard.flight.mock.calls.length - 1][0]).toBeGreaterThan(pitch + 500);

    // An explosion destroys the other tank and takes the ground from under it: it is heard to break and to fall
    act(() => {
      receive({ type: "explode", x: second.x, y: second.y, radius: 40, weapon: "missile" });
      receive({
        type: "terrain",
        changes: [],
        tanks: [first, { ...second, energy: 0, y: second.y + 50 }]
      });
      receive({ type: "shots", shots: [] });
    });
    expect(heard.explode).toHaveBeenCalledTimes(1);
    expect(heard.destroyed).toHaveBeenCalledTimes(1);
    expect(heard.fall).toHaveBeenCalledTimes(1);
    expect(heard.fall.mock.calls[0][0]).toBeCloseTo(Math.sqrt(100 / 900));
    expect(heard.flight).toHaveBeenLastCalledWith(null, undefined);
    expect(result.current.field?.tanks[1].energy).toBe(0);

    // The same tanks told again are not heard again
    act(() => receive({ type: "terrain", changes: [], tanks: [first, { ...second, energy: 0, y: second.y + 50 }] }));
    expect(heard.destroyed).toHaveBeenCalledTimes(1);
    expect(heard.fall).toHaveBeenCalledTimes(1);

    // A tank whose parachute opened is heard for twice as long, and the field is told where it comes down
    act(() =>
      receive({
        type: "terrain",
        changes: [],
        tanks: [
          { ...first, y: first.y + 50 },
          { ...second, energy: 0, y: second.y + 50 }
        ],
        parachutes: [0]
      })
    );
    expect(heard.fall).toHaveBeenCalledTimes(2);
    expect(heard.fall.mock.calls[1][0]).toBeCloseTo(2 * Math.sqrt(100 / 900));
    expect([...result.current.action.parachutes]).toEqual([[0, first.y + 50]]);

    // Dirt that is left in the air is heard to land when it falls, and the field is changed as before
    const x = Math.round(first.x) + 200;
    const top = field.terrain[x][0];
    act(() =>
      receive({
        type: "terrain",
        changes: [{ op: "carve", x, y: top + 30, r: 5 }, { op: "settle" }],
        tanks: field.tanks
      })
    );
    expect(heard.dirt).toHaveBeenCalledTimes(1);
    expect(result.current.field?.terrain[x]).toEqual([top + 11, field.height]);
    // The terrain that was shown before is not changed: it may still be being drawn
    expect(field.terrain[x]).toEqual([top, field.height]);

    // A Funky Bomb: each of its balls is heard as it grows, each bomb chirps once as it is thrown, and the last
    // ball roars as a Baby Nuke for as long as it is shown. None of it is the rumble of an explosion
    Object.values(heard).forEach((sound) => sound.mockClear());
    const bomb = { owner: 0, weapon: "funky-bomb" };
    act(() => {
      receive({ type: "shots", shots: [{ ...bomb, id: 20, x: 600, y: 380 }] });
      receive({ type: "explode", x: 600, y: 400, radius: 40, weapon: "funky-bomb" });
      receive({ type: "shots", shots: [] });
    });
    expect(heard.funkyBall).toHaveBeenCalledTimes(1);
    expect(heard.funkyBall.mock.calls[0][0]).toBeCloseTo((explosionTime(40) * EXPLOSION_GROWTH) / 1000);
    expect(heard.chirp).not.toHaveBeenCalled();
    act(() => {
      receive({ type: "shots", shots: [{ ...bomb, id: 21, part: 0, x: 610, y: 340 }] });
      receive({ type: "shots", shots: [{ ...bomb, id: 21, part: 0, x: 620, y: 300 }] });
    });
    // As long as the bomb flies, by how high the Funky Bomb went off; and the flight tone is silent for it
    expect(heard.chirp).toHaveBeenCalledTimes(1);
    expect(heard.chirp.mock.calls[0][0]).toBeCloseTo(funkyFlight(field, funkyUp(field, 400)));
    expect(heard.chirp.mock.calls[0][1]).toBeGreaterThanOrEqual(1);
    expect(heard.flight).toHaveBeenLastCalledWith(null, undefined);
    act(() => {
      receive({ type: "explode", x: 640, y: 400, radius: 30, weapon: "funky-bomb", part: 0 });
      receive({ type: "shots", shots: [] });
    });
    expect(heard.funkyBall).toHaveBeenCalledTimes(2);
    // The trace of the bomb goes from where the Funky Bomb went off to where the bomb did
    const arc = result.current.action.traces.get(21)!;
    expect(arc.points[0]).toEqual({ x: 600, y: 400 });
    expect(arc.told).toHaveLength(4);
    expect(arc.told![3]).toEqual({ x: 640, y: 400 });
    act(() => receive({ type: "explode", x: 600, y: 400, radius: 80, weapon: "funky-bomb" }));
    expect(heard.nuke.mock.calls).toEqual([[80, explosionTime(80, "funky-bomb", true) / 1000, expect.any(Number)]]);
    expect(heard.funkyBall).toHaveBeenCalledTimes(2);
    expect(heard.explode).not.toHaveBeenCalled();

    // Lightning is thunder, and a beam of a weapon is not
    act(() => {
      receive({ type: "beam", x1: 300, y1: 0, x2: 300, y2: 400, weapon: "lightning" });
      receive({ type: "beam", x1: 300, y1: 0, x2: 600, y2: 400, weapon: "laser" });
    });
    expect(heard.thunder).toHaveBeenCalledTimes(1);
    expect(heard.zap).toHaveBeenCalledTimes(1);
    // It struck the ground, so no tank crackles
    expect(heard.struck).not.toHaveBeenCalled();
  });

  it("lets a tank crackle that lightning strikes, after the thunder", () => {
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
    renderHook(() => useFieldView(api, "test"));
    const field = createField([1, 2], createRandom(1));
    const { x, y } = field.tanks[0];
    heard.thunder.mockClear();
    heard.struck.mockClear();
    act(() => {
      receive({ type: "field", field });
      receive({ type: "beam", x1: x, y1: 0, x2: x, y2: y - TANK_HEIGHT, weapon: "lightning" });
    });
    expect(heard.thunder).toHaveBeenCalledTimes(1);
    expect(heard.struck).toHaveBeenCalledTimes(1);
    expect(heard.thunder.mock.invocationCallOrder[0]).toBeLessThan(heard.struck.mock.invocationCallOrder[0]);
  });

  it("draws the trace of a bomb of a Funky Bomb that went off before it was ever told", () => {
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
      settings: defaultSettings(),
      players: [],
      screen: false,
      round: 1,
      turn: null,
      volley: null,
      defense: null,
      wind: 0,
      walls: "none",
      alive: [],
      shop: null,
      host: 0,
      public: true,
      startsIn: null,
      again: null
    };
    const field = createField([0, 1], () => 0.5, 0, "none");
    const { result } = renderHook(() => useFieldView(api, state.room));
    // A Funky Bomb that went off in dirt: its first bomb hit the dirt over it on its way up, within a tick, as one
    // did in a single player game (#212). The server never told where it was
    act(() => {
      receive({ type: "room", state });
      receive({ type: "field", field });
      receive({ type: "shots", shots: [{ id: 20, owner: 1, weapon: "funky-bomb", x: 744, y: 570 }] });
      receive({ type: "explode", x: 744, y: 593, radius: 40, weapon: "funky-bomb" });
      receive({ type: "shots", shots: [] });
      receive({ type: "explode", x: 754, y: 534, radius: 30, weapon: "funky-bomb", part: 0 });
      receive({ type: "shots", shots: [] });
    });
    const traces = [...result.current.action.traces.values()].filter((trace) => trace.part === 0);
    expect(traces).toHaveLength(1);
    const [trace] = traces;
    // From where it was thrown, up to where it went off and no higher
    expect(trace.points[0]).toEqual({ x: 744, y: 593 });
    expect(trace.points[trace.points.length - 1]).toEqual({ x: 754, y: 534 });
    expect(trace.points.length).toBeGreaterThan(3);
    expect(Math.min(...trace.points.map((point) => point.y))).toBeGreaterThanOrEqual(534);
  });

  it("starts the trace of each thrown bomb from its own Funky Bomb, also when several go on at once (issue 382)", () => {
    // One alone, and two at different distances
    for (const apart of [null, 60, 200, 700]) {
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
      const field = createField([0, 1], () => 0.5, 0, "none");
      // With no tanks, so that none blows up with an explosion of its own
      field.tanks = [];
      const { result, unmount } = renderHook(() => useFieldView(api, "test"));
      act(() => receive({ type: "field", field: structuredClone(field) }));
      let next = 1;
      const bomb = (x: number, high: number): Shot => ({
        id: next++,
        owner: 0,
        weapon: "funky-bomb",
        x,
        y: groundAt(field.terrain, x, field.height, false) - high,
        vx: 0,
        vy: 60
      });
      // The second lands a little after the first
      let shots = [bomb(300, 30), ...(apart === null ? [] : [bomb(300 + apart, 70)])];
      // Where each went off, by the id of its shot, and where each of its bombs did, as the simulation has it
      const from = new Map<number, { x: number; y: number }>();
      const ends: { group: number; part: number; x: number; y: number }[] = [];
      const seen = new Map<object, number>();
      let balls = 0;
      const checked: number[] = [];
      for (let tick = 0; tick < 2000 && shots.length > 0; tick++) {
        for (let step = 0; step < (STEPS_PER_SECOND * SHOTS_INTERVAL) / 1000; step++) {
          const before = shots;
          const stepped = stepShots(field, shots, () => next++);
          shots = stepped.shots;
          for (const event of stepped.events) {
            if (event.event !== "explode") continue;
            const { x, y, radius, weapon, part } = event;
            const near = (a: { x: number; y: number }) => Math.hypot(a.x - x, a.y - y);
            if (part !== undefined) {
              const thrown = before.filter((shot) => shot.part === part && !shot.settlement);
              const gone = thrown.filter(
                (shot) => !shots.some((left) => left.id === shot.id && left.part !== undefined && !left.settlement)
              );
              if (gone.length === 1) ends.push({ group: gone[0].blastGroup!, part, x, y });
            } else if (radius <= 40) {
              const all = before.filter((shot) => !shot.last && shot.part === undefined && !shot.settlement);
              from.set(all.sort((a, b) => near(a) - near(b))[0].id, { x, y });
            } else balls++;
            act(() => receive({ type: "explode", x, y, radius, weapon, ...(part === undefined ? {} : { part }) }));
            // The traces of the other one stay when the first is over
            if (apart !== null && part === undefined && radius > 40 && balls === 1) {
              const left = [...result.current.action.traces.values()];
              const other = [...from.values()].find((place) => near(place) > 2)!;
              expect(left.every((trace) => trace.told![0].x === other.x)).toBe(true);
              if (shots.some((shot) => shot.last)) expect(left.length).toBeGreaterThan(0);
            }
          }
        }
        const told = shots
          .filter((shot) => !shot.landing && !shot.settlement && !shot.wait && !shot.last)
          .map(({ id, owner, weapon, x, y, part }) => ({
            id,
            owner,
            weapon,
            x: Math.round(x),
            y: Math.round(y),
            ...(part === undefined ? {} : { part })
          }));
        act(() => receive({ type: "shots", shots: told }));
        // The field forgets an explosion when it is over, which the first ball is before the last bombs are thrown
        const { action } = result.current;
        for (const each of action.explosions) if (!seen.has(each)) seen.set(each, tick);
        action.explosions = action.explosions.filter((each) => (tick - seen.get(each)!) * SHOTS_INTERVAL < 1200);
        for (const [index, { group, part, x, y }] of ends.entries()) {
          const trace = [...action.traces.values()].find((each) => {
            const last = each.points[each.points.length - 1];
            return each.part === part && last.x === x && last.y === y;
          });
          if (!trace) continue;
          checked.push(index);
          expect({ apart, group, part, ...trace.told![0] }).toEqual({ apart, group, part, ...from.get(group)! });
        }
      }
      const count = apart === null ? 1 : 2;
      expect(from.size).toBe(count);
      expect(balls).toBe(count);
      expect(ends.length).toBeGreaterThanOrEqual(5 * count);
      // Each of them had a trace, the last ones too
      expect(new Set(checked).size).toBe(ends.length);
      unmount();
    }
  });

  it("draws the trail of a Smoke Tracer as the other traces: a pixel of the original wide, in the colour of the tank", () => {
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
      volley: null,
      defense: null,
      wind: 0,
      walls: "none",
      alive: [],
      shop: null,
      host: 0,
      public: true,
      startsIn: null,
      again: null
    };
    const field = createField([0, 1], () => 0.5, 0, "none");
    const { result } = renderHook(() => useFieldView(api, state.room));
    act(() => {
      receive({ type: "room", state });
      receive({ type: "field", field });
      receive({
        type: "shots",
        shots: [
          { id: 1, owner: 1, weapon: "baby-missile", x: 200, y: 300 },
          { id: 2, owner: 1, weapon: "tracer", x: 300, y: 300 },
          { id: 3, owner: 1, weapon: "smoke-tracer", x: 400, y: 300 }
        ]
      });
    });
    const traces = result.current.action.traces;
    // The trace of a shot with Trace Paths on, and that of a Tracer
    const thin = traceLook(traces.get(1)!, 1);
    expect(thin).toMatchObject({ width: 2, alpha: TRACE_ALPHA });
    expect(traceLook(traces.get(2)!, 1)).toEqual(thin);
    expect(traceLook(traces.get(3)!, 1)).toEqual(thin);
    // On a big screen it follows the pixel of the original as the others do
    expect(traceLook(traces.get(3)!, 3)).toEqual(traceLook(traces.get(1)!, 3));
  });

  it("tells a destroyed tank how fast the round goes, as it blows up the sooner", () => {
    let receive: (message: ServerMessage) => void = () => {};
    const api: Api = {
      connected: true,
      mismatch: null,
      send: () => true,
      subscribe: (listener) => {
        receive = listener;
        return () => {};
      },
      pace: () => 4
    };
    const field = createField([0, 1], () => 0.5, 0, "none");
    renderHook(() => useFieldView(api, "test"));
    act(() => receive({ type: "field", field }));
    heard.destroyed.mockClear();
    const tanks = [{ ...field.tanks[0], energy: 0 }, field.tanks[1]];
    act(() => receive({ type: "terrain", changes: [], tanks }));
    expect(heard.destroyed.mock.calls).toEqual([[4, expect.any(Number)]]);
  });

  it("does not hear the explosion of a destroyed tank as a shot that is fired and lands", () => {
    for (const { death, weapon } of DEATH_KINDS) {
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
      const field = createField([0, 1], () => 0.5, 0, "none");
      const view = renderHook(() => useFieldView(api, "test"));
      const [tank, other] = field.tanks;
      const dead = [{ ...tank, energy: 0 }, other];
      act(() => {
        receive({ type: "field", field });
        receive({ type: "shots", shots: [] });
        receive({ type: "terrain", changes: [], tanks: dead });
      });
      Object.values(heard).forEach((sound) => sound.mockClear());
      // The server tells the explosion once, as a projectile in the middle of its tank, before it goes off
      const { id, x, y } = deathShot(tank, 1, 7);
      act(() => receive({ type: "shots", shots: [{ id, owner: 1, weapon, x, y }] }));
      act(() => receive({ type: "shots", shots: [] }));
      expect([death, heard.launch.mock.calls, heard.click.mock.calls]).toEqual([death, [], []]);
      expect(heard.flight).toHaveBeenLastCalledWith(null, undefined);
      expect(heard.flight.mock.calls.every(([pitch]) => pitch === null)).toBe(true);
      // A shot of the tank that is left is heard as before
      const shot = { id: 8, owner: 1, weapon: "missile", x: other.x, y: other.y - 20 };
      act(() => receive({ type: "shots", shots: [shot] }));
      expect(heard.launch).toHaveBeenCalledWith("shot", expect.any(Number));
      act(() => receive({ type: "shots", shots: [] }));
      expect(heard.click).toHaveBeenCalledTimes(1);
      view.unmount();
    }
  });

  it("hears a roller roll and a digger dig while they are on the ground, and silences them when the round is over or the view is left", () => {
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
    const field = createField([0, 1], () => 0.5, 0, "none");
    const view = renderHook(() => useFieldView(api, "test"));
    Object.values(heard).forEach((sound) => sound.mockClear());
    const at = { owner: 0, x: 100, y: 100 };
    act(() => {
      receive({ type: "field", field });
      // In the air a roller is only flying
      receive({ type: "shots", shots: [{ id: 1, weapon: "heavy-roller", ...at }] });
    });
    expect(heard.rolling).toHaveBeenLastCalledWith(null, undefined);
    // On the ground it rolls, and the heads of a digger dig beside it
    act(() =>
      receive({
        type: "shots",
        shots: [
          { id: 1, weapon: "heavy-roller", ...at, landed: true },
          { id: 2, weapon: "baby-digger", ...at, landed: true }
        ]
      })
    );
    expect(heard.rolling).toHaveBeenLastCalledWith(1, expect.any(Number));
    expect(heard.digging).toHaveBeenLastCalledWith(0, expect.any(Number));
    // The heads are done, the roller goes off
    act(() => receive({ type: "shots", shots: [{ id: 1, weapon: "heavy-roller", ...at, landed: true }] }));
    expect(heard.digging).toHaveBeenLastCalledWith(null, undefined);
    act(() => receive({ type: "shots", shots: [] }));
    expect(heard.rolling).toHaveBeenLastCalledWith(null, undefined);

    act(() => receive({ type: "roundOver", round: 1, winner: 0 }));
    expect(heard.silence).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(heard.silence).toHaveBeenCalledTimes(2);
  });

  it("hears each new speech bubble once, also one with the same text", () => {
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
    const view = renderHook(() => useFieldView(api, "test"));
    Object.values(heard).forEach((sound) => sound.mockClear());
    act(() => receive({ type: "say", id: 1, text: "Catch!" }));
    expect(heard.bubble).toHaveBeenCalledTimes(1);
    // Drawn again, it is still the same bubble
    view.rerender();
    expect(heard.bubble).toHaveBeenCalledTimes(1);
    act(() => receive({ type: "say", id: 1, text: "Catch!" }));
    expect(heard.bubble).toHaveBeenCalledTimes(2);
    act(() => receive({ type: "say", id: 0, text: "Missed." }));
    expect(heard.bubble).toHaveBeenCalledTimes(3);
    expect(view.result.current.bubbles).toEqual({ 0: "Missed.", 1: "Catch!" });
  });
});
