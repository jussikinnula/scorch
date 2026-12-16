import React, { useState } from "react";

import {
  BOMB_ICONS,
  BombIcon,
  EXPLOSION_SCALES,
  FIELD_SIZES,
  FieldSize,
  MAX_ARMS_LEVEL,
  MAX_CASH,
  MAX_INTEREST,
  MAX_LAND,
  MAX_PLAYERS,
  MAX_ROUNDS,
  MAX_TALK_PROBABILITY,
  MAX_WIND,
  MIN_PLAYERS,
  MIN_ROUNDS,
  RoomSettings,
  SCORING_MODES,
  SKY_SETTINGS,
  SkySetting,
  TALKING_TANKS,
  TalkingTanks,
  TEAM_MODES,
  WALL_SETTINGS,
  WallSetting,
  BORDERS_STEPS,
  GRAVITIES,
  MAX_VISCOSITY,
  PLAY_ORDERS,
  WIND_STEP
} from "../../shared/protocol";
import { TEAM_MODE_NAMES } from "../../shared/teams";
import { formatMoney } from "../money";

/** The amounts of money the screen offers for the start of a game. */
const CASH_STEPS = [0, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000];

/** How much a press changes the chance that dirt stays in the air, in per cent. */
const SUSPEND_STEP = 10;

/** How much a press changes the bumpiness or the slope of the land. Our own step: the original steps by one. */
const LAND_STEP = 10;

/** How much a press changes how often a round has a scanned mountain, in per cent. Our own step. */
const MOUNTAIN_STEP = 10;

/** How much a press changes how often the tanks talk, in per cent. */
const TALK_STEP = 10;

/** The choices of Talking Tanks, as in the original. */
const TALKING_NAMES: Record<TalkingTanks, string> = { off: "Off", computers: "Computers", all: "All" };

/** The names of the skies, as in the original. */
const SKY_NAMES: Record<SkySetting, string> = {
  random: "Random",
  plain: "Plain",
  storm: "Stormy",
  stars: "Stars",
  shaded: "Shaded",
  sunset: "Sunset",
  cavern: "Cavern",
  black: "Black"
};

/** The names of the sizes of the field. */
const FIELD_SIZE_NAMES: Record<FieldSize, string> = { small: "Small", medium: "Medium", large: "Large", huge: "Huge" };

/** The names of the looks of a projectile, as in the original. */
const BOMB_ICON_NAMES: Record<BombIcon, string> = { invisible: "Invisible", small: "Small", big: "Big" };

/** The names of the walls, as in the original. */
const WALL_NAMES: Record<WallSetting, string> = {
  none: "None",
  concrete: "Concrete",
  padded: "Padded",
  rubber: "Rubber",
  spring: "Spring",
  wraparound: "Wraparound",
  random: "Random",
  erratic: "Erratic"
};

/**
 * The groups of the settings: the menus of the original, in the order of its main menu (docs/ORIGINAL.md, "Game
 * settings"). Game is the main menu itself, with the players and the rounds. The original has Sound and Hardware
 * too, which hold nothing that is a setting of a game here.
 */
type SettingsGroup = "game" | "economics" | "physics" | "landscape" | "playOptions" | "weapons";
const SETTINGS_GROUPS: [SettingsGroup, string][] = [
  ["game", "Game"],
  ["economics", "Economics"],
  ["physics", "Physics"],
  ["landscape", "Landscape"],
  ["playOptions", "Play options"],
  ["weapons", "Weapons"]
];

interface Props {
  /** The settings as they are shown: those the server last told. */
  settings: RoomSettings;
  /** How many players are in the room: the maximum cannot go below it. */
  players: number;
  solo?: boolean;
  /**
   * The settings as the host wants them: the latest that were asked for, also when the server has
   * not answered yet. A change is counted from these, so that quick clicks are counted one by one.
   */
  current: () => RoomSettings;
  change: (changed: Partial<RoomSettings>) => void;
  /**
   * Settings of the page that are not settings of a room, each where the original has its kind: after the number
   * of players in Game (who can join an online game, the computer players of single player), after the cash in
   * Economics (Computers Buy) and after the play order in Play options (Fast Computers).
   */
  game?: React.ReactNode;
  economics?: React.ReactNode;
  playOptions?: React.ReactNode;
}

