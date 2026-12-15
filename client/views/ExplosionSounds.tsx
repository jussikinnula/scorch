import React, { useEffect, useRef, useState } from "react";

import { navigate } from "../routes";
import { EXPLOSION_VARIANTS, ExplosionVariant, loadExplosions, saveExplosions } from "../sound/explosions";
import { effects, setSound, useSound } from "../sound/sound";
import "./SoundPage.css";

/**
 * The trial of the sounds of the explosions (issue 304, the page #/explosion-sounds): as they are now and in variants
 * with a calmer crackle or none, small, medium and large, and several in a row. The chosen one is heard in the game too,
 * in this tab. Not linked from anywhere; it goes once the sound is chosen.
 */

/** A Baby Missile, a Missile and a Heavy Roller: their radius in pixels at the Normal scale. */
const SMALL = 20;
const MEDIUM = 40;
const LARGE = 90;
/** The radius of a Baby Nuke, and how long it is shown, in seconds. */
const NUKE = { radius: 80, time: 1.6 };

export default function ExplosionSounds() {
  const sound = useSound();
  const [chosen, setChosen] = useState<ExplosionVariant>(loadExplosions);
  const [heard, setHeard] = useState<{ variant: ExplosionVariant; drawn: string[] } | null>(null);
  const timers = useRef<number[]>([]);
  const stop = () => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
  };
  useEffect(() => stop, []);

  const choose = (variant: ExplosionVariant) => {
    setChosen(variant);
    saveExplosions(variant);
    effects.setExplosions(variant);
  };

  /** Makes a sound with a variant for that sound alone: then the chosen one is back, for the game. */
  const as = (variant: ExplosionVariant, make: () => void) => {
    effects.setExplosions(variant);
    make();
    effects.setExplosions(chosen);
  };

  /** Plays explosions one after another, in place of those that still wait, and tells what was drawn for each. */
  const play = (variant: ExplosionVariant, radii: number[], gap = 0) => {
    stop();
    effects.touched();
    setHeard({ variant, drawn: [] });
    const one = (radius: number) => {
      as(variant, () => effects.explode(radius));
      const drawn = effects.drawn;
      setHeard((before) => before && { ...before, drawn: [...before.drawn, drawn] });
    };
    one(radii[0]);
    radii.slice(1).forEach((radius, i) => {
      timers.current.push(window.setTimeout(() => one(radius), (i + 1) * gap * 1000));
    });
  };

  const nuke = (variant: ExplosionVariant) => {
    stop();
    effects.touched();
    setHeard(null);
    as(variant, () => effects.nuke(NUKE.radius, NUKE.time));
  };

  return (
    <section className="view sound-page">
      <h2>The sounds of the explosions</h2>
      <p>
        A trial of issue 304: less crackle after the bang, or none, and no two explosions in a row alike. All are about
        as loud as now. <strong>Use</strong> picks one for the game in this tab.
      </p>
      {!sound.effects && (
        <p className="sound-page__warning">
          The effects are off.{" "}
          <button type="button" className="button" onClick={() => setSound({ effects: true })}>
            Turn them on
          </button>
        </p>
      )}
      <p>
        <button type="button" className="button button--primary" onClick={() => navigate({ view: "solo" })}>
          Play a round with {EXPLOSION_VARIANTS.find(({ id }) => id === chosen)?.name}
        </button>
      </p>
      <ul className="sound-page__list">
        {EXPLOSION_VARIANTS.map(({ id, name, crackle, about }) => (
          <li key={id} className={`sound-page__variant${chosen === id ? " sound-page__variant--chosen" : ""}`}>
            <div className="sound-page__about">
              <span>
                <strong>{name}</strong> <em>{crackle}</em>
              </span>
              <span>{about}</span>
            </div>
            <div className="sound-page__buttons" role="group" aria-label={name}>
              <button type="button" className="button" onClick={() => play(id, [SMALL])}>
                Small
              </button>
              <button type="button" className="button" onClick={() => play(id, [MEDIUM])}>
                Medium
              </button>
              <button type="button" className="button" onClick={() => play(id, [LARGE])}>
                Large
              </button>
              <button type="button" className="button" onClick={() => play(id, Array<number>(6).fill(MEDIUM), 1.5)}>
                6 in a row
              </button>
              <button
                type="button"
                className="button"
                onClick={() => play(id, [SMALL, MEDIUM, LARGE, MEDIUM, SMALL, MEDIUM, LARGE, SMALL], 0.3)}
              >
                Fast, all sizes
              </button>
              <button type="button" className="button" onClick={() => nuke(id)}>
                Baby Nuke
              </button>
              <button type="button" className="button" aria-pressed={chosen === id} onClick={() => choose(id)}>
                {chosen === id ? "In use" : "Use"}
              </button>
            </div>
            {heard?.variant === id && id !== "now" && (
              <p className="sound-page__heard" role="status">
                {heard.drawn.map((each, i) => `${i + 1}. ${each}`).join(" · ")}
              </p>
            )}
          </li>
        ))}
      </ul>
      <p>The Baby Nuke keeps its own sound. Only the embers that crackle in it follow the variant.</p>
    </section>
  );
}
