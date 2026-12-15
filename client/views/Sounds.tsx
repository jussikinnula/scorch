import React, { useEffect, useRef, useState } from "react";

import { canMove, PLAYER_TANK_TYPES, TankType } from "../../shared/protocol";
import { MOVE_INTERVAL } from "../../shared/sim/move";
import { EXPLOSION_GROWTH, explosionTime } from "../../shared/sim/shots";
import { navigate } from "../routes";
import { GEAR_VARIANTS, GearChoice, GearSound, loadGear, saveGear } from "../sound/gear";
import { chirp } from "../sound/events";
import { effects, setSound, useSound } from "../sound/sound";
import "./SoundPage.css";

/**
 * The trial of the sounds of driving, of shields, of the battery and of the Funky Bomb (issue 300, the page #/sounds):
 * each as it is now and in variants. The chosen ones are heard in the game too, in this tab. Not linked from anywhere;
 * it goes once the sounds are chosen.
 */

const TANK_NAMES: Record<TankType, string> = {
  tank: "Tank",
  heavy: "Heavy tank",
  car: "Car",
  halftrack: "Half-track",
  hover: "Hovercraft",
  bunker: "Bunker",
  triple: "Triple turret"
};

/** The shields by how much they take: the stronger, the lower they sound. */
const SHIELDS = [
  { name: "Mag Deflector", strength: 50 },
  { name: "Shield", strength: 100 },
  { name: "Heavy Shield", strength: 200 }
];

const SECTIONS: { sound: GearSound; title: string; about: string }[] = [
  {
    sound: "engine",
    title: "1. Driving with Fuel",
    about:
      "Hold Drive to drive, as with the buttons of the game: the steps come 20 times a second, as from the server. A short tap is one step. The tank is heard by everyone who sees the field."
  },
  { sound: "up", title: "2. A shield is switched on", about: "The stronger the shield, the lower it sounds." },
  { sound: "down", title: "3. A shield collapses", about: "The stronger the shield was, the lower it sounds." },
  { sound: "battery", title: "4. A battery is used", about: "The tank gets some of its energy back." },
  {
    sound: "funky",
    title: "5. The Funky Bomb",
    about:
      "The whole bomb, as in the game: the first ball, eight bombs that chirp up and burst one after another, and the last ball, which keeps the sound of a Baby Nuke."
  }
];

