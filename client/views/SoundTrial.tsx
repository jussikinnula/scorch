import React, { useEffect, useRef, useState } from "react";

import { navigate } from "../routes";
import type { HitTrial } from "../sound/effects";
import { effects, setSound, useSound } from "../sound/sound";
import { loadHitTrial, saveHitTrial } from "../sound/trial";
import "./SoundTrial.css";

/**
 * The trial of the sounds of hits (issue 290, the page #/sounds): a shield that holds, a tank that is hit and
 * explosions that vary, each as it is now and in variants. The chosen ones are heard in the game too, in this tab.
 * Not linked from anywhere; it goes once the sounds are chosen.
 */

interface Variant {
  id: string;
  name: string;
  about: string;
}

const ZAPS: Variant[] = [
  { id: "now", name: "0 · Now", about: "The short ring of metal that a shield makes today." },
  {
    id: "arc",
    name: "A · Arc",
    about: "Bright noise that sparks on and off unevenly, over a low buzz of the mains. About 0.3 s."
  },
  {
    id: "buzz",
    name: "B · Buzz",
    about: "A hard, buzzing discharge that jumps between low pitches fast and dies away, with sparks. About 0.35 s."
  },
  {
    id: "snap",
    name: "C · Snap",
    about: "The sharp snap of a spark and a zap that falls fast, with a few sparks after it. Short, about 0.15 s."
  }
];

const CLANG_VARIANTS: Variant[] = [
  { id: "now", name: "0 · Now", about: "No sound of its own: the explosion only." },
  {
    id: "bell",
    name: "A · Bell",
    about: "Thin steel that rings bright and longest, around 380 Hz, with partials out of tune as a plate's."
  },
  {
    id: "armour",
    name: "B · Armour",
    about: "A thick hull: low and hollow, around 170 Hz, with a heavy strike, soon dull."
  },
  { id: "ping", name: "C · Ping", about: "A bar struck hard: high, around 620 Hz, and short." }
];

const VARIES: Variant[] = [
  { id: "now", name: "0 · Now", about: "Each explosion of a size as the one before it." },
  {
    id: "light",
    name: "A · A little",
    about:
      "Pitch ±8 %, length ±10 %, debris ±25 %, the rumble from another part of the noise, and the echoes of the tail ±20 %."
  },
  {
    id: "more",
    name: "B · More",
    about:
      "Pitch ±15 %, length ±20 %, debris ±40 % flying in 2 to 4 bursts, each in a band of its own, and the echoes ±30 %."
  }
];

const LEVELS = [
  { level: 0.6, name: "Soft" },
  { level: 1, name: "As made" },
  { level: 1.5, name: "Loud" }
];

/** The radius of a Missile and of a large explosion (a Heavy Roller), in pixels at the Normal scale. */
const MISSILE = 40;
const LARGE = 90;

function useTimers() {
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), []);
  return (at: number, make: () => void) => {
    if (at <= 0) make();
    else timers.current.push(window.setTimeout(make, at * 1000));
  };
}

function Row({
  variant,
  chosen,
  onChoose,
  children
}: {
  variant: Variant;
  chosen: boolean;
  onChoose: () => void;
  children: React.ReactNode;
}) {
  return (
    <li className={`sound-trial__variant${chosen ? " sound-trial__variant--chosen" : ""}`}>
      <div className="sound-trial__about">
        <strong>{variant.name}</strong>
        <span>{variant.about}</span>
      </div>
      <div className="sound-trial__buttons">
        {children}
        <button type="button" className="button" aria-pressed={chosen} onClick={onChoose}>
          {chosen ? "In use" : "Use"}
        </button>
      </div>
    </li>
  );
}

