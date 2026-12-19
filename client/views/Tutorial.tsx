import React, { useEffect, useRef, useState } from "react";

import { fieldSize } from "../../shared/sim/field";
import AdBanner from "../components/AdBanner";
import ViewTop from "../components/ViewTop";
import { toHash } from "../routes";
import { loadTank } from "../session";
import { useMusic } from "../sound/sound";
import { createJudge, Standing } from "../tutorial/judge";
import { createMissionMatch } from "../tutorial/match";
import { Mission, missionSettings, MISSIONS, spotOf } from "../tutorial/missions";
import { forgetDone, loadDone, markDone, nextMission } from "../tutorial/progress";
import Play from "./Play";

type Page = { kind: "list" } | { kind: "brief"; mission: Mission } | { kind: "play"; mission: Mission };

const numberOf = (mission: Mission) => MISSIONS.indexOf(mission) + 1;
const after = (mission: Mission): Mission | undefined => MISSIONS[MISSIONS.indexOf(mission) + 1];

/** The seconds until the target of the shield mission fires, counted down while the panel is shown. */
function useSecondsLeft(until: number | null) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (until === null) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [until]);
  return until === null ? null : Math.max(0, Math.ceil((until - now) / 1000));
}

/** What the panel says of how the mission goes while it is played: what is left of the shots, the fuel or the time. */
function Progress({ mission, standing }: { mission: Mission; standing: Standing }) {
  const { goal } = mission;
  const left = useSecondsLeft(
    goal.kind === "shield" && standing.startedAt !== undefined ? standing.startedAt + goal.after : null
  );
  if (mission.shots !== undefined)
    return (
      <>
        Shots left: {mission.shots - standing.shots}/{mission.shots}
      </>
    );
  if (goal.kind === "drive" && standing.fuel !== undefined) return <>Fuel left: {standing.fuel}</>;
  if (left !== null) return <>{left > 0 ? `The target fires in ${left} s` : "The target has fired"}</>;
  return null;
}

/** What the panel says when the mission is done. */
function wonText(mission: Mission, standing: Standing) {
  const { goal } = mission;
  if (goal.kind === "drive") return `You reached the mark with ${standing.fuel ?? 0} units of fuel left. Mission done!`;
  if (goal.kind === "shield") return "The shield took the hit, and your tank has all its energy. Mission done!";
  if (goal.kind === "win") return "You won the battle! You are ready for a real game.";
  return `Target hit with ${standing.shots === 1 ? "the first shot" : `${standing.shots} shots`}. Mission done!`;
}

interface PanelProps {
  mission: Mission;
  standing: Standing;
  onRetry: () => void;
  onNext?: () => void;
  onList: () => void;
}

/** The buttons of the mission: on to the next one, again, and back to the list. After the last one, a real game. */
function MissionActions({ standing, onRetry, onNext, onList }: PanelProps) {
  const { outcome } = standing;
  return (
    <p className="mission__actions">
      {outcome === "won" && onNext && (
        <button type="button" className="button button--small button--primary" onClick={onNext}>
          Next mission
        </button>
      )}
      {outcome === "won" && !onNext && (
        <a className="button button--small button--primary" href={toHash({ view: "solo" })}>
          Play single player
        </a>
      )}
      <button
        type="button"
        className={`button button--small${outcome === "failed" ? " button--primary" : ""}`}
        onClick={onRetry}
      >
        {outcome === "playing" ? "Restart" : "Play again"}
      </button>
      <button type="button" className="button button--small" onClick={onList}>
        Missions
      </button>
    </p>
  );
}

/**
 * The mission over the field while it is played: what is to be done and how much is left to do it with, what the
 * last miss tells, and at the end whether it was done.
 */
function MissionPanel(props: PanelProps) {
  const { mission, standing } = props;
  const { outcome, feedback } = standing;
  return (
    <div className={`mission mission--${outcome}`} role="status" aria-live="polite">
      <p className="mission__title">
        Mission {numberOf(mission)}: {mission.title}
      </p>
      {outcome === "playing" && (
        <p className="mission__objective">
          {mission.objective}{" "}
          <span className="mission__left">
            <Progress mission={mission} standing={standing} />
          </span>
        </p>
      )}
      {outcome === "won" && <p className="mission__objective">{wonText(mission, standing)}</p>}
      {feedback && <p className="mission__feedback">{feedback}</p>}
      <MissionActions {...props} />
    </div>
  );
}

/**
 * The tutorial: missions that teach the game by playing it, one thing at a time. Each is a round of single player on
 * a field set up for it, against a target that does not fire, or at the end a computer tank that does, and is done
 * only when what it asks has happened on the field. What is done is remembered on the device.
 */
