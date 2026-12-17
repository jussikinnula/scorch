import React, { useEffect, useLayoutEffect, useMemo, useState } from "react";

import { ROUND_PAUSE, ServerMessage } from "../../shared/protocol";
import CastRemote from "../components/CastRemote";
import { Api } from "../hooks/useApiConnection";
import { fieldOf, roomOf, Scene, sceneOf } from "../leaderboardScenes";
import { formatChoice, LeaderboardTrial, parseChoice, Trial, TrialChoice } from "../leaderboardTrial";
import { navigate } from "../routes";
import { saveHostKey, savePlayerKey } from "../session";
import { effects, music } from "../sound/sound";
import Controller from "./Controller";
import Play from "./Play";
import Screen from "./Screen";
import "./leaderboardTrial.css";

/** How long the field is seen without the result before each round ends, in milliseconds. */
const BETWEEN = 900;

/** A connection with no server: what the game would be told is told by the trial. */
function scripted(choice: TrialChoice, scene: Scene) {
  const listeners = new Set<(message: ServerMessage) => void>();
  const tell = (message: ServerMessage) => listeners.forEach((listener) => listener(message));
  const field = fieldOf(choice, scene);
  const round = choice.where <= 2;
  const self = scene.before[0];
  const api: Api = {
    connected: true,
    mismatch: null,
    send: () => true,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
  return {
    api,
    /** The player and the screen are in the room. */
    enter: () => {
      tell({ type: "joined", room: "trial", id: self.id, playerKey: "trial" });
      tell({ type: "token", token: "TRIAL2" });
      const phase = round ? "playing" : choice.where === 3 ? "shop" : "finished";
      tell({ type: "room", state: roomOf(choice, scene, round ? scene.before : scene.after, phase) });
      if (!round) return;
      tell({ type: "field", field });
      tell({
        type: "weapons",
        selected: "missile",
        counts: { missile: 7 },
        parachutes: { deployed: false, threshold: 0 }
      });
      tell({ type: "aim", id: self.id, angle: 60, power: 500 });
    },
    /** The round goes on as before its end: the result goes. */
    rewind: () => {
      tell({ type: "room", state: roomOf(choice, scene, scene.before, "playing") });
      tell({ type: "field", field });
      tell({ type: "energy", energy: 100, shield: 0 });
      tell({ type: "energy", energy: 64, shield: 0 });
    },
    /** The round ends: the result and the new standings are told one after the other, as the server tells them. */
    end: () => {
      tell({ type: "roundOver", round: scene.round, winner: scene.winner, team: scene.team });
      tell({ type: "room", state: roomOf(choice, scene, scene.after, "playing") });
    }
  };
}

/** The view of the game that the trial shows, with the round ending over and over (issues 317 and 335). */
export default function LeaderboardStage({ choice: text }: { choice?: string }) {
  const choice = useMemo(() => parseChoice(text), [text]);
  const scene = useMemo(() => sceneOf(choice), [choice]);
  const script = useMemo(() => {
    // Read when the views are made, and forgotten again right after: nothing of the trial stays on the device
    savePlayerKey("trial", "trial");
    saveHostKey("trial", "trial");
    return scripted(choice, scene);
  }, [choice, scene]);
  const trial = useMemo<Trial>(() => ({ choice, before: scene.before, first: scene.round === 1 }), [choice, scene]);
  const [run, setRun] = useState(0);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = choice.theme === 1 ? "night" : "day";
    root.dataset.ending = choice.ending === 1 ? "new" : "now";
    root.dataset.winner = String(choice.winner);
    root.style.setProperty("--slow", choice.speed === 1 ? "4" : "1");
    root.style.setProperty("--appears", choice.pause === 1 ? "0.8s" : "1.5s");
  });

  useEffect(() => {
    savePlayerKey("trial", null);
    saveHostKey("trial", null);
    script.enter();
    const hush = () => {
      music.want(null);
      effects.silence();
    };
    hush();
    if (choice.where > 2) return;
    let timer = 0;
    const slow = choice.speed === 1 ? 4 : 1;
    const end = () => {
      script.end();
      hush();
      timer = window.setTimeout(() => {
        script.rewind();
        timer = window.setTimeout(end, BETWEEN);
      }, ROUND_PAUSE * slow);
    };
    timer = window.setTimeout(end, run === 0 ? 1500 : BETWEEN);
    return () => window.clearTimeout(timer);
  }, [script, run]);

  const views = [
    <Play key="play" api={script.api} room="trial" localPlayerKey="trial" onSettings={() => {}} />,
    <Screen key="screen" api={script.api} room="trial" />,
    <Controller key="phone" api={script.api} room="trial" />,
    <Screen key="shop" api={script.api} room="trial" />,
    <Play key="solo-end" api={script.api} room="trial" localPlayerKey="trial" onSettings={() => {}} />,
    <Play key="online-end" api={script.api} room="trial" localPlayerKey="trial" />,
    <Screen key="screen-end" api={script.api} room="trial" />,
    <Controller key="phone-end" api={script.api} room="trial" />,
    <CastRemote
      key="remote"
      state={roomOf(choice, scene, scene.after, "finished")}
      token="TRIAL2"
      connected
      problem={null}
      onCommand={() => {}}
      onStop={() => {}}
    />
  ];
  const framed = window.parent !== window;
  return (
    <LeaderboardTrial.Provider value={trial}>
      <React.Fragment key={`${formatChoice(choice)}-${run}`}>{views[choice.where]}</React.Fragment>
      {!framed && (
        <div className="stage-keys">
          <button type="button" onClick={() => navigate({ view: "leaderboard", choice: formatChoice(choice) })}>
            Back to the choices
          </button>
          {choice.where <= 2 && (
            <button type="button" onClick={() => setRun(run + 1)}>
              Again
            </button>
          )}
        </div>
      )}
    </LeaderboardTrial.Provider>
  );
}
