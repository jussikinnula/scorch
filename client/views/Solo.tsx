import React, { useEffect, useRef, useState } from "react";

import { RoomSettings } from "../../shared/protocol";
import { areEven, TEAM_LIST, teamName, teamSizes } from "../../shared/teams";
import LobbySettings from "../components/LobbySettings";
import TankPicker from "../components/TankPicker";
import { TeamPicker } from "../components/TeamMark";
import { loadTank, saveTank } from "../session";
import AdBanner from "../components/AdBanner";
import { effects, useMusic } from "../sound/sound";
import { COMPUTER_KINDS, ComputerChoice, KIND_NAMES } from "../solo/aim";
import { Assignment, ComputerOptions, Control, createSoloMatch } from "../solo/match";
import { restoreSoloSetup, soloDefaults, SoloSetup } from "../solo/setup";
import SetupPresets from "../components/SetupPresets";
import { loadLastSetup, saveLastSetup, Setup } from "../setups";
import Play from "./Play";
import ViewTop from "../components/ViewTop";
import { menuLabels } from "../components/menuLabels";

/** What an opponent can be: the kinds of the original from the weakest to the strongest, and Unknown, which does not tell. */
const CHOICES: ComputerChoice[] = [...COMPUTER_KINDS, "unknown"];

/** What tells that the opponents are not all the same, in the menu that sets them all at once. */
const MIXED = "mixed";

/** What a tank can be turned over to in Reassign Players: any computer, and for the tank of the player the player. */
const COMPUTERS = CHOICES.map((choice) => ({ value: choice as string, name: KIND_NAMES[choice] }));
const WITH_PLAYER = [{ value: "human", name: "You" }, ...COMPUTERS];

const KIND_LABELS = COMPUTERS.map((computer) => computer.name);

function KindOptions() {
  return (
    <>
      {CHOICES.map((choice) => (
        <option key={choice} value={choice}>
          {KIND_NAMES[choice]}
        </option>
      ))}
    </>
  );
}

/**
 * The settings of the original about the computer players, with its names. They are not settings of
 * a room: only single player has computer players, so they stay in the browser.
 */
const COMPUTER_OPTION_NAMES: Record<keyof ComputerOptions, string> = {
  computersBuy: "Computers buy",
  fastComputers: "Fast computers"
};