/**
 * The settings of a game, for the one who sets it up to change: in the lobby of a hotseat game on
 * its screen, and on the front page when an online game is created.
 */
export default function LobbySettings({
  settings,
  players,
  current,
  change,
  solo = false,
  game,
  economics,
  playOptions
}: Props) {
  const [shown, setShown] = useState<SettingsGroup>("game");
  const setMaxPlayers = (by: number) => change({ maxPlayers: current().maxPlayers + by });
  const setRounds = (by: number) => change({ rounds: current().rounds + by });
  const setCash = (by: 1 | -1) => {
    const now = CASH_STEPS.indexOf(current().cash);
    change({ cash: CASH_STEPS[Math.min(CASH_STEPS.length - 1, Math.max(0, now + by))] });
  };
  const setMaxWind = (by: number) => change({ maxWind: current().maxWind + by });

  const groups: Record<SettingsGroup, React.ReactNode> = {
    game: (
      <>
        <div className="stepper">
          <span id="max-players">{solo ? "Computer opponents" : "Players at most"}</span>
          <button
            type="button"
            className="button button--small"
            aria-label={solo ? "Fewer computer opponents" : "Fewer players"}
            onClick={() => setMaxPlayers(-1)}
            disabled={settings.maxPlayers <= Math.max(MIN_PLAYERS, players)}
          >
            −
          </button>
          <output aria-labelledby="max-players">{settings.maxPlayers - (solo ? 1 : 0)}</output>
          <button
            type="button"
            className="button button--small"
            aria-label={solo ? "More computer opponents" : "More players"}
            onClick={() => setMaxPlayers(1)}
            disabled={settings.maxPlayers >= MAX_PLAYERS}
          >
            +
          </button>
        </div>
        {game}
        <div className="stepper">
          <span id="rounds">Rounds</span>
          <button
            type="button"
            className="button button--small"
            aria-label="Fewer rounds"
            onClick={() => setRounds(-1)}
            disabled={settings.rounds <= MIN_ROUNDS}
          >
            −
          </button>
          <output aria-labelledby="rounds">{settings.rounds}</output>
          <button
            type="button"
            className="button button--small"
            aria-label="More rounds"
            onClick={() => setRounds(1)}
            disabled={settings.rounds >= MAX_ROUNDS}
          >
            +
          </button>
        </div>
      </>
    ),
    economics: (
      <>
        <div className="stepper">
          <span id="interest">Interest</span>
          <button
            type="button"
            className="button button--small"
            aria-label="Less interest"
            onClick={() => change({ interest: current().interest - 1 })}
            disabled={settings.interest <= 0}
          >
            −
          </button>
          <output aria-labelledby="interest">{settings.interest} %</output>
          <button
            type="button"
            className="button button--small"
            aria-label="More interest"
            onClick={() => change({ interest: current().interest + 1 })}
            disabled={settings.interest >= MAX_INTEREST}
          >
            +
          </button>
        </div>
        <div className="stepper">
          <span id="cash">Cash at start</span>
          <button
            type="button"
            className="button button--small"
            aria-label="Less cash"
            onClick={() => setCash(-1)}
            disabled={settings.cash <= 0}
          >
            −
          </button>
          <output aria-labelledby="cash">{formatMoney(settings.cash)}</output>
          <button
            type="button"
            className="button button--small"
            aria-label="More cash"
            onClick={() => setCash(1)}
            disabled={settings.cash >= MAX_CASH}
          >
            +
          </button>
        </div>
        {economics}
        {/* Free Market of the Economics menu of the original: off there by default too */}
        <div className="stepper" role="group" aria-label="Free market">
          <span>Free market</span>
          <button
            type="button"
            className={`button button--small${settings.freeMarket ? "" : " button--chosen"}`}
            aria-pressed={!settings.freeMarket}
            onClick={() => change({ freeMarket: false })}
          >
            Off
          </button>
          <button
            type="button"
            className={`button button--small${settings.freeMarket ? " button--chosen" : ""}`}
            aria-pressed={settings.freeMarket}
            onClick={() => change({ freeMarket: true })}
          >
            On
          </button>
        </div>
        <div className="stepper" role="group" aria-label="Scoring">
          <span>Scoring</span>
          {SCORING_MODES.map((scoring) => (
            <button
              type="button"
              key={scoring}
              className={`button button--small${settings.scoring === scoring ? " button--chosen" : ""}`}
              aria-pressed={settings.scoring === scoring}
              onClick={() => change({ scoring })}
            >
              {{ basic: "Basic", standard: "Standard", greedy: "Greedy" }[scoring]}
            </button>
          ))}
        </div>
      </>
    ),
    physics: (
      <>
        <div className="stepper">
          <span id="air-viscosity">Air viscosity</span>
          <button
            type="button"
            className="button button--small"
            aria-label="Thinner air"
            onClick={() => change({ viscosity: Math.max(0, current().viscosity - 1) })}
            disabled={settings.viscosity <= 0}
          >
            −
          </button>
          <output aria-labelledby="air-viscosity">{settings.viscosity}</output>
          <button
            type="button"
            className="button button--small"
            aria-label="Thicker air"
            onClick={() => change({ viscosity: Math.min(MAX_VISCOSITY, current().viscosity + 1) })}
            disabled={settings.viscosity >= MAX_VISCOSITY}
          >
            +
          </button>
        </div>
        <div className="stepper">
          <span id="gravity">Gravity</span>
          <button
            type="button"
            className="button button--small"
            aria-label="Less gravity"
            onClick={() => change({ gravity: GRAVITIES[Math.max(0, GRAVITIES.indexOf(current().gravity) - 1)] })}
            disabled={settings.gravity <= GRAVITIES[0]}
          >
            −
          </button>
          <output aria-labelledby="gravity">{settings.gravity}</output>
          <button
            type="button"
            className="button button--small"
            aria-label="More gravity"
            onClick={() =>
              change({ gravity: GRAVITIES[Math.min(GRAVITIES.length - 1, GRAVITIES.indexOf(current().gravity) + 1)] })
            }
            disabled={settings.gravity >= GRAVITIES[GRAVITIES.length - 1]}
          >
            +
          </button>
        </div>
        <div className="stepper">
          <span id="suspend-dirt">Suspend dirt</span>
          <button
            type="button"
            className="button button--small"
            aria-label="Less suspended dirt"
            onClick={() => change({ suspendDirt: Math.max(0, current().suspendDirt - SUSPEND_STEP) })}
            disabled={settings.suspendDirt <= 0}
          >
            −
          </button>
          <output aria-labelledby="suspend-dirt">{settings.suspendDirt} %</output>
          <button
            type="button"
            className="button button--small"
            aria-label="More suspended dirt"
            onClick={() => change({ suspendDirt: Math.min(100, current().suspendDirt + SUSPEND_STEP) })}
            disabled={settings.suspendDirt >= 100}
          >
            +
          </button>
        </div>
        <div className="stepper">
          <span id="borders">Borders extend</span>
          <button
            type="button"
            className="button button--small"
            aria-label="Borders extend less"
            onClick={() =>
              change({ borders: [...BORDERS_STEPS].reverse().find((step) => step < current().borders) ?? 0 })
            }
            disabled={settings.borders <= BORDERS_STEPS[0]}
          >
            −
          </button>
          <output aria-labelledby="borders">{settings.borders}</output>
          <button
            type="button"
            className="button button--small"
            aria-label="Borders extend more"
            onClick={() =>
              change({
                borders:
                  BORDERS_STEPS.find((step) => step > current().borders) ?? BORDERS_STEPS[BORDERS_STEPS.length - 1]
              })
            }
            disabled={settings.borders >= BORDERS_STEPS[BORDERS_STEPS.length - 1]}
          >
            +
          </button>
        </div>
        <div className="stepper stepper--wrap" role="group" aria-label="Walls">
          <span>Walls</span>
          {WALL_SETTINGS.map((walls) => (
            <button
              type="button"
              key={walls}
              className={`button button--small${settings.walls === walls ? " button--chosen" : ""}`}
              aria-pressed={settings.walls === walls}
              onClick={() => change({ walls })}
            >
              {WALL_NAMES[walls]}
            </button>
          ))}
        </div>
      </>
    ),
    landscape: (
      <>
        <div className="stepper" role="group" aria-label="Field">
          <span>Field</span>
          {FIELD_SIZES.map((size) => (
            <button
              key={size}
              type="button"
              className={`button button--small${settings.fieldSize === size ? " button--chosen" : ""}`}
              aria-pressed={settings.fieldSize === size}
              onClick={() => change({ fieldSize: size })}
            >
              {FIELD_SIZE_NAMES[size]}
            </button>
          ))}
        </div>
        <div className="stepper stepper--wrap" role="group" aria-label="Sky">
          <span>Sky</span>
          {SKY_SETTINGS.map((sky) => (
            <button
              key={sky}
              type="button"
              className={`button button--small${settings.sky === sky ? " button--chosen" : ""}`}
              aria-pressed={settings.sky === sky}
              onClick={() => change({ sky: sky })}
            >
              {SKY_NAMES[sky]}
            </button>
          ))}
        </div>
        <div className="stepper">
          <span id="max-wind">Wind at most</span>
          <button
            type="button"
            className="button button--small"
            aria-label="Less wind"
            onClick={() => setMaxWind(-WIND_STEP)}
            disabled={settings.maxWind <= 0}
          >
            −
          </button>
          <output aria-labelledby="max-wind">{settings.maxWind === 0 ? "None" : settings.maxWind}</output>
          <button
            type="button"
            className="button button--small"
            aria-label="More wind"
            onClick={() => setMaxWind(WIND_STEP)}
            disabled={settings.maxWind >= MAX_WIND}
          >
            +
          </button>
        </div>
        <div className="stepper" role="group" aria-label="Changing wind">
          <span>Changing wind</span>
          <button
            type="button"
            className={`button button--small${settings.changingWind ? "" : " button--chosen"}`}
            aria-pressed={!settings.changingWind}
            onClick={() => change({ changingWind: false })}
          >
            Off
          </button>
          <button
            type="button"
            className={`button button--small${settings.changingWind ? " button--chosen" : ""}`}
            aria-pressed={settings.changingWind}
            onClick={() => change({ changingWind: true })}
          >
            On
          </button>
        </div>
        <div className="stepper" role="group" aria-label="Hostile environment">
          <span>Hostile environment</span>
          <button
            type="button"
            className={`button button--small${settings.hostile ? "" : " button--chosen"}`}
            aria-pressed={!settings.hostile}
            onClick={() => change({ hostile: false })}
          >
            Off
          </button>
          <button
            type="button"
            className={`button button--small${settings.hostile ? " button--chosen" : ""}`}
            aria-pressed={settings.hostile}
            onClick={() => change({ hostile: true })}
          >
            On
          </button>
        </div>
        {/* With Random Land the other three are drawn for each round, and what they are set to is not used */}
        <div className="stepper">
          <span id="bumpiness">Bumpiness</span>
          <button
            type="button"
            className="button button--small"
            aria-label="Less bumpy"
            onClick={() => change({ bumpiness: Math.max(0, current().bumpiness - LAND_STEP) })}
            disabled={settings.randomLand || settings.bumpiness <= 0}
          >
            −
          </button>
          <output aria-labelledby="bumpiness">{settings.randomLand ? "Random" : settings.bumpiness}</output>
          <button
            type="button"
            className="button button--small"
            aria-label="More bumpy"
            onClick={() => change({ bumpiness: Math.min(MAX_LAND, current().bumpiness + LAND_STEP) })}
            disabled={settings.randomLand || settings.bumpiness >= MAX_LAND}
          >
            +
          </button>
        </div>
        <div className="stepper">
          <span id="slope">Slope</span>
          <button
            type="button"
            className="button button--small"
            aria-label="Less slope"
            onClick={() => change({ slope: Math.max(0, current().slope - LAND_STEP) })}
            disabled={settings.randomLand || settings.slope <= 0}
          >
            −
          </button>
          <output aria-labelledby="slope">{settings.randomLand ? "Random" : settings.slope}</output>
          <button
            type="button"
            className="button button--small"
            aria-label="More slope"
            onClick={() => change({ slope: Math.min(MAX_LAND, current().slope + LAND_STEP) })}
            disabled={settings.randomLand || settings.slope >= MAX_LAND}
          >
            +
          </button>
        </div>
        <div className="stepper" role="group" aria-label="Flatten peaks">
          <span>Flatten peaks</span>
          <button
            type="button"
            className={`button button--small${settings.flattenPeaks ? "" : " button--chosen"}`}
            aria-pressed={!settings.flattenPeaks}
            onClick={() => change({ flattenPeaks: false })}
            disabled={settings.randomLand}
          >
            Off
          </button>
          <button
            type="button"
            className={`button button--small${settings.flattenPeaks ? " button--chosen" : ""}`}
            aria-pressed={settings.flattenPeaks}
            onClick={() => change({ flattenPeaks: true })}
            disabled={settings.randomLand}
          >
            On
          </button>
        </div>
        <div className="stepper" role="group" aria-label="Random land">
          <span>Random land</span>
          <button
            type="button"
            className={`button button--small${settings.randomLand ? "" : " button--chosen"}`}
            aria-pressed={!settings.randomLand}
            onClick={() => change({ randomLand: false })}
          >
            Off
          </button>
          <button
            type="button"
            className={`button button--small${settings.randomLand ? " button--chosen" : ""}`}
            aria-pressed={settings.randomLand}
            onClick={() => change({ randomLand: true })}
          >
            On
          </button>
        </div>
        <div className="stepper">
          <span id="scanned-mountains">Scanned mountains</span>
          <button
            type="button"
            className="button button--small"
            aria-label="Fewer scanned mountains"
            onClick={() => change({ scannedMountains: Math.max(0, current().scannedMountains - MOUNTAIN_STEP) })}
            disabled={settings.scannedMountains <= 0}
          >
            −
          </button>
          <output aria-labelledby="scanned-mountains">{settings.scannedMountains} %</output>
          <button
            type="button"
            className="button button--small"
            aria-label="More scanned mountains"
            onClick={() => change({ scannedMountains: Math.min(100, current().scannedMountains + MOUNTAIN_STEP) })}
            disabled={settings.scannedMountains >= 100}
          >
            +
          </button>
        </div>
      </>
    ),
    playOptions: (
      <>
        <div className="stepper" role="group" aria-label="Turns">
          <span>Turns</span>
          <button
            type="button"
            className={`button button--small${settings.turns === "classic" ? " button--chosen" : ""}`}
            aria-pressed={settings.turns === "classic"}
            onClick={() => change({ turns: "classic" })}
          >
            Classic
          </button>
          <button
            type="button"
            className={`button button--small${settings.turns === "live" ? " button--chosen" : ""}`}
            aria-pressed={settings.turns === "live"}
            onClick={() => change({ turns: "live" })}
          >
            Live
          </button>
          <button
            type="button"
            className={`button button--small${settings.turns === "synchronous" ? " button--chosen" : ""}`}
            aria-pressed={settings.turns === "synchronous"}
            onClick={() => change({ turns: "synchronous" })}
          >
            Synchronous
          </button>
        </div>
        <p className="note">
          {settings.turns === "classic"
            ? "Classic: one player at a time aims and fires."
            : settings.turns === "live"
              ? "Live: everyone fires whenever their tank has reloaded."
              : "Synchronous: everyone sets a shot, and the shots go off at the same time when all are ready."}
        </p>
        <div className="stepper" role="group" aria-label="Teams">
          <span>Teams</span>
          {TEAM_MODES.map((teams) => (
            <button
              type="button"
              key={teams}
              className={`button button--small${settings.teams === teams ? " button--chosen" : ""}`}
              aria-pressed={settings.teams === teams}
              onClick={() => change({ teams })}
            >
              {TEAM_MODE_NAMES[teams]}
            </button>
          ))}
        </div>
        {settings.teams !== "none" && (
          <p className="note">
            {
              {
                standard: "Standard: teams against each other. Hitting a teammate costs points.",
                corporate: "Corporate: as Standard, and a team has one bank account.",
                vicious: "Vicious: as Standard until one team is left, then everyone against everyone."
              }[settings.teams]
            }
          </p>
        )}
        {settings.turns === "classic" && (
          <div className="stepper" role="group" aria-label="Play order">
            <span>Play order</span>
            {PLAY_ORDERS.map((playOrder) => (
              <button
                type="button"
                key={playOrder}
                className={`button button--small${settings.playOrder === playOrder ? " button--chosen" : ""}`}
                aria-pressed={settings.playOrder === playOrder}
                onClick={() => change({ playOrder })}
              >
                {
                  {
                    random: "Random",
                    "losers-first": "Losers first",
                    "winners-first": "Winners first",
                    "round-robin": "Round robin"
                  }[playOrder]
                }
              </button>
            ))}
          </div>
        )}
        {playOptions}
        {/* Only single player has tanks that talk by themselves: elsewhere people play every tank, and talk for
            themselves */}
        {solo && (
          <>
            <div className="stepper" role="group" aria-label="Talking tanks">
              <span>Talking tanks</span>
              {TALKING_TANKS.map((talking) => (
                <button
                  key={talking}
                  type="button"
                  className={`button button--small${settings.talkingTanks === talking ? " button--chosen" : ""}`}
                  aria-pressed={settings.talkingTanks === talking}
                  onClick={() => change({ talkingTanks: talking })}
                >
                  {TALKING_NAMES[talking]}
                </button>
              ))}
            </div>
            {settings.talkingTanks !== "off" && (
              <div className="stepper">
                <span id="talk-probability">Talk probability</span>
                <button
                  type="button"
                  className="button button--small"
                  aria-label="Tanks talk less often"
                  onClick={() => change({ talkProbability: Math.max(0, current().talkProbability - TALK_STEP) })}
                  disabled={settings.talkProbability <= 0}
                >
                  −
                </button>
                <output aria-labelledby="talk-probability">{settings.talkProbability} %</output>
                <button
                  type="button"
                  className="button button--small"
                  aria-label="Tanks talk more often"
                  onClick={() =>
                    change({ talkProbability: Math.min(MAX_TALK_PROBABILITY, current().talkProbability + TALK_STEP) })
                  }
                  disabled={settings.talkProbability >= MAX_TALK_PROBABILITY}
                >
                  +
                </button>
              </div>
            )}
          </>
        )}
      </>
    ),
    weapons: (
      <>
        <div className="stepper">
          <span id="arms-level">Arms level</span>
          <button
            type="button"
            className="button button--small"
            aria-label="Lower arms level"
            onClick={() => change({ armsLevel: current().armsLevel - 1 })}
            disabled={settings.armsLevel <= 0}
          >
            −
          </button>
          <output aria-labelledby="arms-level">{settings.armsLevel}</output>
          <button
            type="button"
            className="button button--small"
            aria-label="Higher arms level"
            onClick={() => change({ armsLevel: current().armsLevel + 1 })}
            disabled={settings.armsLevel >= MAX_ARMS_LEVEL}
          >
            +
          </button>
        </div>
        <div className="stepper" role="group" aria-label="Bomb icon">
          <span>Bomb icon</span>
          {BOMB_ICONS.map((icon) => (
            <button
              key={icon}
              type="button"
              className={`button button--small${settings.bombIcon === icon ? " button--chosen" : ""}`}
              aria-pressed={settings.bombIcon === icon}
              onClick={() => change({ bombIcon: icon })}
            >
              {BOMB_ICON_NAMES[icon]}
            </button>
          ))}
        </div>
        <div className="stepper" role="group" aria-label="Tunneling">
          <span>Tunneling</span>
          <button
            type="button"
            className={`button button--small${settings.tunnelling ? "" : " button--chosen"}`}
            aria-pressed={!settings.tunnelling}
            onClick={() => change({ tunnelling: false })}
          >
            Off
          </button>
          <button
            type="button"
            className={`button button--small${settings.tunnelling ? " button--chosen" : ""}`}
            aria-pressed={settings.tunnelling}
            onClick={() => change({ tunnelling: true })}
          >
            On
          </button>
        </div>
        <div className="stepper" role="group" aria-label="Explosions">
          <span>Explosions</span>
          {EXPLOSION_SCALES.map((scale) => (
            <button
              type="button"
              key={scale}
              className={`button button--small${settings.scale === scale ? " button--chosen" : ""}`}
              aria-pressed={settings.scale === scale}
              onClick={() => change({ scale })}
            >
              {{ normal: "Normal", medium: "Medium", large: "Large" }[scale]}
            </button>
          ))}
        </div>
        <div className="stepper" role="group" aria-label="Trace paths">
          <span>Trace paths</span>
          <button
            type="button"
            className={`button button--small${settings.traces ? "" : " button--chosen"}`}
            aria-pressed={!settings.traces}
            onClick={() => change({ traces: false })}
          >
            Tracers only
          </button>
          <button
            type="button"
            className={`button button--small${settings.traces ? " button--chosen" : ""}`}
            aria-pressed={settings.traces}
            onClick={() => change({ traces: true })}
          >
            Every shot
          </button>
        </div>
        <div className="stepper" role="group" aria-label="Extra dirt">
          <span>Extra dirt</span>
          <button
            type="button"
            className={`button button--small${settings.extraDirt ? "" : " button--chosen"}`}
            aria-pressed={!settings.extraDirt}
            onClick={() => change({ extraDirt: false })}
          >
            Off
          </button>
          <button
            type="button"
            className={`button button--small${settings.extraDirt ? " button--chosen" : ""}`}
            aria-pressed={settings.extraDirt}
            onClick={() => change({ extraDirt: true })}
          >
            On
          </button>
        </div>
        <div className="stepper" role="group" aria-label="Useless items">
          <span>Useless items</span>
          <button
            type="button"
            className={`button button--small${settings.uselessItems ? "" : " button--chosen"}`}
            aria-pressed={!settings.uselessItems}
            onClick={() => change({ uselessItems: false })}
          >
            Hidden
          </button>
          <button
            type="button"
            className={`button button--small${settings.uselessItems ? " button--chosen" : ""}`}
            aria-pressed={settings.uselessItems}
            onClick={() => change({ uselessItems: true })}
          >
            Sold
          </button>
        </div>
      </>
    )
  };

  return (
    <div className="settings">
      {/* The groups of the original's menus are tabs, as each of its menus opens by itself */}
      <div className="settings__tabs" role="tablist" aria-label="Groups of settings">
        {SETTINGS_GROUPS.map(([group, name]) => (
          <button
            key={group}
            type="button"
            role="tab"
            id={`settings-tab-${group}`}
            aria-selected={group === shown}
            aria-controls="settings-page"
            className={`settings__tab${group === shown ? " settings__tab--chosen" : ""}`}
            onClick={() => setShown(group)}
          >
            {name}
          </button>
        ))}
      </div>
      {/* Another page is another box, so that it opens at its top and not where the last one was scrolled to (#365) */}
      <div
        key={shown}
        className="settings__page"
        role="tabpanel"
        id="settings-page"
        aria-labelledby={`settings-tab-${shown}`}
      >
        {groups[shown]}
      </div>
    </div>
  );
}
