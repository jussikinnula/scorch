// @vitest-environment node
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  MAX_NAME_LENGTH,
  MAX_SAY_LENGTH,
  PROTOCOL_VERSION,
  defaultSettings,
  isClientMessage,
  isRoomSettings
} from "./protocol";

describe("isClientMessage", () => {
  it("accepts the messages of the API", () => {
    const messages = [
      { type: "ping" },
      { type: "create", mode: "hotseat" },
      { type: "host", room: "k3v9x2ab", hostKey: "Zm9v_YmFy-0" },
      { type: "join", token: "a1b2c3d4e5", name: "Sprig" },
      { type: "join", token: "a1b2c3d4e5", name: "Äiti 🙂" },
      { type: "resume", room: "k3v9x2ab", playerKey: "Zm9v_YmFy-0" },
      { type: "rejoin", token: "a1b2c3d4e5", playerKey: "Zm9v_YmFy-0" },
      { type: "leave" },
      {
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
      },
      { type: "lobby" },
      { type: "kick", id: 0 },
      { type: "start" },
      { type: "fire" },
      { type: "aim", angle: 0 },
      { type: "aim", power: 1000 },
      { type: "aim", angle: 180, power: 0 },
      { type: "say", text: "Eat this!" }
    ];
    expect(isClientMessage({ type: "weapon", weapon: "baby-nuke" })).toBe(true);
    // A player chooses any tank but the triple turret, which only computer players have
    expect(isClientMessage({ type: "join", token: "abc", name: "Ann", tank: "bunker" })).toBe(true);
    expect(isClientMessage({ type: "join", token: "abc", name: "Ann" })).toBe(true);
    expect(isClientMessage({ type: "join", token: "abc", name: "Ann", tank: "triple" })).toBe(false);
    expect(isClientMessage({ type: "join", token: "abc", name: "Ann", tank: "boat" })).toBe(false);
    // A player chooses one of the teams, in the lobby or when joining
    expect(isClientMessage({ type: "team", team: 0 })).toBe(true);
    expect(isClientMessage({ type: "team", team: 1 })).toBe(true);
    expect(isClientMessage({ type: "team", team: 2 })).toBe(false);
    expect(isClientMessage({ type: "team", team: -1 })).toBe(false);
    expect(isClientMessage({ type: "team", team: "A" })).toBe(false);
    expect(isClientMessage({ type: "team" })).toBe(false);
    expect(isClientMessage({ type: "join", token: "abc", name: "Ann", team: 1 })).toBe(true);
    expect(isClientMessage({ type: "join", token: "abc", name: "Ann", team: 4 })).toBe(false);
    expect(isClientMessage({ type: "buy", weapon: "missile" })).toBe(true);
    expect(isClientMessage({ type: "sell", weapon: "missile" })).toBe(true);
    expect(isClientMessage({ type: "sell" })).toBe(false);
    expect(isClientMessage({ type: "use", item: "battery" })).toBe(true);
    expect(isClientMessage({ type: "use" })).toBe(false);
    expect(isClientMessage({ type: "lower" })).toBe(true);
    expect(isClientMessage({ type: "retreat" })).toBe(true);
    expect(isClientMessage({ type: "massKill" })).toBe(true);
    expect(isClientMessage({ type: "parachutes", deployed: false })).toBe(true);
    expect(isClientMessage({ type: "parachutes", threshold: 100 })).toBe(true);
    expect(isClientMessage({ type: "parachutes", deployed: true, threshold: 1 })).toBe(true);
    expect(isClientMessage({ type: "parachutes" })).toBe(false);
    expect(isClientMessage({ type: "parachutes", threshold: 0 })).toBe(false);
    expect(isClientMessage({ type: "parachutes", threshold: 101 })).toBe(false);
    expect(isClientMessage({ type: "parachutes", deployed: "yes" })).toBe(false);
    expect(isClientMessage({ type: "done" })).toBe(true);
    expect(isClientMessage({ type: "fire", contact: true })).toBe(true);
    // The target of a guidance system is the id of a player or a point of the field, of numbers that are numbers
    expect(isClientMessage({ type: "fire", guidance: "lazy-boy", target: 2 })).toBe(true);
    expect(isClientMessage({ type: "fire", guidance: "lazy-boy", target: { x: 640, y: 200.5 } })).toBe(true);
    for (const target of [
      { x: 640 },
      { x: "640", y: 200 },
      { x: NaN, y: 200 },
      { x: 640, y: Infinity },
      { x: 640, y: null },
      null,
      [640, 200],
      "640,200",
      -1,
      1.5
    ]) {
      expect(isClientMessage({ type: "fire", guidance: "lazy-boy", target }), JSON.stringify(target)).toBe(false);
    }
    expect(isClientMessage({ type: "fire", contact: "yes" })).toBe(false);
    // The shield of Auto Defense is not chosen in the shop any more (version 48): it is put up in its turn
    expect(isClientMessage({ type: "defense", shield: "heavy-shield" })).toBe(false);
    expect(isClientMessage({ type: "ready" })).toBe(true);
    expect(isClientMessage({ type: "buy" })).toBe(false);
    for (const message of messages) expect(isClientMessage(message), JSON.stringify(message)).toBe(true);
  });

  it("refuses what is not a message", () => {
    for (const value of [null, undefined, "ping", 1, [], {}, { type: "nonsense" }, { type: 1 }]) {
      expect(isClientMessage(value), JSON.stringify(value)).toBe(false);
    }
  });

  it("refuses messages with missing or wrong fields", () => {
    const messages = [
      { type: "create" },
      { type: "create", mode: "online" },
      { type: "host", room: "k3v9x2ab" },
      { type: "host", room: "../etc", hostKey: "abc" },
      { type: "join", token: "a1b2c3d4e5" },
      { type: "join", token: "", name: "Sprig" },
      { type: "resume", room: "k3v9x2ab", playerKey: 1 },
      { type: "rejoin", token: "a1b2c3d4e5" },
      { type: "rejoin", playerKey: "Zm9v_YmFy-0" },
      { type: "settings" },
      {
        type: "settings",
        settings: {
          maxPlayers: 1,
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
      },
      {
        type: "settings",
        settings: {
          maxPlayers: 11,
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
      },
      { type: "settings", settings: { ...defaultSettings(), viscosity: 21 } },
      { type: "settings", settings: { ...defaultSettings(), viscosity: 2.5 } },
      { type: "settings", settings: { ...defaultSettings(), gravity: 0.25 } },
      { type: "settings", settings: { ...defaultSettings(), gravity: 20 } },
      { type: "settings", settings: { ...defaultSettings(), gravity: undefined } },
      { type: "settings", settings: { ...defaultSettings(), borders: -1 } },
      { type: "settings", settings: { ...defaultSettings(), borders: 10001 } },
      { type: "settings", settings: { ...defaultSettings(), borders: 7.5 } },
      { type: "settings", settings: { ...defaultSettings(), playOrder: "clockwise" } },
      { type: "settings", settings: { ...defaultSettings(), playOrder: undefined } },
      { type: "settings", settings: { ...defaultSettings(), sky: "volcano" } },
      { type: "settings", settings: { ...defaultSettings(), hostile: undefined } },
      { type: "settings", settings: { ...defaultSettings(), bombIcon: "huge" } },
      { type: "settings", settings: { ...defaultSettings(), fieldSize: "tiny" } },
      { type: "settings", settings: { ...defaultSettings(), fieldSize: undefined } },
      { type: "settings", settings: { ...defaultSettings(), uselessItems: "yes" } },
      { type: "settings", settings: { ...defaultSettings(), extraDirt: "yes" } },
      { type: "settings", settings: { ...defaultSettings(), talkingTanks: "humans" } },
      { type: "settings", settings: { ...defaultSettings(), talkProbability: 101 } },
      { type: "settings", settings: { ...defaultSettings(), freeMarket: "yes" } },
      { type: "settings", settings: { ...defaultSettings(), freeMarket: undefined } },
      { type: "settings", settings: { maxPlayers: 8 } },
      { type: "settings", settings: { maxPlayers: 8, rounds: 10 } },
      {
        type: "settings",
        settings: {
          maxPlayers: 8,
          rounds: 10,
          turns: "fast",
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
      },
      {
        type: "settings",
        settings: {
          maxPlayers: 8,
          rounds: 0,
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
      },
      {
        type: "settings",
        settings: {
          maxPlayers: 8,
          rounds: 1001,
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
      },
      { type: "kick" },
      { type: "kick", id: -1 },
      { type: "kick", id: 10 },
      { type: "kick", id: 1.5 }
    ];
    for (const weapon of [undefined, 5, "", "two words"])
      expect(isClientMessage({ type: "weapon", weapon })).toBe(false);
    for (const message of messages) expect(isClientMessage(message), JSON.stringify(message)).toBe(false);
  });

  it("refuses names and texts that are empty, too long or have control characters", () => {
    for (const name of ["", "   ", "a".repeat(MAX_NAME_LENGTH + 1), "two\nlines", "bell\u0007"]) {
      expect(isClientMessage({ type: "join", token: "abc", name }), JSON.stringify(name)).toBe(false);
    }
    expect(isClientMessage({ type: "join", token: "abc", name: "a".repeat(MAX_NAME_LENGTH) })).toBe(true);
    expect(isClientMessage({ type: "say", text: "a".repeat(MAX_SAY_LENGTH) })).toBe(true);
    expect(isClientMessage({ type: "say", text: "a".repeat(MAX_SAY_LENGTH + 1) })).toBe(false);
    expect(isClientMessage({ type: "say", text: " " })).toBe(false);
  });

  it("counts the length of a text in characters, not in code units", () => {
    expect(isClientMessage({ type: "join", token: "abc", name: "🙂".repeat(MAX_NAME_LENGTH) })).toBe(true);
  });

  it("refuses an aim that is empty or out of range", () => {
    const aims = [{}, { angle: -1 }, { angle: 181 }, { angle: 45.5 }, { angle: "45" }, { power: -1 }, { power: 1001 }];
    for (const aim of aims) expect(isClientMessage({ type: "aim", ...aim }), JSON.stringify(aim)).toBe(false);
    expect(isClientMessage({ type: "aim", angle: 45, power: 1001 })).toBe(false);
  });
});

describe("isRoomSettings", () => {
  it("accepts 2-10 players and 1-1000 rounds", () => {
    expect(
      isRoomSettings({
        maxPlayers: 2,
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
      })
    ).toBe(true);
    expect(
      isRoomSettings({
        maxPlayers: 2,
        rounds: 1,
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
      })
    ).toBe(true);
    expect(isRoomSettings({ maxPlayers: 2, rounds: 1 })).toBe(false);
    expect(
      isRoomSettings({
        maxPlayers: 10,
        rounds: 1000,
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
      })
    ).toBe(true);
    expect(
      isRoomSettings({
        maxPlayers: 8,
        rounds: 10,
        turns: "live",
        maxWind: 500,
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
      })
    ).toBe(true);
    for (const maxWind of [undefined, -1, 501, 0.5, "200"]) {
      expect(isRoomSettings({ maxPlayers: 8, rounds: 10, turns: "live", maxWind })).toBe(false);
    }
    for (const cash of [undefined, -5000, 1000001, 0.5]) {
      expect(isRoomSettings({ maxPlayers: 8, rounds: 10, turns: "live", maxWind: 0, cash })).toBe(false);
    }
    expect(
      isRoomSettings({
        maxPlayers: 8,
        rounds: 10,
        turns: "live",
        maxWind: 0,
        cash: 1000000,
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
      })
    ).toBe(true);
    expect(
      isRoomSettings({
        maxPlayers: 8.5,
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
      })
    ).toBe(false);
    expect(isRoomSettings({ maxPlayers: 8, rounds: 2.5 })).toBe(false);
    expect(isRoomSettings({})).toBe(false);
    expect(isRoomSettings(null)).toBe(false);
  });
});

describe("the settings of the economy", () => {
  const settings = {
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
  };

  it("have a bumpiness and a slope of 0 to 100, and Flatten Peaks and Random Land on or off", () => {
    for (const value of [0, 20, 100]) {
      expect(isRoomSettings({ ...settings, bumpiness: value })).toBe(true);
      expect(isRoomSettings({ ...settings, slope: value })).toBe(true);
    }
    for (const value of [undefined, -1, 101, 2.5, "20"]) {
      expect(isRoomSettings({ ...settings, bumpiness: value })).toBe(false);
      expect(isRoomSettings({ ...settings, slope: value })).toBe(false);
    }
    for (const value of [undefined, "on", 1]) {
      expect(isRoomSettings({ ...settings, flattenPeaks: value })).toBe(false);
      expect(isRoomSettings({ ...settings, randomLand: value })).toBe(false);
    }
    expect(isRoomSettings({ ...settings, flattenPeaks: true, randomLand: true })).toBe(true);
  });

  it("have scanned mountains 0 to 100 per cent of the time", () => {
    for (const scannedMountains of [0, 20, 100]) expect(isRoomSettings({ ...settings, scannedMountains })).toBe(true);
    for (const scannedMountains of [undefined, -1, 101, 2.5, "20"])
      expect(isRoomSettings({ ...settings, scannedMountains })).toBe(false);
  });

  it("have a chance of 0 to 100 per cent that dirt stays in the air", () => {
    for (const suspendDirt of [0, 50, 100]) expect(isRoomSettings({ ...settings, suspendDirt })).toBe(true);
    for (const suspendDirt of [undefined, -1, 101, 2.5, "50"])
      expect(isRoomSettings({ ...settings, suspendDirt })).toBe(false);
  });

  it("have an interest of 0 to 30 per cent and an arms level of 0 to 4", () => {
    expect(isRoomSettings(settings)).toBe(true);
    expect(
      isRoomSettings({
        ...settings,
        interest: 30,
        armsLevel: 0,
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
      })
    ).toBe(true);
    for (const interest of [undefined, -1, 31, 2.5]) expect(isRoomSettings({ ...settings, interest })).toBe(false);
    for (const armsLevel of [undefined, -1, 5, 1.5])
      expect(
        isRoomSettings({ ...settings, armsLevel, traces: false, changingWind: false, suspendDirt: 0, walls: "none" })
      ).toBe(false);
  });
});

describe("the scoring of a room", () => {
  it("is one of the three modes of the original", () => {
    const settings = { ...defaultSettings() };
    for (const scoring of ["basic", "standard", "greedy"]) expect(isRoomSettings({ ...settings, scoring })).toBe(true);
    for (const scoring of [undefined, "Basic", "", 1]) expect(isRoomSettings({ ...settings, scoring })).toBe(false);
    expect(settings.scoring).toBe("standard");
  });
});

describe("the teams of a room", () => {
  it("are one of the four modes of the original, None in a new room", () => {
    const settings = { ...defaultSettings() };
    expect(settings.teams).toBe("none");
    for (const teams of ["none", "standard", "corporate", "vicious"]) {
      expect(isRoomSettings({ ...settings, teams })).toBe(true);
    }
    for (const teams of [undefined, "Standard", "", 2, true])
      expect(isRoomSettings({ ...settings, teams })).toBe(false);
  });
});

describe("the walls of a room", () => {
  const settings = {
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
  };

  it("are those of the original: one of the walls, or random or erratic", () => {
    for (const walls of ["none", "concrete", "padded", "rubber", "spring", "wraparound", "random", "erratic"]) {
      expect(isRoomSettings({ ...settings, walls })).toBe(true);
    }
    for (const walls of [undefined, "wrap", "", 1]) expect(isRoomSettings({ ...settings, walls })).toBe(false);
  });
});

describe("the size of the explosions of a room", () => {
  it("is normal, medium or large", () => {
    const settings = defaultSettings();
    expect(settings.scale).toBe("normal");
    for (const scale of ["normal", "medium", "large"]) expect(isRoomSettings({ ...settings, scale })).toBe(true);
    for (const scale of [undefined, "huge", "", 2]) expect(isRoomSettings({ ...settings, scale })).toBe(false);
  });
});

describe("Extra Dirt and the Talking Tanks of a room", () => {
  it("are off at first, with a Talk Probability of 100, as in the original", () => {
    expect(defaultSettings()).toMatchObject({ extraDirt: false, talkingTanks: "off", talkProbability: 100 });
  });

  it("are on or off, one of Off, Computers and All, and a whole number from 0 to 100", () => {
    const settings = defaultSettings();
    for (const extraDirt of [true, false]) expect(isRoomSettings({ ...settings, extraDirt })).toBe(true);
    for (const extraDirt of [undefined, 1, "on"]) expect(isRoomSettings({ ...settings, extraDirt })).toBe(false);
    for (const talkingTanks of ["off", "computers", "all"]) {
      expect(isRoomSettings({ ...settings, talkingTanks })).toBe(true);
    }
    for (const talkingTanks of [undefined, "All", "", true]) {
      expect(isRoomSettings({ ...settings, talkingTanks })).toBe(false);
    }
    for (const talkProbability of [0, 37, 100]) expect(isRoomSettings({ ...settings, talkProbability })).toBe(true);
    for (const talkProbability of [undefined, -1, 101, 2.5, "50"]) {
      expect(isRoomSettings({ ...settings, talkProbability })).toBe(false);
    }
  });
});

describe("the messages of online rooms", () => {
  const settings = defaultSettings();

  it("create a room with a name, a visibility and its settings, and ask for the list", () => {
    expect(isClientMessage({ type: "create", mode: "online", name: "Ann", public: true, settings })).toBe(true);
    expect(isClientMessage({ type: "create", mode: "online", name: "Ann", public: false, settings })).toBe(true);
    expect(isClientMessage({ type: "list" })).toBe(true);
    for (const message of [
      { type: "create", mode: "online" },
      { type: "create", mode: "online", name: "Ann", settings },
      { type: "create", mode: "online", name: "Ann", public: true },
      { type: "create", mode: "online", name: "Ann", public: true, settings: { ...settings, rounds: 0 } },
      { type: "create", mode: "online", name: "", public: true, settings },
      { type: "create", mode: "online", name: "a".repeat(MAX_NAME_LENGTH + 1), public: true, settings },
      { type: "create", mode: "online", name: "Ann", public: "yes", settings },
      { type: "create", mode: "lan", name: "Ann", public: true, settings }
    ]) {
      expect(isClientMessage(message), JSON.stringify(message)).toBe(false);
    }
  });

  it("have the settings of the original as the settings of a new room, with a milder wind of our own", () => {
    expect(isRoomSettings(settings)).toBe(true);
    expect(settings).toMatchObject({ maxPlayers: 8, rounds: 10, turns: "classic", maxWind: 100, cash: 0, interest: 5 });
  });
});

describe("the turns in the settings", () => {
  it("are classic, live or synchronous, and nothing else", () => {
    for (const turns of ["classic", "live", "synchronous"]) {
      expect(isRoomSettings({ ...defaultSettings(), turns }), turns).toBe(true);
    }
    for (const turns of ["fast", "", undefined, 1]) expect(isRoomSettings({ ...defaultSettings(), turns })).toBe(false);
  });
});

describe("the version of the protocol", () => {
  /**
   * The fingerprint of the protocol of each version: of everything in protocol.ts from the limits
   * on, without the comments and the spaces.
   *
   * When this test fails, the protocol has changed. Raise PROTOCOL_VERSION by one and add the new
   * fingerprint, which the failure tells, here under the new version. Do not change the fingerprint
   * of a version that has been deployed: a client and a server of the same version must agree.
   */
  const FINGERPRINTS: Record<number, string> = {
    2: "6fd94d4f0804eed9",
    3: "33e986dc878d9fea",
    4: "d252a3503257c8fd",
    5: "81ea370a0695494a",
    6: "a1beab696b9687ab",
    7: "fa52dd71ac102570",
    8: "1c3dc1ab37d3fe99",
    9: "d842a2c0ed112fef",
    10: "95a0e636ae33ac22",
    11: "81d59318b615d6a9",
    12: "99583e162f352c17",
    13: "5a17c35ab40f7cce",
    14: "09e7913f671b6cd6",
    15: "67d3a431a0c1cceb",
    16: "e70e67cfd1f61914",
    17: "569b08b9e44fb7a5",
    18: "eb96183ab15f8f19",
    19: "1ca73df82f7d10af",
    20: "47cb0534fe81ef0b",
    21: "5ca24c42938da95e",
    22: "9848a07f167b7790",
    23: "e64af98160780e5a",
    24: "ebbbaa9caf807c31",
    25: "f5e78310f1e2f3f7",
    26: "57b2fd394484bad9",
    27: "0c24cc2b6a822ba2",
    28: "1793001934f1487a",
    29: "9239e8e20d5ad8e9",
    30: "0a019f05ef8f5e9d",
    31: "ffc667103950bf1f",
    32: "ec65b7dc6a27a981",
    33: "ab9e098d1bd43d23",
    34: "a8fcd69eaa01bd36",
    35: "583f6ced0be139df",
    36: "3a509ea9f6ec0de5",
    37: "fb18acd63d136a56",
    38: "90eeb08c989bf656",
    39: "b5d80d71a3089c16",
    40: "df6e137b88ad74fc",
    41: "4a906b6375985570",
    42: "791757b5a01324bb",
    43: "26cf5432fe316411",
    44: "840ff33690e6f0ac",
    45: "54b4622bf18cd3f3",
    46: "934a68bda2d359e4",
    47: "db5d684941d733d2",
    48: "f60ac6c32435a46c",
    49: "21429c8eab6085de",
    50: "11a55af5195567d0",
    51: "8d2e47405214f1a2",
    52: "84a2c09f6d8e7dc5",
    53: "1e5b0facf06b5f53",
    54: "06ab4c3526cbbd4f"
  };

  it("is raised when the protocol changes", () => {
    const source = readFileSync(fileURLToPath(new URL("./protocol.ts", import.meta.url)), "utf8");
    const start = source.indexOf("// Limits.");
    expect(start).toBeGreaterThan(0);
    const code = source
      .slice(start)
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "")
      .replace(/\s+/g, "");
    const fingerprint = createHash("sha256").update(code).digest("hex").slice(0, 16);

    expect(
      FINGERPRINTS[PROTOCOL_VERSION],
      `The protocol is not the one of version ${PROTOCOL_VERSION}: raise PROTOCOL_VERSION and add "${fingerprint}" for the new version`
    ).toBe(fingerprint);
  });
});
