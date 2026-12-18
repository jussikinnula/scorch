import React, { useEffect, useRef, useState } from "react";

import { navigate } from "../routes";
import { effects, setSound, useSound } from "../sound/sound";
import { Stereo, STEREO_SPREAD, STEREOS } from "../sound/stereo";
import "./stereoSounds.css";

/** What each way of the stereo is, as the page tells it. */
const ABOUT: Record<Stereo, { name: string; about: string }> = {
  wide: {
    name: "Wide",
    about: `Pan ${STEREO_SPREAD.wide} at the edges: clearly from the side, still heard on the far side (12 dB softer).`
  },
  narrow: {
    name: "Narrow",
    about: `Pan ${STEREO_SPREAD.narrow} at the edges: restrained, the far side 5 dB softer.`
  },
  mono: { name: "Mono", about: "Everything from the middle, as before." }
};

/** The places of the sounds that the buttons play, as shares of the width of the field. */
const LEFT = 0.03;
const MIDDLE = 0.5;
const RIGHT = 0.97;

/** The sounds that can be played at a place. */
const SOUNDS: { name: string; play: (at: number) => void }[] = [
  { name: "Shot", play: (at) => effects.launch("shot", at) },
  { name: "Explosion", play: (at) => effects.explode(60, at) },
  { name: "Tank hit", play: (at) => effects.tankHit(40, at) },
  { name: "Nuke", play: (at) => effects.nuke(120, 1.4, at) }
];

/** Plays something after a while, unless the page is left before. */
type Later = (wait: number, what: () => void) => void;

/**
 * A hidden trial of the stereo of the effects (issue 411): the same sounds at the left, in the middle and at the
 * right, and some at once, in each of the ways. What is chosen here is the setting of this device in the game too.
 */
export default function StereoSounds() {
  const sound = useSound();
  const [seen, setSeen] = useState<{ at: number; key: number }[]>([]);
  const timers = useRef<number[]>([]);
  const shown = useRef(0);

  useEffect(
    () => () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
      effects.silence();
    },
    []
  );

  /** Shows a dot for a moment where a sound is heard. */
  const show = (at: number) => {
    const key = ++shown.current;
    setSeen((now) => [...now, { at, key }]);
    timers.current.push(window.setTimeout(() => setSeen((now) => now.filter((dot) => dot.key !== key)), 700));
  };
  const later: Later = (wait, what) => {
    timers.current.push(window.setTimeout(what, wait));
  };
  const at = (place: number, play: (at: number) => void) => () => {
    effects.touched();
    show(place);
    play(place);
  };

  const sweep = () => {
    effects.touched();
    [0, 0.25, 0.5, 0.75, 1].forEach((place, i) =>
      later(i * 450, () => {
        show(place);
        effects.explode(50, place);
      })
    );
  };
  // The warheads of a MIRV come down across the field at the same moment
  const mirv = () => {
    effects.touched();
    for (const place of [0.3, 0.4, 0.5, 0.6, 0.7]) {
      show(place);
      effects.explode(40, place);
    }
  };
  // The bombs of a Funky Bomb fly out to both sides and go off one after another, and the last ball roars
  const funky = () => {
    effects.touched();
    const bombs = [0.2, 0.75, 0.35, 0.9, 0.5, 0.1, 0.65];
    show(0.5);
    bombs.forEach(() => effects.chirp(0.6, 2, 0.5));
    bombs.forEach((place, i) =>
      later(600 + i * 60, () => {
        show(place);
        effects.funkyBall(0.5, place);
      })
    );
    later(1300, () => {
      show(0.5);
      effects.nuke(110, 1.2, 0.5);
    });
  };
  // A tank drives from the left to the right, and the engine follows it
  const drive = () => {
    effects.touched();
    for (let step = 0; step <= 30; step++) {
      later(step * 80, () => {
        const place = 0.1 + (0.8 * step) / 30;
        if (step % 5 === 0) show(place);
        effects.driving("tank", place);
      });
    }
  };
  // A shot flies over the field from the left to the right: the flight tone follows it
  const flight = () => {
    effects.touched();
    setSound({ flightSounds: sound.flightSounds === "off" ? "height" : sound.flightSounds });
    for (let step = 0; step <= 40; step++) {
      later(step * 50, () => {
        const place = 0.05 + (0.9 * step) / 40;
        const high = Math.sin((Math.PI * step) / 40);
        if (step % 8 === 0) show(place);
        effects.flight(1010 + 900 * high, place);
      });
    }
    later(41 * 50, () => {
      show(0.95);
      effects.explode(40, 0.95);
    });
  };

  return (
    <section className="stereo-sounds">
      <h2>Where the sounds are heard</h2>
      <p>
        Issue 411. Choose a way, then play the sounds: with headphones, on the speakers of a phone or a laptop, and on a
        TV. The way chosen here is that of this device in the game too (System menu, under the flight sounds), so a
        round can be played with it.
      </p>
      {!sound.effects && (
        <p className="stereo-sounds__warning">
          The effects are off.{" "}
          <button type="button" className="button" onClick={() => setSound({ effects: true })}>
            Turn them on
          </button>
        </p>
      )}
      <ul className="stereo-sounds__ways" aria-label="How wide the effects are spread">
        {STEREOS.map((way) => (
          <li key={way}>
            <button
              type="button"
              className={`stereo-sounds__way${way === sound.stereo ? " stereo-sounds__way--chosen" : ""}`}
              aria-pressed={way === sound.stereo}
              onClick={() => setSound({ stereo: way })}
            >
              <strong>{ABOUT[way].name}</strong>
              <span>{ABOUT[way].about}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="stereo-sounds__field" aria-hidden="true">
        {seen.map(({ at: place, key }) => (
          <span key={key} className="stereo-sounds__dot" style={{ left: `${place * 100}%` }} />
        ))}
      </div>
      <table className="stereo-sounds__table">
        <thead>
          <tr>
            <th scope="col">Sound</th>
            <th scope="col">Left</th>
            <th scope="col">Middle</th>
            <th scope="col">Right</th>
          </tr>
        </thead>
        <tbody>
          {SOUNDS.map(({ name, play }) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              {[LEFT, MIDDLE, RIGHT].map((place, i) => (
                <td key={place}>
                  <button
                    type="button"
                    className="button button--small"
                    aria-label={`${name} ${["left", "middle", "right"][i]}`}
                    onClick={at(place, play)}
                  >
                    ▶
                  </button>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="stereo-sounds__buttons">
        <button type="button" className="button button--small" onClick={sweep}>
          Five explosions, left to right
        </button>
        <button type="button" className="button button--small" onClick={mirv}>
          MIRV: five at once
        </button>
        <button type="button" className="button button--small" onClick={funky}>
          Funky Bomb
        </button>
        <button type="button" className="button button--small" onClick={drive}>
          A tank drives across
        </button>
        <button type="button" className="button button--small" onClick={flight}>
          A shot flies across (flight sound)
        </button>
        <button
          type="button"
          className="button button--small button--primary"
          onClick={() => navigate({ view: "solo" })}
        >
          Play a round
        </button>
      </div>
      <p>
        The music, the sounds of the pages and what has no place on the field stay in the middle. On a hotseat game the
        big screen (or the TV it casts to) pans, as it shows the field; the phones play no effects.
      </p>
    </section>
  );
}
