import React, { useEffect, useRef, useState } from "react";

import AdBanner from "../components/AdBanner";
import ViewTop from "../components/ViewTop";
import { loadTank } from "../session";
import { useMusic } from "../sound/sound";
import { createJudge, Standing } from "../tutorial/judge";
import { createMissionMatch } from "../tutorial/match";
import { Mission, MISSIONS, PLANNED } from "../tutorial/missions";
import { forgetDone, loadDone, markDone, nextMission } from "../tutorial/progress";
import Play from "./Play";

type Page = { kind: "list" } | { kind: "brief"; mission: Mission } | { kind: "play"; mission: Mission };

const numberOf = (mission: Mission) => MISSIONS.indexOf(mission) + 1;
const after = (mission: Mission): Mission | undefined => MISSIONS[MISSIONS.indexOf(mission) + 1];

interface PanelProps {
  mission: Mission;
  standing: Standing;
  onRetry: () => void;
  onNext?: () => void;
  onList: () => void;
}

/**
 * The mission over the field while it is played: what is to be done and how many shots are left, what the last
 * miss tells, and at the end whether it was done.
 */
function MissionPanel({ mission, standing, onRetry, onNext, onList }: PanelProps) {
  const { outcome, shots, feedback } = standing;
  return (
    <div className={`mission mission--${outcome}`} role="status" aria-live="polite">
      <p className="mission__title">
        Mission {numberOf(mission)}: {mission.title}
      </p>
      {outcome === "playing" && (
        <>
          <p className="mission__objective">
            {mission.objective}{" "}
            <span className="mission__shots">
              Shots left: {mission.shots - shots}/{mission.shots}
            </span>
          </p>
          {feedback && <p className="mission__feedback">{feedback}</p>}
        </>
      )}
      {outcome === "won" && (
        <p className="mission__objective">
          Target hit with {shots === 1 ? "the first shot" : `${shots} shots`}. Mission done!
        </p>
      )}
      {outcome === "failed" && (
        <>
          <p className="mission__objective">Out of shots. Try again: the field is the same as before.</p>
          {feedback && <p className="mission__feedback">{feedback}</p>}
        </>
      )}
      <p className="mission__actions">
        {outcome === "won" && onNext && (
          <button type="button" className="button button--small button--primary" onClick={onNext}>
            Next mission
          </button>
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
    </div>
  );
}

/**
 * The tutorial: missions that teach the game by playing it, one thing at a time. Each is a round of single player on
 * a field set up for it, against a target that does not fire, and is done only when what it asks has happened on the
 * field. What is done is remembered on the device.
 */
export default function Tutorial() {
  const [done, setDone] = useState(loadDone);
  const [page, setPage] = useState<Page>({ kind: "list" });
  const [match, setMatch] = useState<ReturnType<typeof createMissionMatch> | null>(null);
  const current = useRef(match);
  const [standing, setStanding] = useState<Standing | null>(null);
  // Each try has a page of its own, also when the same mission is tried again
  const [attempt, setAttempt] = useState(0);
  useEffect(() => () => current.current?.close(), []);
  useMusic("title", page.kind !== "play");

  const stop = () => {
    current.current?.close();
    current.current = null;
    setMatch(null);
    setStanding(null);
  };
  const play = (mission: Mission) => {
    stop();
    const started = createMissionMatch(mission, loadTank());
    const judge = createJudge(mission);
    setStanding(judge.standing());
    started.api.subscribe((message) => {
      if (!judge.observe(message)) return;
      const now = judge.standing();
      setStanding(now);
      if (now.outcome === "won") setDone(markDone(mission.id));
    });
    current.current = started;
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
    const next = after(page.mission);
    return (
      <Play
        key={`${match.room}-${attempt}`}
        api={match.api}
        room={match.room}
        localPlayerKey={match.playerKey}
        overlay={
          <MissionPanel
            mission={page.mission}
            standing={standing}
            onRetry={() => play(page.mission)}
            onNext={next ? () => brief(next) : undefined}
            onList={list}
          />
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
          <strong>{mission.objective}</strong> You have {mission.shots} shots.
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
        {PLANNED.map((mission) => (
          <li key={mission.id} className="tutorial__mission tutorial__mission--planned">
            <button type="button" className="button" disabled>
              {mission.title}
            </button>
            <span>{mission.objective}</span>
            <span className="tutorial__state">Coming soon</span>
          </li>
        ))}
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
      {!resume && <p className="note">All the missions so far are done. Play any of them again, or start a game.</p>}
      <AdBanner />
    </section>
  );
}
