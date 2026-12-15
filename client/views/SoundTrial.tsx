import React, { useEffect, useRef, useState } from "react";

import { navigate } from "../routes";
import { Blast, BLASTS, Crackle, CRACKLES, Drawn, ExplosionTrial } from "../sound/effects";
import { effects, setSound, useSound } from "../sound/sound";
import { loadTrial, saveTrial } from "../sound/trial";
import "./SoundTrial.css";

/**
 * The trial of explosions that are not alike (issue 290, the page #/sounds): as they are now and in three variants, each
 * played several times in a row with what was drawn for each told. The chosen one is heard in the game too, in this tab.
 * Not linked from anywhere; it goes once the explosions are chosen.
 */

const VARIANTS: { id: ExplosionTrial; name: string; about: string }[] = [
  { id: "now", name: "0 · Now", about: "Every explosion of a size sounds the same." },
  {
    id: "crackle",
    name: "A · The crackle varies",
    about: "The bang is as now. After it comes one of five crackles, drawn by chance and never the same twice in a row."
  },
  {
    id: "blast",
    name: "B · The bang and the crackle vary",
    about: "One of five bangs and one of five crackles: 25 pairs, and neither is the same twice in a row."
  },
  {
    id: "mixed",
    name: "C · The bang varies, with two crackles",
    about: "One of five bangs, and two different crackles one after the other: the fullest and the longest."
  }
];

const CRACKLE_NAMES: Record<Crackle, string> = {
  gravel: "Gravel",
  stones: "Stones",
  pops: "Firecrackers",
  shards: "Shards",
  rain: "Raining earth"
};
const BLAST_NAMES: Record<Blast, string> = {
  plain: "As now",
  sharp: "Sharp",
  deep: "Deep",
  double: "Double bang",
  rolling: "Rolling"
};

/** A Baby Missile, a Missile and a Heavy Roller: their radius in pixels at the Normal scale. */
const SIZES = [
  { name: "small", radius: 20, gap: 1.4 },
  { name: "medium", radius: 40, gap: 1.6 },
  { name: "large", radius: 90, gap: 2.2 }
];
const TIMES = 6;

const tell = ({ blast, crackles }: Drawn) =>
  [BLAST_NAMES[blast], ...crackles.map((crackle) => CRACKLE_NAMES[crackle])].join(" + ");

export default function SoundTrial() {
  const sound = useSound();
  const [chosen, setChosen] = useState<ExplosionTrial>(loadTrial);
  const [heard, setHeard] = useState<string[]>([]);
  const timers = useRef<number[]>([]);
  const stop = () => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
  };
  useEffect(() => stop, []);

  const choose = (trial: ExplosionTrial) => {
    setChosen(trial);
    saveTrial(trial);
    effects.setTrial(trial);
  };

  /** Makes explosions one after another, in place of those that still wait, and tells what each was. */
  const play = (count: number, gap: number, make: () => string) => {
    stop();
    setHeard([]);
    effects.touched();
    const one = () => {
      const told = make();
      setHeard((before) => [...before, told]);
    };
    one();
    for (let i = 1; i < count; i++) timers.current.push(window.setTimeout(one, i * gap * 1000));
  };

  const explode = (trial: ExplosionTrial, radius: number) => () => {
    // The variant is for this explosion alone: then the chosen one is back, for the game
    effects.setTrial(trial);
    effects.explode(radius);
    effects.setTrial(chosen);
    return trial === "now" ? "As now" : tell(effects.lastDrawn());
  };
  const explodeAs = (drawn: Drawn) => () => {
    effects.explodeAs(40, drawn);
    return tell(drawn);
  };

  return (
    <section className="view sound-trial">
      <h2>Explosions that vary</h2>
      <p className="sound-trial__note">
        A trial of issue 290. Play one of them {TIMES} times in a row to hear how one explosion differs from the next.
        All are about as loud as now. <strong>Use</strong> picks one for the game in this tab, and{" "}
        <strong>Play a round with it</strong> starts a single player game.
      </p>
      {!sound.effects && (
        <p className="sound-trial__warning">
          The effects are off.{" "}
          <button type="button" className="button" onClick={() => setSound({ effects: true })}>
            Turn them on
          </button>
        </p>
      )}
      <p>
        <button type="button" className="button button--primary" onClick={() => navigate({ view: "solo" })}>
          Play a round with it
        </button>
      </p>

      <p className="sound-trial__heard" role="status">
        <strong>Heard:</strong> {heard.map((each, i) => `${i + 1}. ${each}`).join(" · ") || "nothing yet"}
      </p>

      <ul className="sound-trial__list">
        {VARIANTS.map(({ id, name, about }) => (
          <li key={id} className={`sound-trial__variant${chosen === id ? " sound-trial__variant--chosen" : ""}`}>
            <div className="sound-trial__about">
              <strong>{name}</strong>
              <span>{about}</span>
            </div>
            <div className="sound-trial__buttons">
              {SIZES.map(({ name: size, radius, gap }) => (
                <button
                  key={size}
                  type="button"
                  className="button"
                  onClick={() => play(TIMES, gap, explode(id, radius))}
                >
                  {TIMES} {size}
                </button>
              ))}
              <button type="button" className="button" onClick={() => play(8, 0.25, explode(id, 40))}>
                Chain of 8
              </button>
              <button type="button" className="button" aria-pressed={chosen === id} onClick={() => choose(id)}>
                {chosen === id ? "In use" : "Use"}
              </button>
            </div>
          </li>
        ))}
      </ul>

      <h3>The five crackles</h3>
      <p className="sound-trial__note">Each after the bang as it is now, to hear what is drawn from.</p>
      <p className="sound-trial__levels">
        {(Object.keys(CRACKLES) as Crackle[]).map((crackle) => (
          <button
            key={crackle}
            type="button"
            className="button"
            onClick={() => play(1, 0, explodeAs({ blast: "plain", crackles: [crackle] }))}
          >
            {CRACKLE_NAMES[crackle]}
          </button>
        ))}
      </p>
      <h3>The five bangs</h3>
      <p className="sound-trial__note">Each without a crackle.</p>
      <p className="sound-trial__levels">
        {(Object.keys(BLASTS) as Blast[]).map((blast) => (
          <button
            key={blast}
            type="button"
            className="button"
            onClick={() => play(1, 0, explodeAs({ blast, crackles: [] }))}
          >
            {BLAST_NAMES[blast]}
          </button>
        ))}
      </p>
    </section>
  );
}