export default function Tutorial() {
  const [done, setDone] = useState(loadDone);
  const [page, setPage] = useState<Page>({ kind: "list" });
  const [match, setMatch] = useState<ReturnType<typeof createMissionMatch> | null>(null);
  const current = useRef<{ match: ReturnType<typeof createMissionMatch>; dispose: () => void } | null>(null);
  const [standing, setStanding] = useState<Standing | null>(null);
  // Each try has a page of its own, also when the same mission is tried again
  const [attempt, setAttempt] = useState(0);
  useEffect(() => () => current.current?.dispose(), []);
  useMusic("title", page.kind !== "play");

  const stop = () => {
    current.current?.dispose();
    current.current = null;
    setMatch(null);
    setStanding(null);
  };
  const play = (mission: Mission) => {
    stop();
    const started = createMissionMatch(mission, loadTank());
    const judge = createJudge(mission, (now) => {
      setStanding(now);
      if (now.outcome === "won") setDone(markDone(mission.id));
    });
    setStanding(judge.standing());
    started.api.subscribe(judge.observe);
    current.current = {
      match: started,
      dispose: () => {
        judge.dispose();
        started.close();
      }
    };
    setMatch(started);
    setAttempt((count) => count + 1);
    setPage({ kind: "play", mission });
  };
  const brief = (mission: Mission) => {
    stop();
    setPage({ kind: "brief", mission });
  };
  const list = () => {
    stop();
    setPage({ kind: "list" });
  };

  if (page.kind === "play" && match && standing) {
    const { mission } = page;
    const next = after(mission);
    const panel: PanelProps = {
      mission,
      standing,
      onRetry: () => play(mission),
      onNext: next ? () => brief(next) : undefined,
      onList: list
    };
    return (
      <Play
        key={`${match.room}-${attempt}`}
        api={match.api}
        room={match.room}
        localPlayerKey={match.playerKey}
        marker={spotOf(mission, fieldSize(missionSettings(mission).fieldSize))}
        overlay={<MissionPanel {...panel} />}
        endActions={
          <div className="mission__end" role="status">
            {standing.outcome === "won" && <p>{wonText(mission, standing)}</p>}
            {standing.feedback && <p>{standing.feedback}</p>}
            <MissionActions {...panel} />
          </div>
        }
      />
    );
  }

  if (page.kind === "brief") {
    const { mission } = page;
    return (
      <section className="view lobby tutorial">
        <ViewTop title={`Mission ${numberOf(mission)}: ${mission.title}`} />
        {mission.brief.map((line) => (
          <p key={line}>{line}</p>
        ))}
        <p className="tutorial__objective">
          <strong>{mission.objective}</strong>
          {mission.shots !== undefined && ` You have ${mission.shots} shots.`}
        </p>
        <div className="tutorial__actions">
          <button className="button button--primary" onClick={() => play(mission)}>
            Start the mission
          </button>
          <button className="button" onClick={list}>
            All missions
          </button>
        </div>
      </section>
    );
  }

  const ids = MISSIONS.map((mission) => mission.id);
  const upNext = nextMission(ids, done);
  const resume = MISSIONS.find((mission) => mission.id === upNext);
  return (
    <section className="view lobby tutorial">
      <ViewTop title="Tutorial" />
      <p>Learn to play by doing: each mission teaches one thing, and is done when you have done it on the field.</p>
      <ol className="tutorial__missions">
        {MISSIONS.map((mission) => {
          const finished = done.includes(mission.id);
          return (
            <li key={mission.id} className={`tutorial__mission${finished ? " tutorial__mission--done" : ""}`}>
              <button type="button" className="button" onClick={() => brief(mission)}>
                {mission.title}
              </button>
              <span>{mission.objective}</span>
              <span className="tutorial__state">{finished ? "Done" : ""}</span>
            </li>
          );
        })}
      </ol>
      <div className="tutorial__actions">
        {resume && (
          <button className="button button--primary" onClick={() => brief(resume)}>
            {done.length === 0 ? "Start the tutorial" : `Continue: ${resume.title}`}
          </button>
        )}
        {done.length > 0 && (
          <button
            className="button"
            onClick={() => {
              forgetDone();
              setDone([]);
            }}
          >
            Start over
          </button>
        )}
      </div>
      {!resume && (
        <p className="note">
          All the missions are done. Play any of them again, or <a href={toHash({ view: "solo" })}>start a game</a>.
        </p>
      )}
      <AdBanner />
    </section>
  );
}
