import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import {
  Backend,
  BrowserWebSocket,
  openClient,
  openController,
  openScreen,
  startBackend,
  TestClient
} from "../../test/backend";
import App from "../App";
import { defaultSettings, ROUND_PAUSE } from "../../shared/protocol";
import { parseRoute } from "../routes";
import { loadHostKey, loadPlayerKey, loadTank, saveHostKey } from "../session";
import { RESTARTED } from "../notice";
import { effects } from "../sound/sound";
import { pressKey } from "../padKeys";

// These tests run the real backend. The frontend is one end of a hotseat game, and bare clients
// of the WebSocket API are the others.
vi.setConfig({ testTimeout: 15000 });
const FIND = { timeout: 5000 };

/** Opens a group of the settings: one group is shown at a time, under its tab. */
const openGroup = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));
/** A destroyed tank explodes a while later, and only then is the round over. */
const ROUND_OVER = { timeout: 12000 };
/** The boxes of the code on the front page, one for each character. */
const codeBoxes = () => within(screen.getByRole("group", { name: "Join with a code" })).getAllByRole("textbox");

describe("a hotseat game", () => {
  let backend: Backend;
  const clients: TestClient[] = [];

  /** The token of the QR code that is on the screen right now. */
  const shownToken = async () => {
    const code = await screen.findByRole("img", { name: "QR code for joining the game" }, FIND);
    const route = parseRoute(new URL(code.getAttribute("data-value")!).hash);
    if (route.view !== "join") throw new Error("The QR code is not for joining");
    return route.token;
  };

  /** A bare controller that joins the room that the frontend is the screen of. */
  const join = async (name: string) => {
    const controller = await openController(backend, await shownToken(), name);
    clients.push(controller);
    return controller;
  };

  beforeEach(async () => {
    vi.stubGlobal("WebSocket", BrowserWebSocket);
    vi.stubGlobal("__API_URL__", "");
    vi.stubGlobal("__COMMIT__", "");
    vi.stubGlobal("__PLAYER_TESTING_MODE__", false);
    window.location.hash = "";
    // The terrain is the same every time, so that a shot lands where it did the last time
    backend = await startBackend({
      allowedOrigins: [window.location.origin, "http://localhost"],
      rooms: { seed: 1, maxWind: 0, kit: true, shopTime: 0, maxOnlineRoomsPerAddress: 10 }
    });
  });

  afterEach(async () => {
    cleanup();
    clients.splice(0).forEach((client) => client.close());
    await backend.stop();
    vi.unstubAllGlobals();
  });

  describe("on the screen", () => {
    /**
     * Starts a hotseat game from the front page: what setup does is done on the page of its settings, before the
     * game is opened to the players.
     */
    const start = async (playerTesting = false, setup: () => void = () => {}) => {
      render(<App apiUrl={backend.url} playerTesting={playerTesting} />);
      const button = screen.getByRole("button", { name: "Start a hotseat game" });
      await vi.waitFor(() => expect(button).toBeEnabled(), FIND);
      fireEvent.click(button);
      const open = await screen.findByRole("button", { name: "Open the game" }, FIND);
      setup();
      fireEvent.click(open);
      await screen.findByRole("heading", { name: "Waiting for players" }, FIND);
    };

    /** Chooses the live mode, for a test that fires without waiting for a turn. */
    const chooseLive = () => {
      openGroup("Play options");
      fireEvent.click(screen.getByRole("button", { name: "Live" }));
      expect(screen.getByRole("button", { name: "Live" })).toHaveAttribute("aria-pressed", "true");
    };

    it("counts quick clicks on a setting one by one, and opens the game with them", async () => {
      await start(false, () => {
        for (let clicks = 0; clicks < 5; clicks++)
          fireEvent.click(screen.getByRole("button", { name: "Fewer rounds" }));
        expect(screen.getByLabelText("Rounds")).toHaveTextContent("5");
      });
      const ann = await join("Ann");
      let room = (await ann.next("room")).state;
      while (room.players.length === 0) room = (await ann.next("room")).state;
      expect(room.settings.rounds).toBe(5);
    });

    it("has no settings in the lobby: they were chosen before the game was opened", async () => {
      await start();
      await shownToken();
      expect(screen.queryByRole("tab", { name: "Play options" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Fewer rounds" })).toBeNull();
    });

    it("sets the strongest wind, and shows the wind of a round on the screen and on a phone", async () => {
      await start(false, () => {
        openGroup("Landscape");
        for (let clicks = 0; clicks < 10; clicks++) fireEvent.click(screen.getByRole("button", { name: "More wind" }));
        expect(screen.getByLabelText("Wind at most")).toHaveTextContent("500");
        expect(screen.getByRole("button", { name: "More wind" })).toBeDisabled();
      });
      const token = await shownToken();

      const ann = await openController(backend, token, "Ann");
      clients.push(ann, await openController(backend, token, "Bob"));
      fireEvent.click(await screen.findByRole("button", { name: "Start the game" }, FIND));
      await vi.waitFor(() => expect(screen.getByLabelText("Wind")).toHaveTextContent(/Wind: \d+/), FIND);
      const shown = screen.getByLabelText("Wind").textContent!;
      let room = (await ann.next("room")).state;
      while (room.phase !== "playing") room = (await ann.next("room")).state;
      const { wind } = room;
      expect(shown).toBe(wind < 0 ? `◀ Wind: ${-wind}` : `Wind: ${wind} ▶`);
    });

    it("shows whose turn it is in the classic mode, and passes the turn after a shot", async () => {
      await start(false, () => {
        openGroup("Play options");
        expect(screen.getByRole("button", { name: "Classic" })).toHaveAttribute("aria-pressed", "true");
      });
      const controllers = [await join("Ann"), await join("Bob")];
      await screen.findByText("2 of 8 players", {}, FIND);
      fireEvent.click(screen.getByRole("button", { name: "Start the game" }));

      const turn = await screen.findByRole("status", { name: "Turn" }, FIND);
      // In the bar under the field, where it covers neither the field nor a switch (#255)
      expect(turn.closest(".game__bar")).not.toBeNull();
      const first = turn.textContent!.startsWith("Ann") ? 0 : 1;
      await vi.waitFor(() => expect(turn).toHaveTextContent(/^(Ann|Bob)4[45]$/), FIND);

      // The other one cannot fire
      controllers[1 - first].send({ type: "fire" });
      expect(await controllers[1 - first].next("error")).toEqual({ type: "error", code: "not-your-turn", re: "fire" });

      controllers[first].send({ type: "aim", power: 60 });
      controllers[first].send({ type: "fire" });
      await vi.waitFor(
        () => expect(screen.getByRole("status", { name: "Turn" })).toHaveTextContent(first === 0 ? /^Bob/ : /^Ann/),
        FIND
      );
    });

    it("sets up the game before its room and QR code are made, and can go back from there", async () => {
      render(<App apiUrl={backend.url} />);
      const button = screen.getByRole("button", { name: "Start a hotseat game" });
      await vi.waitFor(() => expect(button).toBeEnabled(), FIND);
      fireEvent.click(button);
      await screen.findByRole("heading", { name: "New hotseat game" }, FIND);
      expect(parseRoute(window.location.hash)).toEqual({ view: "hotseat" });
      expect(screen.queryByRole("img", { name: "QR code for joining the game" })).toBeNull();
      // Back to the front page from here
      expect(screen.getByRole("link", { name: "Back to the front page" })).toHaveAttribute("href", "#/");
      fireEvent.click(screen.getByRole("button", { name: "Fewer players" }));
      fireEvent.click(screen.getByRole("button", { name: "Fewer players" }));
      // The game is opened with the settings chosen
      fireEvent.click(screen.getByRole("button", { name: "Open the game" }));
      await screen.findByRole("heading", { name: "Waiting for players" }, FIND);
      expect(await screen.findByText("0 of 6 players", {}, FIND)).toBeInTheDocument();
      expect(await shownToken()).toHaveLength(6);
      // The lobby has a way back too
      expect(screen.getByRole("link", { name: "Back to the front page" })).toHaveAttribute("href", "#/");
    });

    it("creates a room and shows the QR code of joining it", async () => {
      await start();

      const route = parseRoute(window.location.hash);
      expect(route.view).toBe("screen");
      expect(loadHostKey((route as { room: string }).room)).toHaveLength(22);
      const code = await shownToken();
      expect(code).toHaveLength(6);
      // The same code is shown to be typed, in upper case and in two halves
      expect(screen.getByText(`${code.slice(0, 3)} ${code.slice(3)}`.toUpperCase())).toBeInTheDocument();
      expect(screen.getByText("0 of 8 players")).toBeInTheDocument();
      expect(screen.getByText("Nobody has joined yet.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Start the game" })).toBeDisabled();
    });

    it("casts the screen to a TV, and is the remote control of the TV until the cast is stopped", async () => {
      // A browser that cannot cast has no Cast button
      await start();
      expect(screen.queryByRole("button", { name: "Cast to a TV" })).toBeNull();
      cleanup();
      window.location.hash = "";

      const sent: { type: string; [key: string]: unknown }[] = [];
      const urls: string[][] = [];
      let terminated = 0;
      const tvConnection = Object.assign(new EventTarget(), {
        id: "presentation-1",
        state: "connected",
        send: (message: string) => sent.push(JSON.parse(message) as { type: string }),
        terminate: () => terminated++
      });
      vi.stubGlobal("isSecureContext", true);
      vi.stubGlobal(
        "PresentationRequest",
        class {
          constructor(list: string[]) {
            urls.push(list);
          }
          start = () => Promise.resolve(tvConnection);
          reconnect = (id: string) =>
            id === tvConnection.id
              ? Promise.resolve(tvConnection)
              : Promise.reject(new DOMException("", "NotFoundError"));
        }
      );
      await start();
      const token = await shownToken();
      fireEvent.click(screen.getByRole("button", { name: "Cast to a TV" }));
      expect(await screen.findByText("Connecting to the TV…", {}, FIND)).toBeInTheDocument();

      // The TV opens the screen of the same room, and gets the key over the connection, not in the address
      const { room } = parseRoute(window.location.hash) as { room: string };
      expect(urls[0][0]).toMatch(new RegExp(`#/screen/${room}$`));
      const hostKey = loadHostKey(room)!;
      expect(sent[0]).toEqual({ type: "scorch-host", room, hostKey });

      // The TV takes the room over as its screen. The computer does not join: it is the remote control of the TV
      const tv = await openClient(backend);
      clients.push(tv);
      tv.send({ type: "host", room, hostKey });
      const { state } = await tv.next("room");
      expect(await screen.findByRole("heading", { name: "Casting to the TV" }, FIND)).toBeInTheDocument();
      expect(parseRoute(window.location.hash)).toEqual({ view: "screen", room });
      expect(await shownToken()).toBe(token);
      // Its switches of sound are those in the header of the page, once, and there is no empty column to join by
      expect(screen.getAllByRole("group", { name: "Sound" })).toHaveLength(1);
      // The sound chosen here is played on the TV
      await vi.waitFor(() => expect(sent.find((message) => message.type === "scorch-command")).toBeDefined(), FIND);
      expect(sent.find((message) => message.type === "scorch-command")?.command).toMatchObject({ type: "sound" });
      // At the volume of casting, louder than a desktop, while this computer keeps its own (issue 270)
      const lastSound = () =>
        sent.filter((message) => (message.command as { type: string })?.type === "sound").at(-1)?.command as {
          settings: { volume: string };
        };
      expect(lastSound().settings.volume).toBe("tv");
      fireEvent.click(within(screen.getByRole("group", { name: "Volume" })).getByRole("button", { name: "Loud" }));
      await vi.waitFor(() => expect(lastSound().settings.volume).toBe("loud"), FIND);
      expect(JSON.parse(window.localStorage.getItem("scorch.sound") ?? "{}")).toMatchObject({
        volume: "desktop",
        castVolume: "loud"
      });
      fireEvent.click(within(screen.getByRole("group", { name: "Volume" })).getByRole("button", { name: "TV" }));

      // The TV tells how the room is, and what is pressed here is asked of the TV
      const ann = await join("Ann");
      const bob = await join("Bob");
      let shown = (await ann.next("room")).state;
      while (shown.players.length < 2) shown = (await ann.next("room")).state;
      tvConnection.dispatchEvent(
        Object.assign(new Event("message"), { data: JSON.stringify({ type: "scorch-state", state: shown, token }) })
      );
      expect(await screen.findByText("Bob", {}, FIND)).toBeInTheDocument();
      expect(state.players).toHaveLength(0);
      fireEvent.click(screen.getByRole("button", { name: "Start the game" }));
      expect(sent.at(-1)).toEqual({ type: "scorch-command", command: { type: "start" } });
      bob.close();

      // The TV tells when it lost the server, and when the game is gone (e.g. the server was restarted): the
      // computer does not keep showing the room as it was
      const tellComputer = (data: unknown) =>
        act(() => {
          tvConnection.dispatchEvent(Object.assign(new Event("message"), { data: JSON.stringify(data) }));
        });
      await tellComputer({ type: "scorch-state", state: shown, token, connected: false, problem: null });
      expect(
        await screen.findByText("The TV lost its connection to the server. Reconnecting…", {}, FIND)
      ).toBeInTheDocument();
      await tellComputer({
        type: "scorch-state",
        state: shown,
        token,
        connected: true,
        problem: "This game has ended."
      });
      expect(await screen.findByRole("heading", { name: "This game has ended." }, FIND)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Start the game" })).toBeNull();
      await tellComputer({ type: "scorch-state", state: shown, token, connected: true, problem: null });

      // The page is reloaded on the computer: it finds the cast again, asks the TV how the room is, and stays its
      // remote control. It does not take the room back from the TV
      cleanup();
      sent.length = 0;
      render(<App apiUrl={backend.url} />);
      expect(await screen.findByRole("heading", { name: "Casting to the TV" }, FIND)).toBeInTheDocument();
      expect(sent[0]).toEqual({ type: "scorch-command", command: { type: "sync" } });
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(tv.messages.some((message) => message.type === "error")).toBe(false);
      await tellComputer({ type: "scorch-state", state: shown, token, connected: true, problem: null });
      expect(await screen.findByText("Ann", {}, FIND)).toBeInTheDocument();
      // The look of the computer is that of the TV too
      await vi.waitFor(
        () => expect(sent.find((message) => (message.command as { type: string })?.type === "theme")).toBeDefined(),
        FIND
      );

      // Stopping the cast closes the page on the TV, and this computer is the screen again
      fireEvent.click(screen.getByRole("button", { name: "Stop casting" }));
      expect(terminated).toBe(1);
      expect(await screen.findByRole("heading", { name: "Waiting for players" }, FIND)).toBeInTheDocument();
      expect((await tv.next("error")).code).toBe("replaced");
    });

    it("on the TV, tells the computer that cast it when the game is gone, e.g. after the server was restarted", async () => {
      const caster = Object.assign(new EventTarget(), { state: "connected", sent: [] as string[] });
      Object.assign(caster, { send: (message: string) => caster.sent.push(message), terminate: () => {} });
      const list = Object.assign(new EventTarget(), { connections: [caster] });
      Object.defineProperty(navigator, "presentation", {
        configurable: true,
        value: { receiver: { connectionList: Promise.resolve(list) } }
      });
      try {
        // The server knows no such room: as when it was restarted, and the rooms that were in its memory are gone
        window.location.hash = "#/screen/gone";
        render(<App apiUrl={backend.url} />);
        await new Promise((resolve) => setTimeout(resolve, 100));
        act(() => {
          caster.dispatchEvent(
            Object.assign(new Event("message"), {
              data: JSON.stringify({ type: "scorch-host", room: "gone", hostKey: "a".repeat(22) })
            })
          );
        });
        expect(await screen.findByRole("heading", { name: "This game has ended." }, FIND)).toBeInTheDocument();
        await vi.waitFor(
          () => expect(JSON.parse(caster.sent.at(-1)!)).toMatchObject({ problem: "This game has ended." }),
          FIND
        );
      } finally {
        Reflect.deleteProperty(navigator, "presentation");
      }
    });

    it("on the TV, shows nothing to press, and does what the computer that cast it asks", async () => {
      const { screen: maker, room } = await openScreen(backend);
      // openScreen has taken the message of the room that was made: its key is read from what was heard
      const created = maker.messages.find((message) => message.type === "created");
      if (created?.type !== "created") throw new Error("No room was made");
      const { hostKey } = created;
      maker.close();
      const caster = Object.assign(new EventTarget(), { state: "connected", sent: [] as string[] });
      Object.assign(caster, { send: (message: string) => caster.sent.push(message), terminate: () => {} });
      const list = Object.assign(new EventTarget(), { connections: [caster] });
      Object.defineProperty(navigator, "presentation", {
        configurable: true,
        value: { receiver: { connectionList: Promise.resolve(list) } }
      });
      const tell = (data: unknown) =>
        act(() => {
          caster.dispatchEvent(Object.assign(new Event("message"), { data: JSON.stringify(data) }));
        });
      try {
        window.location.hash = `#/screen/${room}`;
        render(<App apiUrl={backend.url} />);
        // Without the key from the computer the TV waits, and is not told it is not the screen
        await new Promise((resolve) => setTimeout(resolve, 200));
        expect(screen.queryByText("This device is not the screen of this game.")).toBeNull();
        await tell({ type: "scorch-host", room, hostKey });
        await screen.findByRole("heading", { name: "Waiting for players" }, FIND);
        const token = await shownToken();

        // Nobody can press anything on a TV
        expect(screen.queryByRole("button", { name: "Start the game" })).toBeNull();
        expect(screen.queryByRole("link", { name: "Back to the front page" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Cast to a TV" })).toBeNull();
        expect(screen.queryByRole("group", { name: "Sound" })).toBeNull();
        expect(screen.queryByRole("button", { name: /full screen/i })).toBeNull();

        // The computer that cast it is told the room, and the TV does what it asks
        await vi.waitFor(
          () => expect(caster.sent.map((sent) => JSON.parse(sent).type)).toContain("scorch-state"),
          FIND
        );
        expect(JSON.parse(caster.sent.at(-1)!)).toMatchObject({ type: "scorch-state", token });
        await join("Ann");
        await join("Bob");
        await screen.findByText("2 of 8 players", {}, FIND);
        await tell({
          type: "scorch-command",
          command: { type: "sound", settings: { music: true, effects: false, flightSounds: "off" } }
        });
        expect(JSON.parse(window.localStorage.getItem("scorch.sound") ?? "{}")).toMatchObject({
          music: true,
          effects: false
        });
        await tell({ type: "scorch-command", command: { type: "start" } });
        await vi.waitFor(() => expect(JSON.parse(caster.sent.at(-1)!).state.phase).toBe("playing"), FIND);
        // The field fills the TV, with the turn over it: the bar under it is for the switches of a computer
        await vi.waitFor(() => expect(document.querySelector(".game.big-screen.game--cast")).not.toBeNull(), FIND);
        expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Cast to a TV" })).toBeNull();
        expect(screen.queryByRole("group", { name: "Sound" })).toBeNull();
      } finally {
        Reflect.deleteProperty(navigator, "presentation");
        window.localStorage.removeItem("scorch.sound");
      }
    });

    it("shows those who join, and starts the game", async () => {
      await start();
      await join("Ann");
      expect(await screen.findByText("Ann", {}, FIND)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Start the game" })).toBeDisabled();

      const bob = await join("Bob");
      expect(await screen.findByText("2 of 8 players", {}, FIND)).toBeInTheDocument();

      // A controller whose connection is lost stays in the game
      bob.close();
      const row = (await screen.findByText("Disconnected", {}, FIND)).closest("li")!;
      expect(within(row).getByText("Bob")).toBeInTheDocument();
      expect(screen.getByText("2 of 8 players, 1 disconnected")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Start the game" }));
      expect(await screen.findByRole("img", { name: "The playing field" }, FIND)).toBeInTheDocument();
    });

    it("is played on the screen with a game controller: the D-pad to Start, A to press it, Menu to the System Menu", async () => {
      // There is no layout here: each element is a row under the one before it, in the order of the page
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
        const at = Array.from(document.body.querySelectorAll("*")).indexOf(this);
        return {
          left: 0,
          top: at * 40,
          width: 100,
          height: 30,
          right: 100,
          bottom: at * 40 + 30,
          x: 0,
          y: at * 40
        } as DOMRect;
      });
      onTestFinished(() => {
        vi.restoreAllMocks();
      });
      const pad = (key: string) => act(() => pressKey({ round: null, menu: { key, shiftKey: false }, repeat: false }));
      await start();
      await join("Ann");
      await join("Bob");
      await screen.findByText("2 of 8 players", {}, FIND);
      const begin = screen.getByRole("button", { name: "Start the game" });
      for (let presses = 0; presses < 100 && document.activeElement !== begin; presses++) pad("ArrowDown");
      expect(document.activeElement).toBe(begin);
      pad(" ");
      expect(await screen.findByRole("img", { name: "The playing field" }, FIND)).toBeInTheDocument();
      // The round comes in a message of the server, and React runs the effects of that update a moment after it has
      // drawn it: the System Menu takes F1 only once its effect has run, so a press before that is not heard (#481).
      // Menu is pressed until the menu opens, as a player would press it again
      await vi.waitFor(() => {
        if (!screen.queryByRole("dialog")) pad("F1");
        expect(screen.getByRole("dialog")).toBeVisible();
      }, FIND);
      pad("Escape");
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("sets the teams, marks the team of each player, and tells which team won a round", async () => {
      await start(false, () => {
        openGroup("Play options");
        const teams = screen.getByRole("group", { name: "Teams" });
        fireEvent.click(within(teams).getByRole("button", { name: "Standard" }));
        chooseLive();
      });
      await join("Ann");
      const bob = await join("Bob");
      await screen.findByText("2 of 8 players", {}, FIND);
      // Those who join are put in the two teams by turns
      const row = (await screen.findByTitle("Team Vanguard", {}, FIND)).closest("li")!;
      expect(row).toHaveTextContent("Ann");
      expect(screen.getByTitle("Team Aegis").closest("li")).toHaveTextContent("Bob");
      fireEvent.click(screen.getByRole("button", { name: "Start the game" }));
      await screen.findByRole("img", { name: "The playing field" }, FIND);

      bob.send({ type: "weapon", weapon: "baby-nuke" });
      bob.send({ type: "aim", angle: 90, power: 100 });
      bob.send({ type: "fire" });
      const result = await screen.findByRole("alert", {}, ROUND_OVER);
      expect(result).toHaveTextContent("Team Vanguard wins");
      expect(within(result).getByTitle("Team Aegis").closest("li")).toHaveTextContent("Bob");
      expect(screen.getByLabelText("Rounds won by Ann")).toHaveTextContent("1");
    });

    it("shows the playing field and the aims of the tanks, also after the page is opened again", async () => {
      await start(false, chooseLive);
      await join("Ann");
      const bob = await join("Bob");
      await screen.findByText("2 of 8 players", {}, FIND);
      fireEvent.click(screen.getByRole("button", { name: "Start the game" }));

      expect(await screen.findByRole("img", { name: "The playing field" }, FIND)).toBeInTheDocument();
      expect(screen.getByLabelText("Aim of Ann")).toHaveTextContent(/^60° [→←] · 500$/);
      // The field has the whole screen: no QR code, no title
      expect(screen.queryByRole("img", { name: "QR code for joining the game" })).not.toBeInTheDocument();

      bob.send({ type: "aim", angle: 10, power: 900 });
      await vi.waitFor(() => expect(screen.getByLabelText("Aim of Bob")).toHaveTextContent("10° → · 900"), FIND);
      bob.send({ type: "aim", angle: 135 });
      await vi.waitFor(() => expect(screen.getByLabelText("Aim of Bob")).toHaveTextContent("45° ← · 900"), FIND);

      // A shot straight up at low power comes down on the tank
      expect(screen.getByText("Projectiles in the air: 0")).toBeInTheDocument();
      bob.send({ type: "aim", angle: 90, power: 100 });
      bob.send({ type: "fire" });
      expect(await screen.findByText("Projectiles in the air: 1", {}, FIND)).toBeInTheDocument();
      expect(await screen.findByText("Projectiles in the air: 0", {}, FIND)).toBeInTheDocument();
      // The shot hit its own tank, which has less energy now and cannot fire as hard as before
      // (when the blast has faded, a moment after the projectile is gone)
      await vi.waitFor(
        () => expect(Number(screen.getByLabelText("Energy of Bob").textContent)).toBeLessThan(100),
        FIND
      );
      // The fall into the crater can still take a little more
      await new Promise((resolve) => setTimeout(resolve, 1500));
      const energy = Number(screen.getByLabelText("Energy of Bob").textContent);
      bob.send({ type: "aim", angle: 135, power: 1000 });
      const aim = `45° ← · ${energy * 10}`;
      await vi.waitFor(() => expect(screen.getByLabelText("Aim of Bob")).toHaveTextContent(aim), FIND);

      // The big screen is where a bubble is heard
      const bubble = vi.spyOn(effects, "bubble");
      bob.send({ type: "say", text: "Eat this!" });
      expect(await screen.findByLabelText("Speech bubble of Bob", {}, FIND)).toHaveTextContent("Eat this!");
      expect(bubble).toHaveBeenCalledTimes(1);
      bubble.mockRestore();

      cleanup();
      render(<App apiUrl={backend.url} />);
      expect(await screen.findByRole("img", { name: "The playing field" }, FIND)).toBeInTheDocument();
      expect(screen.getByLabelText("Aim of Bob")).toHaveTextContent(aim);
      expect(screen.getByLabelText("Energy of Bob")).toHaveTextContent(String(energy));
    });

    it("removes a player", async () => {
      await start();
      const ann = await join("Ann");
      fireEvent.click(await screen.findByRole("button", { name: "Remove Ann" }, FIND));

      expect(await screen.findByText("Nobody has joined yet.", {}, FIND)).toBeInTheDocument();
      expect(await ann.next("error")).toEqual({ type: "error", code: "no-session" });
    });

    it("opens the game for as many players as were chosen, and starts it when the room is full", async () => {
      await start(false, () => {
        fireEvent.click(screen.getByRole("button", { name: "More players" }));
        for (let clicks = 0; clicks < 6; clicks++)
          fireEvent.click(screen.getByRole("button", { name: "Fewer players" }));
      });
      expect(await screen.findByText("0 of 3 players", {}, FIND)).toBeInTheDocument();
      await join("Ann");
      await join("Bob");
      await screen.findByText("2 of 3 players", {}, FIND);
      await join("Cat");
      expect(await screen.findByRole("img", { name: "The playing field" }, FIND)).toBeInTheDocument();
    });

    it("shows who won a round and the game, and goes back to the lobby for a new game", async () => {
      // A browser that can show the page on the whole screen, so that the switch of it is there
      Object.defineProperty(document, "fullscreenEnabled", { configurable: true, value: true });
      onTestFinished(() => void Reflect.deleteProperty(document, "fullscreenEnabled"));
      await start(false, () => {
        for (let rounds = 10; rounds > 1; rounds--)
          fireEvent.click(screen.getByRole("button", { name: "Fewer rounds" }));
        expect(screen.getByLabelText("Rounds")).toHaveTextContent("1");
        chooseLive();
      });
      await join("Ann");
      const bob = await join("Bob");
      await screen.findByText("2 of 8 players", {}, FIND);
      // Each page of the big screen is sized for a display that is looked at from across the room
      expect(screen.getByRole("heading", { name: "Waiting for players" }).closest(".big-screen")).not.toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Start the game" }));
      const field = await screen.findByRole("img", { name: "The playing field" }, FIND);
      expect(field.closest(".big-screen")).not.toBeNull();
      // The field has its own box and the bar a row of its own under it, with the switches of the page header,
      // which is hidden in a round (index.css): nothing on the bar covers the field (#255)
      expect(field).toHaveClass("field--boxed");
      const bar = field.closest(".big-screen")!.querySelector<HTMLElement>(".game__bar")!;
      expect(within(bar).getByRole("button", { name: "Menu" })).toBeInTheDocument();
      expect(within(bar).getByRole("group", { name: "Sound" })).toBeInTheDocument();
      expect(within(bar).getByRole("button", { name: /^Look: / })).toBeInTheDocument();
      expect(within(bar).getByRole("button", { name: "Full screen" })).toBeInTheDocument();

      // Bob fires straight up, and the shot comes down on his own tank
      bob.send({ type: "weapon", weapon: "baby-nuke" });
      bob.send({ type: "aim", angle: 90, power: 100 });
      bob.send({ type: "fire" });
      const result = await screen.findByRole("alert", {}, ROUND_OVER);
      expect(result).toHaveTextContent("Round 1 of 1");
      expect(result).toHaveTextContent("Ann wins");
      expect(screen.getByLabelText("Rounds won by Ann")).toHaveTextContent("1");
      expect(screen.getByLabelText("Energy of Bob")).toHaveTextContent("0");

      // It was the only round: after a while the final results are shown
      expect(await screen.findByRole("heading", { name: "Ann wins the game" }, { timeout: 8000 })).toBeInTheDocument();
      expect(screen.getByText("1 round played")).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Ann wins the game" }).closest(".big-screen")).not.toBeNull();
      expect(screen.getByLabelText("Rounds won by Bob")).toHaveTextContent("0");

      fireEvent.click(screen.getByRole("button", { name: "New game" }));
      expect(await screen.findByRole("heading", { name: "Waiting for players" }, FIND)).toBeInTheDocument();
      expect(await shownToken()).toHaveLength(6);
    });

    it("counts down Play again on the results, takes in a new player from its QR code, and starts the next game", async () => {
      await start(false, () => {
        for (let rounds = 10; rounds > 1; rounds--)
          fireEvent.click(screen.getByRole("button", { name: "Fewer rounds" }));
        chooseLive();
      });
      const ann = await join("Ann");
      const bob = await join("Bob");
      const cid = await join("Cid");
      await screen.findByText("3 of 8 players", {}, FIND);
      fireEvent.click(screen.getByRole("button", { name: "Start the game" }));
      await screen.findByRole("img", { name: "The playing field" }, FIND);
      for (const who of [bob, cid]) {
        who.send({ type: "weapon", weapon: "baby-nuke" });
        who.send({ type: "aim", angle: 90, power: 100 });
        who.send({ type: "fire" });
      }
      // Two tanks blow up, one after the other, and the result is shown for a while: 11 seconds on the CI, and longer on
      // Windows, where a timer of 50 ms takes about 62
      expect(await screen.findByRole("heading", { name: "Ann wins the game" }, { timeout: 20000 })).toBeInTheDocument();

      // The big screen counts down the time the phones have, the server's, and tells who has chosen
      const status = screen.getByRole("status", { name: "Play again" });
      expect(status).toHaveTextContent(/The next game starts in (30|29) s with those who choose Play again/);
      expect(status).toHaveTextContent("Nobody has chosen yet.");
      ann.send({ type: "again" });
      await vi.waitFor(() => expect(status).toHaveTextContent("In it: Ann."), FIND);
      // Its own New game is still there
      expect(screen.getByRole("button", { name: "New game" })).toBeInTheDocument();
      bob.send({ type: "again" });
      await vi.waitFor(() => expect(status).toHaveTextContent("In it: Ann, Bob."), FIND);

      // A new player joins the next game from the QR code on the results, and is in it at once, with no result
      const code = screen.getByRole("img", { name: "QR code for joining the next game" });
      const route = parseRoute(new URL(code.getAttribute("data-value")!).hash);
      if (route.view !== "join") throw new Error("The QR code is not for joining");
      const dee = await openController(backend, route.token, "Dee");
      clients.push(dee);
      await vi.waitFor(() => expect(status).toHaveTextContent("In it: Ann, Bob, Dee."), FIND);
      expect(screen.getAllByRole("listitem").map((item) => item.textContent)).not.toContainEqual(
        expect.stringContaining("Dee")
      );

      // Cid leaves: everyone who is left has chosen, and the next game starts with them on the same screen
      cid.send({ type: "leave" });
      await screen.findByRole("img", { name: "The playing field" }, FIND);
      expect(screen.queryByRole("heading", { name: "Ann wins the game" })).toBeNull();
      expect(screen.getByLabelText("Energy of Ann")).toHaveTextContent("100");
      expect(screen.getByLabelText("Energy of Bob")).toHaveTextContent("100");
      expect(screen.getByLabelText("Energy of Dee")).toHaveTextContent("100");
      expect(screen.queryByLabelText("Energy of Cid")).toBeNull();
    }, 30000);

    it("returns to its room when the page is opened again", async () => {
      await start();
      await join("Ann");
      await screen.findByText("Ann", {}, FIND);

      cleanup();
      render(<App apiUrl={backend.url} />);
      expect(await screen.findByText("Ann", {}, FIND)).toBeInTheDocument();
      expect(await shownToken()).toHaveLength(6);
    });

    it("has no button for test phones without the player testing mode", async () => {
      await start();
      await shownToken();
      expect(screen.queryByRole("button", { name: "Open a test phone" })).not.toBeInTheDocument();
    });

    it("opens a test phone, in the player testing mode", async () => {
      const open = vi.spyOn(window, "open").mockReturnValue(null);
      await start(true);
      const token = await shownToken();
      fireEvent.click(screen.getByRole("button", { name: "Open a test phone" }));
      fireEvent.click(screen.getByRole("button", { name: "Open a test phone" }));

      expect(open).toHaveBeenCalledTimes(2);
      const [url, name, features] = open.mock.calls[1];
      expect(String(url)).toBe(`${window.location.origin}/?device=2#/join/${token}`);
      expect(name).toBe("scorch-phone-2");
      expect(features).toContain("popup=yes,width=390");
      open.mockRestore();
    });

    it("offers a way back to the game on the front page", async () => {
      await start();
      const { room } = parseRoute(window.location.hash) as { room: string };
      cleanup();

      window.location.hash = "";
      render(<App apiUrl={backend.url} />);
      expect(screen.getByRole("link", { name: "Return to the game on this screen" })).toHaveAttribute(
        "href",
        `#/screen/${room}`
      );
    });

    it("tells that the game was lost to an update when the server is restarted for one", async () => {
      await start();
      const { port } = backend;
      await backend.restart();
      backend = await startBackend({ port, allowedOrigins: [window.location.origin, "http://localhost"] });
      expect(await screen.findByRole("heading", { name: RESTARTED }, FIND)).toBeInTheDocument();
    });

    it("tells only that the game has ended when the server goes down without telling why", async () => {
      await start();
      const { port } = backend;
      await backend.stop();
      backend = await startBackend({ port, allowedOrigins: [window.location.origin, "http://localhost"] });
      expect(await screen.findByRole("heading", { name: "This game has ended." }, FIND)).toBeInTheDocument();
    });

    it("tells when the device is not the screen of the room", async () => {
      const { room } = await openScreen(backend).then((opened) => (clients.push(opened.screen), opened));
      window.location.hash = `#/screen/${room}`;
      render(<App apiUrl={backend.url} />);

      expect(await screen.findByText("This device is not the screen of this game.", {}, FIND)).toBeInTheDocument();
    });
  });

  describe("on a phone", () => {
    let host: TestClient;
    let room: string;
    let token: string;

    beforeEach(async () => {
      ({ screen: host, room } = await openScreen(backend));
      clients.push(host);
      ({ token } = await host.next("token"));
      // Most of these tests fire without waiting for a turn
      host.send({
        type: "settings",
        settings: {
          maxPlayers: 8,
          rounds: 10,
          turns: "live",
          maxWind: 0,
          cash: 0,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: false,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false
        }
      });
      window.location.hash = `#/join/${token}`;
    });

    const joinAs = async (name: string) => {
      render(<App apiUrl={backend.url} />);
      fireEvent.change(screen.getByLabelText("Your name"), { target: { value: name } });
      const button = screen.getByRole("button", { name: "Join" });
      await vi.waitFor(() => expect(button).toBeEnabled(), FIND);
      fireEvent.click(button);
      await screen.findByRole("heading", { name }, FIND);
    };

    it("joins the game with a name and becomes a controller", async () => {
      await joinAs("Ann");

      expect(parseRoute(window.location.hash)).toEqual({ view: "controller", room });
      expect(loadPlayerKey(room)).toHaveLength(22);
      expect(screen.getByText("Waiting for the game to start…")).toBeInTheDocument();
      expect(screen.getByText("Ann (you)")).toBeInTheDocument();
    });

    it("joins with the tank the player chose, and remembers it", async () => {
      render(<App apiUrl={backend.url} />);
      fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Ann" } });
      fireEvent.click(screen.getByRole("button", { name: "Half-track" }));
      expect(screen.getByRole("button", { name: "Half-track" })).toHaveAttribute("aria-pressed", "true");
      const button = screen.getByRole("button", { name: "Join" });
      await vi.waitFor(() => expect(button).toBeEnabled(), FIND);
      fireEvent.click(button);
      await screen.findByRole("heading", { name: "Ann" }, FIND);

      await vi.waitFor(() => {
        const rooms = host.messages.filter((message) => message.type === "room");
        const last = rooms[rooms.length - 1];
        expect(last?.type === "room" && last.state.players.map((player) => player.tank)).toEqual(["halftrack"]);
      }, FIND);
      expect(loadTank()).toBe("halftrack");
    });

    it("remembers the name for the next game", async () => {
      await joinAs("Ann");
      // Leaving is asked about first: the player can change its mind
      fireEvent.click(screen.getByRole("button", { name: "Leave the game" }));
      expect(screen.getByRole("alertdialog", { name: "Leave the game?" })).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Stay" }));
      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(parseRoute(window.location.hash)).toEqual({ view: "controller", room });
      fireEvent.click(screen.getByRole("button", { name: "Leave the game" }));
      fireEvent.click(screen.getByRole("button", { name: "Leave" }));
      await vi.waitFor(() => expect(parseRoute(window.location.hash)).toEqual({ view: "home" }), FIND);
      cleanup();

      window.location.hash = `#/join/${token}`;
      render(<App apiUrl={backend.url} />);
      expect(screen.getByLabelText("Your name")).toHaveValue("Ann");
    });

    it("returns to the player it already is when the QR code is scanned again, without asking for a name", async () => {
      await joinAs("Ann");
      cleanup();

      window.location.hash = `#/join/${token}`;
      render(<App apiUrl={backend.url} />);
      expect(await screen.findByRole("heading", { name: "Ann" }, FIND)).toBeInTheDocument();
      expect(screen.queryByLabelText("Your name")).not.toBeInTheDocument();
      expect(parseRoute(window.location.hash)).toEqual({ view: "controller", room });
      // Still one player, the same one
      expect(host.messages.filter((message) => message.type === "room").pop()).toMatchObject({
        state: { players: [{ id: 0, name: "Ann", connected: true }] }
      });
    });

    it("asks for a name on a device that is a player of another game", async () => {
      await joinAs("Ann");
      cleanup();

      const other = await openScreen(backend);
      clients.push(other.screen);
      window.location.hash = `#/join/${(await other.screen.next("token")).token}`;
      render(<App apiUrl={backend.url} />);
      expect(await screen.findByLabelText("Your name", {}, FIND)).toHaveValue("Ann");
    });

    it("offers a way back to the game on the front page", async () => {
      await joinAs("Ann");
      cleanup();

      window.location.hash = "";
      render(<App apiUrl={backend.url} />);
      fireEvent.click(screen.getByRole("link", { name: "Return to your game" }));
      await vi.waitFor(() => expect(parseRoute(window.location.hash)).toEqual({ view: "controller", room }), FIND);
    });

    it("cannot join a game that has started", async () => {
      clients.push(await openController(backend, token, "Bob"), await openController(backend, token, "Cat"));
      host.send({ type: "start" });
      await host.next("field");

      render(<App apiUrl={backend.url} />);
      fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Ann" } });
      const button = screen.getByRole("button", { name: "Join" });
      await vi.waitFor(() => expect(button).toBeEnabled(), FIND);
      fireEvent.click(button);
      expect(await screen.findByRole("alert", {}, FIND)).toHaveTextContent("The game has already started.");
    });

    it("shows the others and when the game starts", async () => {
      await joinAs("Ann");
      clients.push(await openController(backend, token, "Bob"));
      expect(await screen.findByText("Bob", {}, FIND)).toBeInTheDocument();

      host.send({ type: "start" });
      expect(await screen.findByLabelText("Angle", {}, FIND)).toHaveTextContent(/^60° [→←]$/);
      expect(screen.getByLabelText("Power value")).toHaveTextContent("500");
    });

    it("chooses its team in the lobby of a game of teams, and has no teams to choose without them", async () => {
      await joinAs("Ann");
      expect(screen.queryByRole("group", { name: "Your team" })).toBeNull();
      const { settings } = (await host.next("room")).state;
      host.send({ type: "settings", settings: { ...settings, teams: "vicious" } });
      const group = await screen.findByRole("group", { name: "Your team" }, FIND);
      expect(within(group).getByRole("button", { name: "Team Vanguard" })).toHaveAttribute("aria-pressed", "true");
      fireEvent.click(within(group).getByRole("button", { name: "Team Aegis" }));
      await vi.waitFor(
        () => expect(within(group).getByRole("button", { name: "Team Aegis" })).toHaveAttribute("aria-pressed", "true"),
        FIND
      );
      // Its mark is beside its name in the list of the players
      expect(screen.getByTitle("Team Aegis").closest("li")).toHaveTextContent("Ann (you)");
      const told = host.messages.filter((message) => message.type === "room").at(-1)!;
      expect(told.state.players.map((player) => player.team)).toEqual([1]);
    });

    it("turns the turret and sets the power, also after the page is opened again", async () => {
      await joinAs("Ann");
      clients.push(await openController(backend, token, "Bob"));
      host.send({ type: "start" });
      const { field } = await host.next("field");
      const { angle } = field.tanks[0];
      await screen.findByLabelText("Angle", {}, FIND);

      fireEvent.click(screen.getByRole("button", { name: "Turn the turret left" }));
      expect(await host.next("aim")).toEqual({ type: "aim", id: 0, angle: angle + 1, power: 500 });

      // What is changed quickly is sent together, a moment later
      fireEvent.click(screen.getByRole("button", { name: "Turn the turret right" }));
      fireEvent.click(screen.getByRole("button", { name: "Turn the turret right" }));
      fireEvent.change(screen.getByLabelText("Power"), { target: { value: "800" } });
      fireEvent.click(screen.getByRole("button", { name: "More power" }));
      expect(screen.getByLabelText("Power value")).toHaveTextContent("805");
      expect(await host.next("aim")).toEqual({ type: "aim", id: 0, angle: angle - 1, power: 805 });

      cleanup();
      render(<App apiUrl={backend.url} />);
      expect(await screen.findByLabelText("Power value", {}, FIND)).toHaveTextContent("805");
      const shown = angle - 1 <= 90 ? `${angle - 1}° →` : `${180 - (angle - 1)}° ←`;
      expect(screen.getByLabelText("Angle")).toHaveTextContent(shown);
    });

    it("chooses a weapon, fires it, and shows how many are left", async () => {
      await joinAs("Ann");
      clients.push(await openController(backend, token, "Bob"));
      host.send({ type: "start" });
      // The weapon is told on a button, which opens the list of those the player has
      const weapon = await screen.findByRole("button", { name: "Weapon" }, FIND);
      expect(weapon).toHaveAttribute("data-value", "baby-missile");
      fireEvent.click(weapon);
      expect(screen.getByRole("radio", { name: "Missile × 5" })).toBeInTheDocument();
      expect(screen.getByRole("radio", { name: "Heavy Roller × 2" })).toBeInTheDocument();

      fireEvent.click(screen.getByRole("radio", { name: "Tracer × 20" }));
      const fire = screen.getByRole("button", { name: "Fire" });
      await vi.waitFor(() => expect(fire).toBeEnabled(), FIND);
      fireEvent.click(fire);
      await vi.waitFor(() => expect(weapon).toHaveTextContent(/Tracer\s*× 19/), FIND);
      expect((await host.next("shots")).shots[0].weapon).toBe("tracer");
      expect(weapon).toHaveAttribute("data-value", "tracer");

      // After a reload of the page the phone still knows what the tank has
      cleanup();
      render(<App apiUrl={backend.url} />);
      const again = await screen.findByRole("button", { name: "Weapon" }, FIND);
      await vi.waitFor(() => expect(again).toHaveTextContent(/Tracer\s*× 19/), FIND);
      expect(again).toHaveAttribute("data-value", "tracer");
    });

    it("fires, and reloads after it", async () => {
      await joinAs("Ann");
      clients.push(await openController(backend, token, "Bob"));
      host.send({ type: "start" });
      const fire = await screen.findByRole("button", { name: "Fire" }, FIND);
      await vi.waitFor(() => expect(fire).toBeEnabled(), FIND);

      // The aim that is set just before goes with the shot
      fireEvent.change(screen.getByLabelText("Power"), { target: { value: "50" } });
      fireEvent.click(screen.getByRole("button", { name: "More power" }));
      fireEvent.click(fire);

      expect(await screen.findByRole("button", { name: "Reloading…" }, FIND)).toBeDisabled();
      const { shots } = await host.next("shots");
      expect(shots).toEqual([
        { id: 1, owner: 0, weapon: "baby-missile", x: expect.any(Number), y: expect.any(Number) }
      ]);
      // At so little power the shot comes down close by
      const { x } = (await host.next("field")).field.tanks[0];
      expect(Math.abs((await host.next("explode")).x - x)).toBeLessThan(40);
    });

    it("shows the energy of the tank, and loses some of it when its own shot comes down on it", async () => {
      await joinAs("Ann");
      clients.push(await openController(backend, token, "Bob"));
      host.send({ type: "start" });
      expect(await screen.findByLabelText("Energy", {}, FIND)).toHaveTextContent("100");
      expect(screen.getByLabelText("Power")).toHaveAttribute("max", "1000");

      // Straight up at low power: the shot comes down on the tank
      const { angle } = (await host.next("field")).field.tanks[0];
      const turn = screen.getByRole("button", { name: angle < 90 ? "Turn the turret left" : "Turn the turret right" });
      for (let degrees = 30; degrees > 0; degrees--) fireEvent.click(turn);
      fireEvent.change(screen.getByLabelText("Power"), { target: { value: "100" } });
      fireEvent.click(screen.getByRole("button", { name: "Fire" }));

      await vi.waitFor(() => expect(Number(screen.getByLabelText("Energy").textContent)).toBeLessThan(100), FIND);
      const energy = Number(screen.getByLabelText("Energy").textContent);
      // The tank cannot fire harder than its energy allows any more
      expect(screen.getByLabelText("Power")).toHaveAttribute("max", String(energy * 10));
    });

    it("tells who won a round and the game", async () => {
      await joinAs("Ann");
      const bob = await openController(backend, token, "Bob");
      clients.push(bob);
      host.send({
        type: "settings",
        settings: {
          maxPlayers: 8,
          rounds: 1,
          turns: "live",
          maxWind: 0,
          cash: 0,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: false,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false
        }
      });
      host.send({ type: "start" });
      await screen.findByLabelText("Energy", {}, FIND);

      bob.send({ type: "weapon", weapon: "baby-nuke" });
      bob.send({ type: "aim", angle: 90, power: 100 });
      bob.send({ type: "fire" });
      expect(await screen.findByRole("alert", {}, ROUND_OVER)).toHaveTextContent(
        "You won the round! That was the last round."
      );
      // The round is over: the controls of the tank are gone at once, and the standings are shown
      expect(screen.queryByRole("button", { name: "Fire" })).not.toBeInTheDocument();
      expect(screen.queryByLabelText("Power")).not.toBeInTheDocument();
      expect(screen.getByLabelText("Rounds won by Ann")).toHaveTextContent("1");
      expect(await screen.findByText("You won the game!", {}, { timeout: 8000 })).toBeInTheDocument();
      expect(screen.getByLabelText("Rounds won by Ann")).toHaveTextContent("1");
      expect(screen.queryByRole("button", { name: "Fire" })).not.toBeInTheDocument();
    });

    it("tells when it is the turn of the player in the classic mode, and lets the player fire only then", async () => {
      host.send({
        type: "settings",
        settings: {
          maxPlayers: 8,
          rounds: 10,
          turns: "classic",
          maxWind: 0,
          cash: 0,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: false,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false
        }
      });
      await joinAs("Ann");
      const bob = await openController(backend, token, "Bob");
      clients.push(bob);
      host.send({ type: "start" });
      const turn = await screen.findByRole("status", { name: "Turn" }, FIND);

      if (!turn.textContent!.startsWith("Your turn")) {
        // Bob has the first turn: Ann waits until his shot is over
        expect(turn).toHaveTextContent("Bob is aiming");
        expect(screen.getByRole("button", { name: "Wait" })).toBeDisabled();
        bob.send({ type: "aim", power: 60 });
        bob.send({ type: "fire" });
      }
      await vi.waitFor(
        () => expect(screen.getByRole("status", { name: "Turn" })).toHaveTextContent(/^Your turn · 4[45]$/),
        FIND
      );

      fireEvent.change(screen.getByLabelText("Power"), { target: { value: "60" } });
      fireEvent.click(screen.getByRole("button", { name: "Fire" }));
      await vi.waitFor(
        () => expect(screen.getByRole("status", { name: "Turn" })).toHaveTextContent("Bob is aiming"),
        FIND
      );
      expect(screen.getByRole("button", { name: "Wait" })).toBeDisabled();
    });

    it("makes the player ready with the fire button in the synchronous mode, and tells who is waited for", async () => {
      host.send({ type: "settings", settings: { ...defaultSettings(), turns: "synchronous", maxWind: 0 } });
      await joinAs("Ann");
      const bob = await openController(backend, token, "Bob");
      clients.push(bob);
      host.send({ type: "start" });
      const turn = await screen.findByRole("status", { name: "Turn" }, FIND);
      // The clock comes with the state of the room, a moment after the lamp
      await vi.waitFor(() => expect(turn).toHaveTextContent(/^Set your shot and fire · \d+$/), FIND);

      fireEvent.change(screen.getByLabelText("Power"), { target: { value: "60" } });
      fireEvent.click(screen.getByRole("button", { name: "Fire" }));
      await vi.waitFor(
        () => expect(screen.getByRole("status", { name: "Turn" })).toHaveTextContent(/^Ready: waiting for 1 · \d+$/),
        FIND
      );
      expect(screen.getByRole("button", { name: "Ready" })).toBeDisabled();
      // The shot that is set stays as it is
      fireEvent.change(screen.getByLabelText("Power"), { target: { value: "700" } });
      expect(screen.getByLabelText("Power")).toHaveValue("60");

      bob.send({ type: "aim", power: 60 });
      bob.send({ type: "fire" });
      await vi.waitFor(
        () => expect(screen.getByRole("status", { name: "Turn" })).toHaveTextContent("The shots are on their way"),
        FIND
      );
      expect(screen.getByRole("button", { name: "Wait" })).toBeDisabled();
      // When both shots have landed the next ones are set
      await vi.waitFor(
        () => expect(screen.getByRole("status", { name: "Turn" })).toHaveTextContent(/^Set your shot and fire/),
        ROUND_OVER
      );
      expect(screen.getByRole("button", { name: "Fire" })).toBeEnabled();
    });

    it("says something in a speech bubble", async () => {
      await joinAs("Ann");
      clients.push(await openController(backend, token, "Bob"));
      host.send({ type: "start" });
      const field = await screen.findByLabelText("Say something", {}, FIND);

      expect(screen.getByRole("button", { name: "Say" })).toBeDisabled();
      fireEvent.change(field, { target: { value: "  Eat this!  " } });
      fireEvent.click(screen.getByRole("button", { name: "Say" }));

      expect(await host.next("say")).toEqual({ type: "say", id: 0, text: "Eat this!" });
      expect(await screen.findByText("You said: Eat this!", {}, FIND)).toBeInTheDocument();
      expect(field).toHaveValue("");

      // The next one has to wait a moment
      fireEvent.change(field, { target: { value: "And this!" } });
      expect(screen.getByRole("button", { name: "Say" })).toBeDisabled();
    });

    it("returns to the player when the page is opened again", async () => {
      await joinAs("Ann");
      cleanup();

      render(<App apiUrl={backend.url} />);
      expect(await screen.findByRole("heading", { name: "Ann" }, FIND)).toBeInTheDocument();
    });

    it("tells when the code is not valid", async () => {
      window.location.hash = "#/join/nosuchtoken";
      render(<App apiUrl={backend.url} />);
      fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Ann" } });
      const button = screen.getByRole("button", { name: "Join" });
      await vi.waitFor(() => expect(button).toBeEnabled(), FIND);
      fireEvent.click(button);

      expect(await screen.findByRole("alert", {}, FIND)).toHaveTextContent("There is no game with this code.");
    });

    it("joins with a code typed on the front page, in any case and with a space", async () => {
      window.location.hash = "";
      render(<App apiUrl={backend.url} />);
      const typed = `${token.slice(0, 3)} ${token.slice(3)}`.toUpperCase();
      // Typed in one go into the first of the boxes, as a phone may when a word is suggested
      fireEvent.change(codeBoxes()[0], { target: { value: typed } });
      fireEvent.click(screen.getByRole("button", { name: "Join" }));

      expect(parseRoute(window.location.hash)).toEqual({ view: "join", token });
      fireEvent.change(await screen.findByLabelText("Your name", {}, FIND), { target: { value: "Ann" } });
      const button = screen.getByRole("button", { name: "Join" });
      await vi.waitFor(() => expect(button).toBeEnabled(), FIND);
      fireEvent.click(button);
      expect(await screen.findByRole("heading", { name: "Ann" }, FIND)).toBeInTheDocument();
    });

    it("tells on the front page when what was typed cannot be a code", async () => {
      window.location.hash = "";
      render(<App apiUrl={backend.url} />);
      // Join waits for a whole code; 0, 1 and L are not in the codes, as they are easily mistaken
      fireEvent.change(codeBoxes()[0], { target: { value: "abc" } });
      expect(screen.getByRole("button", { name: "Join" })).toBeDisabled();
      fireEvent.change(codeBoxes()[3], { target: { value: "01l" } });
      fireEvent.click(screen.getByRole("button", { name: "Join" }));

      expect(screen.getByRole("alert")).toHaveTextContent("A code has 6 letters and digits");
      expect(parseRoute(window.location.hash)).toEqual({ view: "home" });
    });

    it("tells when the player is removed, and forgets the key", async () => {
      await joinAs("Ann");
      host.send({ type: "kick", id: 0 });

      expect(await screen.findByText("You are not in this game.", {}, FIND)).toBeInTheDocument();
      expect(loadPlayerKey(room)).toBeNull();
    });

    it("tells when the screen is away", async () => {
      await joinAs("Ann");
      host.close();
      expect(await screen.findByRole("alert", {}, FIND)).toHaveTextContent("The screen of the game is away.");
    });

    it("leaves the game", async () => {
      await joinAs("Ann");
      fireEvent.click(screen.getByRole("button", { name: "Leave the game" }));
      fireEvent.click(screen.getByRole("button", { name: "Leave" }));

      await vi.waitFor(() => expect(parseRoute(window.location.hash)).toEqual({ view: "home" }), FIND);
      expect(loadPlayerKey(room)).toBeNull();
      await vi.waitFor(async () => expect((await host.next("room")).state.players).toEqual([]), FIND);
    });

    it("tells that the game was lost to an update when the server is restarted for one", async () => {
      await joinAs("Ann");
      const { port } = backend;
      await backend.restart();
      backend = await startBackend({ port, allowedOrigins: [window.location.origin, "http://localhost"] });
      expect(await screen.findByRole("heading", { name: RESTARTED }, FIND)).toBeInTheDocument();
    });

    it("tells when there is no key for the room", async () => {
      window.location.hash = `#/controller/${room}`;
      render(<App apiUrl={backend.url} />);
      expect(await screen.findByText("You are not in this game.", {}, FIND)).toBeInTheDocument();
    });
  });

  describe("with the shop", () => {
    beforeEach(async () => {
      // A backend with the real shop: the others have none, to get from a round to the next at once
      await backend.stop();
      backend = await startBackend({
        allowedOrigins: [window.location.origin, "http://localhost"],
        rooms: { seed: 1, maxWind: 0 }
      });
    });

    it("lets a phone buy weapons before the round, and starts the round when everyone is ready", async () => {
      const { screen: host } = await openScreen(backend);
      clients.push(host);
      const { token } = await host.next("token");
      host.send({
        type: "settings",
        settings: {
          maxPlayers: 8,
          rounds: 10,
          turns: "live",
          maxWind: 0,
          cash: 10000,
          interest: 5,
          armsLevel: 4,
          traces: false,
          changingWind: false,
          suspendDirt: 0,
          walls: "none",
          scale: "normal",
          scoring: "standard",
          tunnelling: false,
          viscosity: 0,
          gravity: 0.2,
          borders: 75,
          playOrder: "random",
          sky: "random",
          bumpiness: 20,
          slope: 20,
          flattenPeaks: false,
          randomLand: false,
          scannedMountains: 20,
          hostile: true,
          bombIcon: "big",
          fieldSize: "large",
          uselessItems: false,
          extraDirt: false,
          talkingTanks: "off",
          talkProbability: 100,
          teams: "none",
          freeMarket: false
        }
      });
      window.location.hash = `#/join/${token}`;
      render(<App apiUrl={backend.url} />);
      fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Ann" } });
      const button = screen.getByRole("button", { name: "Join" });
      await vi.waitFor(() => expect(button).toBeEnabled(), FIND);
      fireEvent.click(button);
      await screen.findByRole("heading", { name: "Ann" }, FIND);
      const bob = await openController(backend, token, "Bob");
      clients.push(bob);
      host.send({ type: "start" });

      expect(await screen.findByText("The shop is open before round 1.", {}, FIND)).toBeInTheDocument();
      expect(screen.getByLabelText("Money")).toHaveTextContent("$10,000");
      // A Nuke costs more than there is
      expect(screen.getByRole("button", { name: "Buy Nuke" })).toBeDisabled();
      fireEvent.click(screen.getByRole("button", { name: "Buy Missile" }));
      await vi.waitFor(() => expect(screen.getByLabelText("Money")).toHaveTextContent("$8,125"), FIND);
      expect(await screen.findByLabelText("Own 5", {}, FIND)).toBeInTheDocument();

      // After a reload of the page the phone is still in the shop, with what it bought
      cleanup();
      render(<App apiUrl={backend.url} />);
      expect(await screen.findByLabelText("Own 5", {}, FIND)).toBeInTheDocument();
      expect(screen.getByLabelText("Money")).toHaveTextContent("$8,125");

      fireEvent.click(screen.getByRole("button", { name: "Ready" }));
      expect(await screen.findByRole("button", { name: "Waiting for the others…" }, FIND)).toBeDisabled();
      bob.send({ type: "ready" });
      fireEvent.click(await screen.findByRole("button", { name: "Weapon" }, FIND));
      expect(screen.getByRole("radio", { name: "Missile × 5" })).toBeInTheDocument();
    });

    it("goes on from the shop when the screen is a TV that a computer casts to", async () => {
      const { screen: maker, room } = await openScreen(backend);
      const created = maker.messages.find((message) => message.type === "created");
      if (created?.type !== "created") throw new Error("No room was made");
      const { token } = await maker.next("token");
      maker.close();

      // The TV: the screen page cast by a computer, which gives it the key and its commands
      const caster = Object.assign(new EventTarget(), { state: "connected", sent: [] as string[] });
      Object.assign(caster, { send: (message: string) => caster.sent.push(message), terminate: () => {} });
      const list = Object.assign(new EventTarget(), { connections: [caster] });
      Object.defineProperty(navigator, "presentation", {
        configurable: true,
        value: { receiver: { connectionList: Promise.resolve(list) } }
      });
      const tell = (data: unknown) =>
        act(() => {
          caster.dispatchEvent(Object.assign(new Event("message"), { data: JSON.stringify(data) }));
        });
      try {
        window.location.hash = `#/screen/${room}`;
        render(<App apiUrl={backend.url} />);
        await new Promise((resolve) => setTimeout(resolve, 100));
        await tell({ type: "scorch-host", room, hostKey: created.hostKey });
        await screen.findByRole("heading", { name: "Waiting for players" }, FIND);

        const ann = await openController(backend, token, "Ann");
        const bob = await openController(backend, token, "Bob");
        clients.push(ann, bob);
        await screen.findByText("2 of 8 players", {}, FIND);
        // The computer starts the game, and ends the first round with a Mass kill: then the shop opens
        await tell({ type: "scorch-command", command: { type: "start" } });
        expect(await screen.findByRole("img", { name: "The playing field" }, FIND)).toBeInTheDocument();
        await tell({ type: "scorch-command", command: { type: "massKill" } });
        expect(await screen.findByRole("heading", { name: "The shop is open" }, ROUND_OVER)).toBeInTheDocument();

        ann.send({ type: "ready" });
        bob.send({ type: "ready" });
        expect(await screen.findByRole("img", { name: "The playing field" }, FIND)).toBeInTheDocument();
        await vi.waitFor(() => expect(JSON.parse(caster.sent.at(-1)!).state.phase).toBe("playing"), FIND);
      } finally {
        Reflect.deleteProperty(navigator, "presentation");
      }
    });

    it("can be cast to a TV in a round and in the shop, not only in the lobby", async () => {
      const { screen: maker, room } = await openScreen(backend);
      const created = maker.messages.find((message) => message.type === "created");
      if (created?.type !== "created") throw new Error("No room was made");
      const { token } = await maker.next("token");
      maker.close();
      saveHostKey(room, created.hostKey);
      vi.stubGlobal("isSecureContext", true);
      vi.stubGlobal("PresentationRequest", class {});
      window.location.hash = `#/screen/${room}`;
      render(<App apiUrl={backend.url} />);
      await screen.findByRole("heading", { name: "Waiting for players" }, FIND);
      expect(screen.getByRole("button", { name: "Cast to a TV" })).toBeInTheDocument();
      const ann = await openController(backend, token, "Ann");
      const bob = await openController(backend, token, "Bob");
      clients.push(ann, bob);
      await screen.findByText("2 of 8 players", {}, FIND);
      fireEvent.click(screen.getByRole("button", { name: "Start the game" }));
      expect(await screen.findByRole("img", { name: "The playing field" }, FIND)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Cast to a TV" })).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Menu" }));
      fireEvent.click(screen.getByRole("button", { name: "Mass kill" }));
      fireEvent.click(screen.getByRole("button", { name: "Kill them all" }));
      expect(await screen.findByRole("heading", { name: "The shop is open" }, ROUND_OVER)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Cast to a TV" })).toBeInTheDocument();
    });

    it("shows the shop on the screen, with the money of the players", async () => {
      render(<App apiUrl={backend.url} />);
      const button = screen.getByRole("button", { name: "Start a hotseat game" });
      await vi.waitFor(() => expect(button).toBeEnabled(), FIND);
      fireEvent.click(button);
      const open = await screen.findByRole("button", { name: "Open the game" }, FIND);
      openGroup("Economics");
      expect(screen.getByLabelText("Cash at start")).toHaveTextContent("$0");
      fireEvent.click(screen.getByRole("button", { name: "More cash" }));
      fireEvent.click(screen.getByRole("button", { name: "More cash" }));
      expect(screen.getByLabelText("Cash at start")).toHaveTextContent("$10,000");
      fireEvent.click(open);
      await screen.findByRole("heading", { name: "Waiting for players" }, FIND);

      const ann = await join("Ann");
      const bob = await join("Bob");
      fireEvent.click(await screen.findByRole("button", { name: "Start the game" }, FIND));
      expect(await screen.findByRole("heading", { name: "The shop is open" }, FIND)).toBeInTheDocument();
      ann.send({ type: "buy", weapon: "baby-nuke" });
      await vi.waitFor(() => expect(screen.getByLabelText("Money of Ann")).toHaveTextContent("$0"), FIND);
      expect(screen.getByLabelText("Money of Bob")).toHaveTextContent("$10,000");

      ann.send({ type: "ready" });
      expect(await screen.findByText(/1 of 2 ready/, {}, FIND)).toBeInTheDocument();

      // Nobody new joins once the game has started: there is no QR code
      expect(screen.queryByRole("img", { name: "QR code for joining the game" })).toBeNull();
      bob.send({ type: "ready" });
      expect(await screen.findByRole("img", { name: "The playing field" }, FIND)).toBeInTheDocument();
    });
  });

  describe("online", () => {
    /** Starts an online game as Ann: from the front page to the lobby, and from there to the page of a new game. */
    const startOnline = async (visibility: "Anyone" | "Those with the link", rounds = 3) => {
      render(<App apiUrl={backend.url} />);
      expect(screen.getByRole("link", { name: "Play online" }).getAttribute("href")).toBe("#/online");
      await act(async () => {
        window.location.hash = "#/online";
      });
      await vi.waitFor(() => expect(screen.getByRole("heading", { name: "Online games" })).toBeInTheDocument(), FIND);
      expect(screen.getByRole("link", { name: "Create a game" }).getAttribute("href")).toBe("#/online/new");
      await act(async () => {
        window.location.hash = "#/online/new";
      });
      await screen.findByRole("heading", { name: "New online game" }, FIND);
      fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Ann" } });
      fireEvent.click(screen.getByRole("button", { name: visibility }));
      // The settings are chosen before the game is created.
      openGroup("Play options");
      fireEvent.click(screen.getByRole("button", { name: "Live" }));
      openGroup("Landscape");
      for (let clicks = 0; clicks < 4; clicks++) fireEvent.click(screen.getByRole("button", { name: "Less wind" }));
      openGroup("Game");
      for (let clicks = 0; clicks < 10 - rounds; clicks++)
        fireEvent.click(screen.getByRole("button", { name: "Fewer rounds" }));
      expect(screen.getByLabelText("Rounds")).toHaveTextContent(String(rounds));
      const button = screen.getByRole("button", { name: "Start an online game" });
      await vi.waitFor(() => expect(button).toBeEnabled(), FIND);
      fireEvent.click(button);
      await screen.findByRole("heading", { name: "Ann" }, FIND);
      const link = (await screen.findByLabelText(/link/i, {}, FIND)) as HTMLInputElement;
      const route = parseRoute(new URL(link.value).hash);
      if (route.view !== "join") throw new Error("The link is not for joining");
      return route.token;
    };

    it("starts a private game with a link, which another player joins, and plays it on one page", async () => {
      const token = await startOnline("Those with the link");
      expect(window.location.hash).toMatch(/^#\/play\//);
      expect(screen.getByText(/only those who have the link or the code can join/)).toBeInTheDocument();
      // The host has the start button, and cannot start alone. The settings are as they were chosen, and only to read.
      expect(screen.getByRole("button", { name: "Start the game" })).toBeDisabled();
      const settings = screen.getByRole("list", { name: "Settings" });
      expect(settings).toHaveTextContent("Live");
      expect(settings).toHaveTextContent("3 rounds");
      expect(settings).toHaveTextContent("no wind");
      expect(screen.queryByRole("button", { name: "Fewer rounds" })).toBeNull();

      const bob = await openController(backend, token, "Bob");
      clients.push(bob);
      expect(await screen.findByText("Bob", {}, FIND)).toBeInTheDocument();
      // The host can remove the others, not itself
      expect(screen.getByRole("button", { name: "Remove Bob" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Remove Ann" })).toBeNull();

      fireEvent.click(screen.getByRole("button", { name: "Start the game" }));

      // The field and the controls are on the same page
      expect(await screen.findByRole("img", { name: "The playing field" }, FIND)).toBeInTheDocument();
      const fire = await screen.findByRole("button", { name: "Fire" }, FIND);
      expect(screen.getByLabelText("Energy")).toHaveTextContent("100");
      expect(screen.queryByText("The screen of the game is away.")).toBeNull();
      await vi.waitFor(() => expect(fire).toBeEnabled(), FIND);

      // The controls listen to the keys from an effect, which React runs a moment after it has drawn the round that the
      // server told (#481): a key is pressed until it is heard, and the presses are counted from there
      const heard = Number(screen.getByLabelText("Power value").textContent);
      await vi.waitFor(() => {
        if (Number(screen.getByLabelText("Power value").textContent) === heard)
          fireEvent.keyDown(window, { key: "ArrowDown", shiftKey: true });
        expect(Number(screen.getByLabelText("Power value").textContent)).toBe(heard - 1);
      }, FIND);

      // The keys work as in the original: the arrows aim, with Shift finely, Tab changes the weapon, the space bar fires
      const power = Number(screen.getByLabelText("Power value").textContent);
      const angle = screen.getByLabelText("Angle").textContent;
      fireEvent.keyDown(window, { key: "ArrowUp" });
      fireEvent.keyDown(window, { key: "ArrowUp" });
      fireEvent.keyDown(window, { key: "ArrowDown", shiftKey: true });
      expect(screen.getByLabelText("Power value")).toHaveTextContent(String(power + 9));
      // They aim even when the button of the weapons has the focus, as it does after the list is closed with the keyboard
      fireEvent.keyDown(screen.getByRole("button", { name: "Weapon" }), { key: "ArrowDown" });
      expect(screen.getByLabelText("Power value")).toHaveTextContent(String(power + 4));
      fireEvent.keyDown(window, { key: "ArrowLeft" });
      expect(screen.getByLabelText("Angle").textContent).not.toBe(angle);
      // The other player is told of the aim
      let aimed = await bob.next("aim");
      while (aimed.id !== 0) aimed = await bob.next("aim");
      fireEvent.keyDown(window, { key: " " });
      expect(await screen.findByText("Projectiles in the air: 1", {}, FIND)).toBeInTheDocument();
      // The other player is told of the shot too: it shows the field as well
      expect((await bob.next("shots")).shots[0].owner).toBe(0);
      expect((await bob.next("field")).field.tanks).toHaveLength(2);
    });

    it("names the winner and starts another match from Play again with the same room and controller", async () => {
      await backend.stop();
      backend = await startBackend({
        allowedOrigins: [window.location.origin, "http://localhost"],
        rooms: { seed: 1, maxWind: 0, kit: true, shopTime: 0 }
      });
      const token = await startOnline("Anyone", 1);
      const bob = await openController(backend, token, "Bob");
      clients.push(bob);
      const originalRoute = window.location.hash;
      await screen.findByText("Bob", {}, FIND);
      fireEvent.click(screen.getByRole("button", { name: "Start the game" }));
      await screen.findByRole("img", { name: "The playing field" }, FIND);
      await bob.next("field");
      bob.send({ type: "weapon", weapon: "baby-nuke" });
      bob.send({ type: "aim", angle: 90, power: 100 });
      bob.send({ type: "fire" });

      expect(await screen.findByRole("alert", {}, ROUND_OVER)).toHaveTextContent(
        "You won the round! That was the last round."
      );
      expect(await screen.findByText("You won the game!", {}, { timeout: ROUND_PAUSE + 2000 })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Victory!" })).toBeInTheDocument();
      expect(screen.getByLabelText("Rounds won by Ann")).toHaveTextContent("1");
      // Playing again and leaving are on one row under the standings
      const again = screen.getByRole("button", { name: "Play again" });
      expect(again.parentElement).toBe(screen.getByRole("button", { name: "Leave the game" }).parentElement);
      fireEvent.click(again);

      await screen.findByRole("img", { name: "The playing field" }, FIND);
      expect(screen.queryByRole("button", { name: "Start the game" })).toBeNull();
      expect(screen.queryByText("You won the game!")).toBeNull();
      expect(window.location.hash).toBe(originalRoute);
      expect((await bob.next("field")).field.tanks.map((tank) => tank.id)).toEqual([0, 1]);
    });

    it("returns to the lobby of the online games when the game is closed because nobody joined it in time", async () => {
      await backend.stop();
      backend = await startBackend({
        allowedOrigins: [window.location.origin, "http://localhost"],
        rooms: { seed: 1, maxWind: 0, lobbyTime: 1500 }
      });
      await startOnline("Those with the link");
      expect(window.location.hash).toMatch(/^#\/play\//);
      // Nobody joins: the server closes the game, and the page does not stay on what is gone
      await vi.waitFor(() => expect(window.location.hash).toBe("#/online"), { timeout: 6000 });
      expect(await screen.findByRole("heading", { name: "Online games" }, FIND)).toBeInTheDocument();
      expect(screen.getByText("That game has ended.")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Start the game" })).toBeNull();
    });

    it("lists a public game in the lobby of others, and not a private one", async () => {
      const ann = await openClient(backend);
      clients.push(ann);
      ann.send({ type: "create", mode: "online", name: "Ann", public: true, settings: defaultSettings() });
      await ann.next("joined");
      const bea = await openClient(backend);
      clients.push(bea);
      bea.send({ type: "create", mode: "online", name: "Bea", public: false, settings: defaultSettings() });
      await bea.next("joined");

      window.location.hash = "#/online";
      render(<App apiUrl={backend.url} />);
      const join = await screen.findByRole("link", { name: "Join the game of Ann" }, FIND);
      expect(screen.getByText("1 of 8 players")).toBeInTheDocument();
      // Its settings are there to choose it by
      expect(screen.getByText(/Classic turns · 10 rounds · up to 8 players · wind up to 100/)).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: "Join the game of Bea" })).toBeNull();

      // The list can be narrowed to the games of one way of taking turns
      fireEvent.click(screen.getByRole("button", { name: "Live games" }));
      expect(screen.queryByRole("link", { name: "Join the game of Ann" })).toBeNull();
      expect(screen.getByText("There are no public games of this kind to join right now.")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Classic games" }));
      expect(screen.getByRole("link", { name: "Join the game of Ann" })).toBeInTheDocument();

      // Joining it leads to the view of an online player, through the page that asks for a name
      const { token } = await ann.next("token");
      expect(join.getAttribute("href")).toBe(`#/join/${token}`);
      cleanup();
      window.location.hash = `#/join/${token}`;
      render(<App apiUrl={backend.url} />);
      fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Cid" } });
      const button = screen.getByRole("button", { name: "Join" });
      await vi.waitFor(() => expect(button).toBeEnabled(), FIND);
      fireEvent.click(button);
      await vi.waitFor(() => expect(window.location.hash).toMatch(/^#\/play\//), FIND);
      expect(await screen.findByText("Ann starts the game.", {}, FIND)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Start the game" })).toBeNull();
    });
  });
});