export default function Sounds() {
  const sound = useSound();
  const [chosen, setChosen] = useState<GearChoice>(loadGear);
  const [tank, setTank] = useState<TankType>("tank");
  const timers = useRef<number[]>([]);
  const driving = useRef<number | null>(null);

  const stop = () => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
  };
  const park = () => {
    if (driving.current !== null) window.clearInterval(driving.current);
    driving.current = null;
  };
  useEffect(
    () => () => {
      stop();
      park();
      effects.silence();
    },
    []
  );

  const choose = (changed: Partial<GearChoice>) => {
    const choice = { ...chosen, ...changed };
    setChosen(choice);
    saveGear(choice);
    effects.setGear(choice);
  };

  /** Makes a sound with a variant for that sound alone: then the chosen ones are back, for the game. */
  const as = (changed: Partial<GearChoice>, make: () => void) => {
    effects.setGear({ ...chosen, ...changed });
    make();
    effects.setGear(chosen);
  };
  const later = (seconds: number, make: () => void) => {
    timers.current.push(window.setTimeout(make, seconds * 1000));
  };

  const drive = (changed: Partial<GearChoice>) => {
    park();
    // Another engine than the one that still runs down
    effects.silence();
    effects.touched();
    const step = () => as(changed, () => effects.driving(tank));
    step();
    driving.current = window.setInterval(step, MOVE_INTERVAL);
  };

  /** A whole Funky Bomb in the middle of a field, with the times of the game. */
  const funky = (changed: Partial<GearChoice>) => {
    stop();
    effects.touched();
    const ball = (radius: number) => (explosionTime(radius, "funky-bomb") * EXPLOSION_GROWTH) / 1000;
    const { time, sweeps } = chirp({ height: 960, gravity: 0.2 }, 600);
    as(changed, () => effects.funkyBall(ball(40)));
    let at = ball(40) + 0.1;
    for (let bomb = 0; bomb < 8; bomb++) {
      const grows = ball(24 + 3 * bomb);
      later(at, () => as(changed, () => effects.chirp(time, sweeps)));
      later(at + time, () => as(changed, () => effects.funkyBall(grows)));
      at += time + grows;
    }
    later(at + 0.3, () => as(changed, () => effects.nuke(80, explosionTime(80, "funky-bomb", true) / 1000)));
  };

  const players = (kind: GearSound, changed: Partial<GearChoice>) => {
    if (kind === "engine") {
      return (
        <button
          type="button"
          className="button sound-page__drive"
          onPointerDown={(event) => {
            event.preventDefault();
            // Let go outside the button too, and not stopped by a finger that moves a little
            event.currentTarget.setPointerCapture(event.pointerId);
            drive(changed);
          }}
          onPointerUp={park}
          onPointerCancel={park}
          onLostPointerCapture={park}
          onKeyDown={(event) => {
            if ((event.key === " " || event.key === "Enter") && !event.repeat) drive(changed);
          }}
          onKeyUp={park}
          onBlur={park}
          onContextMenu={(event) => event.preventDefault()}
        >
          Hold: Drive
        </button>
      );
    }
    if (kind === "up" || kind === "down") {
      return SHIELDS.map(({ name, strength }) => (
        <button
          key={name}
          type="button"
          className="button"
          onClick={() => as(changed, () => (kind === "up" ? effects.shieldUp(strength) : effects.shieldDown(strength)))}
        >
          {name}
        </button>
      ));
    }
    if (kind === "battery") {
      return (
        <button type="button" className="button" onClick={() => as(changed, () => effects.battery())}>
          Play
        </button>
      );
    }
    return (
      <>
        <button type="button" className="button" onClick={() => funky(changed)}>
          The whole bomb
        </button>
        <button type="button" className="button" onClick={() => as(changed, () => effects.funkyBall(0.15))}>
          One ball
        </button>
      </>
    );
  };

  return (
    <section className="view sound-page">
      <h2>Driving, shields, the battery and the Funky Bomb</h2>
      <p>
        A trial of issue 300. <strong>Use</strong> picks a sound for the game in this tab, one for each of the five.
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
          Play a round with them
        </button>
      </p>
      {SECTIONS.map(({ sound: kind, title, about }) => (
        <section key={kind} aria-label={title}>
          <h3>{title}</h3>
          <p>{about}</p>
          {kind === "engine" && (
            <p className="sound-page__buttons">
              <label>
                The tank, for variant E
                <select value={tank} onChange={(event) => setTank(event.target.value as TankType)}>
                  {PLAYER_TANK_TYPES.filter(canMove).map((type) => (
                    <option key={type} value={type}>
                      {TANK_NAMES[type]}
                    </option>
                  ))}
                </select>
              </label>
            </p>
          )}
          <ul className="sound-page__list">
            {GEAR_VARIANTS[kind].map(({ id, name, about: what }) => {
              const used = chosen[kind] === id;
              const changed = { [kind]: id } as Partial<GearChoice>;
              return (
                <li key={id} className={`sound-page__variant${used ? " sound-page__variant--chosen" : ""}`}>
                  <div className="sound-page__about">
                    <strong>{name}</strong>
                    <span>{what}</span>
                  </div>
                  <div className="sound-page__buttons" role="group" aria-label={`${title} ${name}`}>
                    {players(kind, changed)}
                    <button type="button" className="button" aria-pressed={used} onClick={() => choose(changed)}>
                      {used ? "In use" : "Use"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </section>
  );
}