export default function Solo() {
  // The last single player game of this device is set up the same way again, opponents and all (#412)
  const [last] = useState(() => loadLastSetup("solo", soloDefaults()));
  const [restored] = useState(() => restoreSoloSetup(last?.solo));
  const [settings, setSettings] = useState<RoomSettings>(() => last?.settings ?? soloDefaults());
  const [preset, setPreset] = useState(last?.preset ?? null);
  const wanted = useRef(settings);
  // One for each opponent there can be: those past the number of opponents keep what they were set to
  const [kinds, setKinds] = useState<ComputerChoice[]>(restored.kinds);
  const opponents = kinds.slice(0, settings.maxPlayers - 1);
  const same = opponents.every((kind) => kind === opponents[0]);
  const [computers, setComputers] = useState(restored.computers);
  // The team of the human and of each opponent there can be, for a game of teams: by turns the one and the other
  const [teams, setTeams] = useState<number[]>(restored.teams);
  const solo: SoloSetup = { kinds, computers, teams };
  const changeSettings = (change: Partial<RoomSettings>) => {
    wanted.current = { ...wanted.current, ...change };
    setSettings(wanted.current);
  };
  /** Puts a preset on the page, or the defaults. A preset saved in another way to play leaves the opponents as they are. */
  const apply = (setup: Setup | null) => {
    changeSettings(setup?.settings ?? soloDefaults());
    if (setup && setup.solo === undefined) return;
    const chosen = restoreSoloSetup(setup?.solo);
    setKinds(chosen.kinds);
    setComputers(chosen.computers);
    setTeams(chosen.teams);
  };
  const setTeam = (of: number, team: number) => setTeams((now) => now.map((old, at) => (at === of ? team : old)));
  const inTeams = settings.teams !== "none";
  // The teams of a game are even: as many players in both, or one more in one of them
  const sizes = teamSizes(teams.slice(0, settings.maxPlayers).map((team) => ({ team })));
  const uneven = inTeams && !areEven(sizes);
  const [tank, setTank] = useState(loadTank);
  const [match, setMatch] = useState<ReturnType<typeof createSoloMatch> | null>(null);
  const current = useRef(match);
  // What plays each tank of the game, as Reassign Players of the System Menu shows it
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [paused, setPaused] = useState(false);
  useEffect(() => () => current.current?.close(), []);
  useMusic("title", !match);

  const backToSettings = () => {
    current.current?.close();
    current.current = null;
    setMatch(null);
  };
  if (match)
    return (
      <Play
        key={match.room}
        api={match.api}
        room={match.room}
        localPlayerKey={match.playerKey}
        fastForward={match.fastComputers}
        onSettings={backToSettings}
        pause={{
          paused,
          onPause: (wanted) => {
            match.pause(wanted);
            // A roll, a dig and the tone of a flight would go on without what makes them
            if (wanted) effects.silence();
            setPaused(wanted);
          }
        }}
        reassign={{
          tanks: assignments.map(({ id, name, own, control }) => ({
            id,
            name,
            control,
            choices: own ? WITH_PLAYER : COMPUTERS
          })),
          onAssign: (id, control) => {
            match.assign(id, control as Control);
            setAssignments(match.assignments());
          }
        }}
      />
    );

  // The computer players, which have their place in the settings of the game
  const computerPlayers = (
    <div className="solo__kinds" role="group" aria-label="Computer opponents">
      <label className="solo__kind solo__kind--all">
        <span>All computers</span>
        <select
          className="weapon__select"
          data-labels={menuLabels([...(same ? [] : ["Mixed"]), ...KIND_LABELS])}
          value={same ? opponents[0] : MIXED}
          onChange={(event) => {
            const kind = event.target.value as ComputerChoice;
            setKinds((now) => now.map(() => kind));
          }}
        >
          {!same && (
            <option value={MIXED} disabled>
              Mixed
            </option>
          )}
          <KindOptions />
        </select>
      </label>
      {opponents.map((kind, index) => (
        <div key={index} className="solo__kind">
          <label className="solo__kind">
            <span>Computer {index + 1}</span>
            <select
              className="weapon__select"
              data-labels={menuLabels(KIND_LABELS)}
              value={kind}
              onChange={(event) => {
                const chosen = event.target.value as ComputerChoice;
                setKinds((now) => now.map((old, at) => (at === index ? chosen : old)));
              }}
            >
              <KindOptions />
            </select>
          </label>
          {inTeams && (
            <select
              className="weapon__select"
              aria-label={`Team of computer ${index + 1}`}
              data-labels={menuLabels(TEAM_LIST.map((_, team) => teamName(team)))}
              value={teams[index + 1]}
              onChange={(event) => setTeam(index + 1, Number(event.target.value))}
            >
              {TEAM_LIST.map((_, team) => (
                <option key={team} value={team}>
                  {teamName(team)}
                </option>
              ))}
            </select>
          )}
        </div>
      ))}
    </div>
  );
  /** A switch of the computer players: Computers Buy and Fast Computers of the original. */
  const option = (option: keyof ComputerOptions) => {
    const name = COMPUTER_OPTION_NAMES[option];
    return (
      <div key={option} className="stepper" role="group" aria-label={name}>
        <span>{name}</span>
        {[false, true].map((on) => (
          <button
            key={String(on)}
            type="button"
            className={`button button--small${computers[option] === on ? " button--chosen" : ""}`}
            aria-pressed={computers[option] === on}
            onClick={() => setComputers((now) => ({ ...now, [option]: on }))}
          >
            {on ? "On" : "Off"}
          </button>
        ))}
      </div>
    );
  };

  return (
    <section className="view lobby">
      <ViewTop title="Single player" />
      <form
        className="home__online"
        onSubmit={(event) => {
          event.preventDefault();
          if (current.current || uneven) return;
          saveTank(tank);
          saveLastSetup("solo", { settings: wanted.current, preset, solo });
          current.current = createSoloMatch(wanted.current, kinds, {
            tank,
            ...computers,
            ...(wanted.current.teams === "none" ? {} : { teams })
          });
          setAssignments(current.current.assignments());
          setMatch(current.current);
        }}
      >
        <div className="setup__choices">
          <TankPicker value={tank} onChange={setTank} />
        </div>
        <div className="screen__controls">
          <SetupPresets
            setup={{ settings, solo }}
            defaults={soloDefaults}
            chosen={preset}
            onChoose={setPreset}
            apply={apply}
          />
          {inTeams && <TeamPicker value={teams[0]} onChange={(team) => setTeam(0, team)} />}
          <LobbySettings
            settings={settings}
            players={1}
            solo
            current={() => wanted.current}
            game={computerPlayers}
            economics={option("computersBuy")}
            playOptions={option("fastComputers")}
            change={changeSettings}
          />
        </div>
        <div className="setup__start">
          {uneven && (
            <p className="note" role="alert">
              The teams must be even: {teamName(0)} has {sizes[0]} and {teamName(1)} has {sizes[1]}.
            </p>
          )}
          <button className="button button--primary" disabled={uneven}>
            Start single player
          </button>
        </div>
      </form>
      <AdBanner />
    </section>
  );
}