export default function SoundTrial() {
  const sound = useSound();
  const [chosen, setChosen] = useState<HitTrial>(loadHitTrial);
  const later = useTimers();

  const choose = (changed: Partial<HitTrial>) => {
    const next = { ...chosen, ...changed };
    setChosen(next);
    saveHitTrial(next);
    effects.setTrial(next);
  };

  /** Makes sounds with a trial in place of the chosen one, for them alone; then the chosen one is back. */
  const play = (trial: Partial<HitTrial>, at: number, make: () => void) =>
    later(at, () => {
      effects.touched();
      effects.setTrial({ ...chosen, ...trial });
      make();
      effects.setTrial(chosen);
    });

  return (
    <section className="view sound-trial">
      <h2>Sounds of hits</h2>
      <p className="sound-trial__note">
        A trial of the sounds of issue 290: a shield that holds, a tank that is hit, and explosions that differ from one
        another. Each is played through the same volume and limiter as in the game. <strong>Use</strong> picks one of
        each; the chosen ones are heard in the game too, in this tab, and <strong>Play a round with these</strong>{" "}
        starts a single player game.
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
          Play a round with these
        </button>
      </p>

      <h3>A shield holds: the zap</h3>
      <p className="sound-trial__note">
        A shot that a shield stops, or an explosion that takes some of a shield and leaves it up.
      </p>
      <ul className="sound-trial__list">
        {ZAPS.map((variant) => (
          <Row
            key={variant.id}
            variant={variant}
            chosen={chosen.zap === variant.id}
            onChoose={() => choose({ zap: variant.id })}
          >
            <button
              type="button"
              className="button"
              onClick={() => play({ zap: variant.id }, 0, () => effects.shieldHit())}
            >
              Play
            </button>
            <button
              type="button"
              className="button"
              onClick={() => [0, 0.5, 1, 1.5].forEach((at) => play({ zap: variant.id }, at, () => effects.shieldHit()))}
            >
              4 in a row
            </button>
          </Row>
        ))}
      </ul>

      <h3>A tank is hit: the clang</h3>
      <p className="sound-trial__note">
        On top of the explosion, louder and longer the more energy the tank lost, and a little higher or lower each
        time. A light hit takes 15 of the 100 energy, a heavy one 60.
      </p>
      <p className="sound-trial__levels">
        How loud against the explosion:{" "}
        {LEVELS.map(({ level, name }) => (
          <button
            key={level}
            type="button"
            className="button"
            aria-pressed={chosen.clangLevel === level}
            onClick={() => choose({ clangLevel: level })}
          >
            {name}
          </button>
        ))}
      </p>
      <ul className="sound-trial__list">
        {CLANG_VARIANTS.map((variant) => {
          const hit = (radius: number, damage: number, at = 0) =>
            play({ clang: variant.id }, at, () => {
              effects.explode(radius);
              effects.tankHit(damage);
            });
          return (
            <Row
              key={variant.id}
              variant={variant}
              chosen={chosen.clang === variant.id}
              onChoose={() => choose({ clang: variant.id })}
            >
              <button type="button" className="button" onClick={() => hit(MISSILE, 15)}>
                Light hit
              </button>
              <button type="button" className="button" onClick={() => hit(LARGE, 60)}>
                Heavy hit
              </button>
              <button
                type="button"
                className="button"
                onClick={() => [0, 0.8, 1.6].forEach((at) => hit(MISSILE, 30, at))}
              >
                3 in a row
              </button>
              <button
                type="button"
                className="button"
                onClick={() => play({ clang: variant.id }, 0, () => effects.tankHit(40))}
              >
                Alone
              </button>
            </Row>
          );
        })}
      </ul>

      <h3>Explosions that vary</h3>
      <p className="sound-trial__note">
        Why they sound the same now: the rumble, the loudest and longest part, is cut from the same place of the same
        second of noise every time, and its pitch and the deep tone under it are fixed for a size; and every bit of
        debris is a click of a few hundredths of a second, which the two short echoes of the tail ring at the same
        pitch, wherever it falls. Only when the bits come was left to chance, and that is not heard much.
      </p>
      <ul className="sound-trial__list">
        {VARIES.map((variant) => {
          const blast = (radius: number, at = 0) => play({ vary: variant.id }, at, () => effects.explode(radius));
          return (
            <Row
              key={variant.id}
              variant={variant}
              chosen={chosen.vary === variant.id}
              onChoose={() => choose({ vary: variant.id })}
            >
              <button type="button" className="button" onClick={() => blast(MISSILE)}>
                Missile
              </button>
              <button
                type="button"
                className="button"
                onClick={() => [0, 0.9, 1.8, 2.7, 3.6].forEach((at) => blast(MISSILE, at))}
              >
                5 in a row
              </button>
              <button type="button" className="button" onClick={() => [0, 1.6, 3.2].forEach((at) => blast(LARGE, at))}>
                3 large
              </button>
              <button
                type="button"
                className="button"
                onClick={() => Array.from({ length: 8 }, (_, i) => blast(MISSILE, i * 0.15))}
              >
                Chain of 8
              </button>
            </Row>
          );
        })}
      </ul>
    </section>
  );
}
