import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { ROUND_PAUSE } from "../../shared/protocol";
import Standings from "../components/Standings";
import { sceneOf } from "../leaderboardScenes";
import {
  CHOICES,
  formatChoice,
  LeaderboardTrial,
  parseChoice,
  PROPOSED,
  SIZES,
  Trial,
  TrialChoice
} from "../leaderboardTrial";
import { navigate, toHash } from "../routes";
import "./leaderboardTrial.css";

/** Where each place is usually seen: choosing the place chooses the screen too. */
const USUAL_SIZE = [8, 9, 0, 9, 2, 2, 9, 0, 8];

const LOOK_KEYS: (keyof TrialChoice)[] = ["look", "mark", "halo", "around", "motion", "tells", "winner", "ending"];

/** A view of the game in a frame of the size of a screen, made smaller when it does not fit here. */
function Frame({ choice }: { choice: TrialChoice }) {
  const [width, height] = SIZES[choice.size];
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const fit = () =>
      setScale(
        Math.min(1, (box.current?.clientWidth || width) / width, Math.max(320, window.innerHeight - 110) / height)
      );
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [width, height]);
  return (
    <div ref={box} className="trial__box">
      <iframe
        title="The game with the choice"
        src={toHash({ view: "leaderboard", choice: formatChoice(choice), stage: true })}
        width={width}
        height={height}
        style={{ transform: `scale(${scale})`, marginBottom: -height * (1 - scale), marginRight: -width * (1 - scale) }}
      />
    </div>
  );
}

/** A list alone on a plate, which plays its change again and again. */
function Sample({ choice, run, title }: { choice: TrialChoice; run: number; title: string }) {
  const scene = useMemo(() => sceneOf(choice), [choice]);
  const trial = useMemo<Trial>(
    () => ({ choice: { ...choice, where: 0, pause: 1 }, before: scene.before, first: scene.round === 1 }),
    [choice, scene]
  );
  return (
    <figure className="trial__sample">
      <figcaption>{title}</figcaption>
      <div className="view trial__plate">
        <LeaderboardTrial.Provider value={trial}>
          <Standings
            key={run}
            players={scene.after}
            scoring={choice.happens === 6 ? "greedy" : "standard"}
            self={0}
            teams={choice.happens === 7}
          />
        </LeaderboardTrial.Provider>
      </div>
    </figure>
  );
}

/**
 * The trial of the leaderboard (issues 317 and 335): the list, the halo, how the places change, what a row tells and
 * what the winner gets are chosen apart, and seen in the game itself on every screen. Not linked from anywhere; it
 * goes when a look is chosen.
 */
export default function LeaderboardPreview({ choice: text }: { choice?: string }) {
  const choice = parseChoice(text);
  const choose = (changed: Partial<TrialChoice>) =>
    navigate({ view: "leaderboard", choice: formatChoice({ ...choice, ...changed }) }, true);
  const [run, setRun] = useState(0);
  const slow = choice.speed === 1 ? 4 : 1;
  useEffect(() => {
    const timer = window.setInterval(() => setRun((now) => now + 1), ROUND_PAUSE * slow);
    return () => window.clearInterval(timer);
  }, [slow]);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = choice.theme === 1 ? "night" : "day";
  });

  const group = ({ key, label, options }: (typeof CHOICES)[number]) => (
    <div key={key} className="trial__choice" role="group" aria-label={label}>
      <span className="trial__label">{label}</span>
      {options.map((option, index) => (
        <button
          key={option.text}
          type="button"
          className={choice[key] === index ? "trial__button trial__button--on" : "trial__button"}
          aria-pressed={choice[key] === index}
          onClick={() => choose(key === "where" ? { where: index, size: USUAL_SIZE[index] } : { [key]: index })}
        >
          {option.text}
        </button>
      ))}
    </div>
  );
  const others = (key: "look" | "halo" | "motion") => {
    const { options } = CHOICES.find((one) => one.key === key)!;
    return (
      <div className="trial__samples">
        {options.map((option, index) => (
          <Sample
            key={`${formatChoice(choice)}-${index}`}
            title={option.text}
            run={run}
            choice={{ ...choice, [key]: index }}
          />
        ))}
      </div>
    );
  };

  return (
    <section className="trial">
      <h2>Leaderboard</h2>
      <p className="trial__note">
        Issues 317 and 335. Each part is chosen apart, and the round below ends over and over with the choice, in the
        game itself. The address has the choice in it: a link to this page shows the same.
      </p>
      <div className="trial__choice">
        <a
          className="trial__button trial__button--link"
          href={toHash({ view: "leaderboard", choice: formatChoice(choice), stage: true })}
        >
          On this whole screen
        </a>
      </div>
      <div className="trial__all">
        <div>
          <div className="trial__controls">
            {CHOICES.filter(({ key }) => LOOK_KEYS.includes(key)).map(group)}
            <div className="trial__choice">
              <span className="trial__label">All at once</span>
              <button
                type="button"
                className="trial__button"
                onClick={() =>
                  choose({ look: 0, mark: 0, halo: 0, around: 0, motion: 0, tells: 0, winner: 0, ending: 0 })
                }
              >
                As now
              </button>
              <button
                type="button"
                className="trial__button"
                onClick={() => choose(Object.fromEntries(LOOK_KEYS.map((key) => [key, PROPOSED[key]])))}
              >
                As proposed
              </button>
            </div>
          </div>
          <div className="trial__controls trial__controls--scene">
            {CHOICES.filter(({ key }) => !LOOK_KEYS.includes(key)).map(group)}
          </div>
        </div>
        <Frame choice={choice} />
      </div>
      <ul className="trial__about">
        {CHOICES.flatMap(({ key, options }) =>
          options
            .filter((option) => option.about)
            .map((option) => (
              <li key={key + option.text}>
                <strong>{option.text}:</strong> {option.about}
              </li>
            ))
        )}
      </ul>
      <h3>Every list</h3>
      {others("look")}
      <h3>Every halo</h3>
      {others("halo")}
      <h3>Every change of places</h3>
      {others("motion")}
    </section>
  );
}
