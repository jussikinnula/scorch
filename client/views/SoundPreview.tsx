import React, { useEffect, useRef, useState } from "react";

import { EXPLOSION_GROWTH, explosionTime } from "../../shared/sim/shots";
import { FIELD_HEIGHT } from "../../shared/sim/field";
import { DEFAULT_GRAVITY } from "../../shared/protocol";
import { BALLS, BANGS, CHIRPS, EXPLOSIONS, Variant } from "../preview/soundVariants";
import { BANDS, Cue, measure, Measure, PARTS, render } from "../preview/soundMeasure";
import { navigate } from "../routes";
import type { SoundTrial } from "../sound/effects";
import { chirp } from "../sound/events";
import { effects, setSound, useSound } from "../sound/sound";
import "../preview/sounds.css";

/**
 * The trial of the sounds of the basic explosion, the nuclear weapons and the Funky Bomb (issue 236, the page
 * #/sounds): each played as it is now and in variants, over a picture of what goes off, and the chosen ones used in
 * a single player round. Not linked from anywhere; it goes once the sounds are chosen.
 */

type Sound = "explode" | "bang" | "chirp" | "ball";
type Choice = Record<Sound, string>;

const KEY = "scorch.sound-trial";
const NONE: Choice = { explode: "now", bang: "now", chirp: "now", ball: "now" };

function loadChoice(): Choice {
  try {
    return { ...NONE, ...(JSON.parse(window.sessionStorage.getItem(KEY) ?? "{}") as Partial<Choice>) };
  } catch {
    return NONE;
  }
}

const find = <Play,>(list: Variant<Play>[], id: string) => list.find((each) => each.id === id)?.play;

/** The trial of a choice: the variants chosen in place of the effects, none of them for those left as now. */
function trialOf(choice: Choice): SoundTrial {
  return {
    explode: find(EXPLOSIONS, choice.explode),
    nukeBang: find(BANGS, choice.bang),
    chirp: find(CHIRPS, choice.chirp),
    funkyBall: find(BALLS, choice.ball)
  };
}

/** The explosions the basic explosion is heard at, by their radius in pixels of the field at the Normal scale. */
const SIZES = [
  { name: "Baby Missile", radius: 20 },
  { name: "Missile", radius: 40 },
  { name: "Heavy Roller", radius: 90 }
];
const NUKES = [
  { name: "Baby Nuke", weapon: "baby-nuke", radius: 80 },
  { name: "Nuke", weapon: "nuke", radius: 150 }
];

/** What is drawn on the little field, from this many seconds after the start. */
interface Picture {
  at: number;
  x: number;
  radius: number;
  /** How long it is shown, in seconds. */
  time: number;
  kind: "blast" | "nuke" | "bomb" | "ball";
  /** Of a bomb: where it lands. */
  to?: number;
}

interface Scene {
  cues: Cue[];
  pictures: Picture[];
  /** How long it lasts, in seconds, with its tail. */
  seconds: number;
}

const WIDTH = 1280;
const HEIGHT = 360;
const GROUND = 300;

const blastScene = (radius: number, at = 0, x = WIDTH / 2): Scene => ({
  cues: [{ at, make: (made) => made.explode(radius) }],
  pictures: [{ at, x, radius, time: explosionTime(radius) / 1000, kind: "blast" }],
  seconds: at + 2.5
});

const nukeScene = (radius: number, weapon: string): Scene => {
  const time = explosionTime(radius, weapon) / 1000;
  return {
    cues: [{ at: 0, make: (made) => made.nuke(radius, time) }],
    pictures: [{ at: 0, x: WIDTH / 2, radius, time, kind: "nuke" }],
    seconds: time * 1.25 + 0.6
  };
};

/**
 * A Funky Bomb going off on the ground: its first ball, then its bombs thrown one at a time, each chirping as it
 * flies and its ball hopping as it grows, the next thrown when that ball has grown, and the last, large ball, which
 * roars as a Baby Nuke does. The sizes of the balls and where the bombs land are fixed, so that each play is alike.
 */
function funkyScene(bombs: number, last = bombs > 1): Scene {
  const scene: Scene = { cues: [], pictures: [], seconds: 0 };
  const flight = chirp({ height: FIELD_HEIGHT, gravity: DEFAULT_GRAVITY }, FIELD_HEIGHT - 60);
  const ball = (at: number, x: number, radius: number) => {
    const grows = (explosionTime(radius, "funky-bomb") * EXPLOSION_GROWTH) / 1000;
    scene.cues.push({ at, make: (made) => made.funkyBall(grows) });
    scene.pictures.push({ at, x, radius, time: explosionTime(radius, "funky-bomb") / 1000, kind: "ball" });
    return at + grows;
  };
  let at = ball(0, WIDTH / 2, 40);
  for (let i = 0; i < bombs; i++) {
    const to = WIDTH / 2 + (((i * 7) % 11) - 5) * 50;
    scene.cues.push({ at, make: (made) => made.chirp(flight.time, flight.sweeps) });
    scene.pictures.push({ at, x: WIDTH / 2, radius: 4, time: flight.time, kind: "bomb", to });
    at = ball(at + flight.time, to, 24 + ((i * 5) % 7) * 4);
  }
  if (last) {
    const time = explosionTime(80, "funky-bomb", true) / 1000;
    scene.cues.push({ at, make: (made) => made.nuke(80, time) });
    scene.pictures.push({ at, x: WIDTH / 2, radius: 80, time, kind: "nuke" });
    at += time * 1.25;
  }
  scene.seconds = at + 0.6;
  return scene;
}

/** Many at once: the warheads of a MIRV coming down close together, or a chain of explosions. */
const manyScene = (count: number, gap: number, radius: number): Scene => {
  const scene: Scene = { cues: [], pictures: [], seconds: 0 };
  for (let i = 0; i < count; i++) {
    const part = blastScene(radius, i * gap, WIDTH / 2 + (i - (count - 1) / 2) * 110);
    scene.cues.push(...part.cues);
    scene.pictures.push(...part.pictures);
  }
  scene.seconds = (count - 1) * gap + 2.5;
  return scene;
};

/** The worst case: a Nuke, a chain of Missiles under it and a Funky Bomb, all at once. */
const allScene = (): Scene => {
  const funky = funkyScene(8);
  const nuke = nukeScene(150, "nuke");
  const chain = manyScene(10, 0.06, 40);
  return {
    cues: [...funky.cues, ...nuke.cues, ...chain.cues],
    pictures: [...nuke.pictures, ...chain.pictures],
    seconds: Math.max(funky.seconds, nuke.seconds, chain.seconds)
  };
};

/** The little field: dirt, sky, and what goes off drawn on it as it is heard. */
function Stage({ shown }: { shown: { scene: Scene; started: number } | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      const context = canvas.current?.getContext("2d");
      if (!context) return;
      context.setTransform(canvas.current!.width / WIDTH, 0, 0, canvas.current!.height / HEIGHT, 0, 0);
      const sky = context.createLinearGradient(0, 0, 0, GROUND);
      sky.addColorStop(0, "#05061a");
      sky.addColorStop(1, "#2a1e4a");
      context.fillStyle = sky;
      context.fillRect(0, 0, WIDTH, HEIGHT);
      context.fillStyle = "#6b4a2b";
      context.fillRect(0, GROUND, WIDTH, HEIGHT - GROUND);
      let flash = 0;
      if (shown) {
        const age = (performance.now() - shown.started) / 1000;
        for (const picture of shown.scene.pictures) {
          const own = age - picture.at;
          if (own < 0 || own > picture.time) continue;
          if (picture.kind === "bomb") {
            const along = own / picture.time;
            const x = picture.x + (picture.to! - picture.x) * along;
            const y = GROUND - 4 * 140 * along * (1 - along);
            context.fillStyle = "#e0e0e0";
            context.fillRect(x - 3, y - 3, 6, 6);
            continue;
          }
          const grown = Math.min(1, own / (picture.time * EXPLOSION_GROWTH));
          const fading = Math.max(0, (own / picture.time - 0.6) / 0.4);
          const radius = Math.max(1, picture.radius * grown);
          const fire = context.createRadialGradient(picture.x, GROUND, 0, picture.x, GROUND, radius);
          const colours =
            picture.kind === "nuke"
              ? ["#ffffff", "#fff3a0", "#ff9a2a", "#c0241a"]
              : picture.kind === "ball"
                ? ["#ffffff", "#ffd0ff", "#a050ff", "#3020a0"]
                : ["#fff4c0", "#ffc030", "#ff6a10", "#a01808"];
          colours.forEach((colour, i) => fire.addColorStop(i / (colours.length - 1), colour));
          context.globalAlpha = 1 - fading;
          context.fillStyle = fire;
          context.beginPath();
          context.arc(picture.x, GROUND, radius, 0, 2 * Math.PI);
          context.fill();
          context.globalAlpha = 1;
          // A stand-in for the flash of issue 237: the whole field white at the bang, fading in a fifth of a second
          if (picture.kind === "nuke") flash = Math.max(flash, 1 - own / 0.2);
        }
        if (age < shown.scene.seconds) frame = requestAnimationFrame(draw);
      }
      if (flash > 0) {
        context.fillStyle = `rgba(255, 255, 240, ${0.85 * flash})`;
        context.fillRect(0, 0, WIDTH, HEIGHT);
      }
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [shown]);
  return <canvas ref={canvas} className="sounds__stage" width={WIDTH / 2} height={HEIGHT / 2} aria-hidden />;
}

/** The way to make a scene heard with a trial of sounds, and seen on the stage. */
function usePlayer() {
  const [shown, setShown] = useState<{ scene: Scene; started: number } | null>(null);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), []);
  const play = (scene: Scene, trial: SoundTrial, chosen: SoundTrial) => {
    effects.touched();
    const make = (cue: Cue) => {
      // The variant is used for this sound alone; then the chosen ones are back, for the game
      effects.setTrial(trial);
      cue.make(effects);
      effects.setTrial(chosen);
    };
    for (const cue of scene.cues) {
      if (cue.at <= 0) make(cue);
      else timers.current.push(window.setTimeout(() => make(cue), cue.at * 1000));
    }
    setShown({ scene, started: performance.now() });
  };
  return { shown, play };
}

function Row<Play>({
  variant,
  chosen,
  onChoose,
  children
}: {
  variant: Variant<Play>;
  chosen: boolean;
  onChoose: () => void;
  children: React.ReactNode;
}) {
  return (
    <li className={`sounds__variant${chosen ? " sounds__variant--chosen" : ""}`}>
      <div className="sounds__about">
        <strong>{variant.name}</strong>
        <span>{variant.about}</span>
      </div>
      <div className="sounds__buttons">
        {children}
        <label className="sounds__choose">
          <input type="radio" checked={chosen} onChange={onChoose} /> Use
        </label>
      </div>
    </li>
  );
}

const cell = (value: number, digits = 1) => (Number.isFinite(value) ? value.toFixed(digits) : "–");

/** Renders every variant offline and shows the measures: for checking levels and spectra, not for judging by ear. */
function Measures() {
  const [rows, setRows] = useState<{ name: string; measured: Measure }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    const out: { name: string; measured: Measure }[] = [];
    const add = async (name: string, trial: SoundTrial, scene: Scene) => {
      out.push({ name, measured: measure(await render(trial, scene.cues, scene.seconds)) });
      setRows([...out]);
    };
    for (const variant of EXPLOSIONS)
      for (const size of SIZES)
        await add(`Explosion ${variant.name} · ${size.name}`, { explode: variant.play }, blastScene(size.radius));
    for (const variant of BANGS)
      for (const nuke of NUKES)
        await add(
          `Nuke ${variant.name} · ${nuke.name}`,
          { nukeBang: variant.play },
          nukeScene(nuke.radius, nuke.weapon)
        );
    for (const variant of CHIRPS) {
      const ball = BALLS.find((each) => each.id === variant.id)!;
      await add(`Funky ${variant.name} · one bomb`, { chirp: variant.play, funkyBall: ball.play }, funkyScene(1));
      await add(
        `Funky ${variant.name} · 8 bombs, without the last ball`,
        { chirp: variant.play, funkyBall: ball.play },
        funkyScene(8, false)
      );
    }
    for (const variant of EXPLOSIONS)
      await add(`Many: MIRV ×5, explosion ${variant.name}`, { explode: variant.play }, manyScene(5, 0.12, 40));
    for (const variant of EXPLOSIONS)
      await add(`Many: chain ×10, explosion ${variant.name}`, { explode: variant.play }, manyScene(10, 0.06, 40));
    for (const letter of ["now", "a", "b", "c", "d"]) {
      const trial = trialOf({ explode: letter, bang: letter, chirp: letter, ball: letter });
      await add(`Many: everything at once, all ${letter}`, trial, allScene());
    }
    setBusy(false);
  };
  return (
    <section className="sounds__part">
      <h3>Measures</h3>
      <p className="sounds__note">
        Each sound rendered offline through the whole way of the effects (their volume of {Math.round(0.3 * 100)}% and
        the compressor on the output), at 48 kHz. Peak and the loudest 50 ms in dB against full scale, and the loudest
        43 ms weighted as the ear hears (A-weighting), which is the one to compare levels by; clipped is the number of
        samples at full scale; the length is until it stays under -60 dB; the centre is that of the spectrum in the
        first 60 ms; the bands are the share of the energy of each part. Numbers do not hear: judge by ear.
      </p>
      <button className="button" onClick={() => void run()} disabled={busy}>
        {busy ? "Measuring…" : "Measure all"}
      </button>
      {rows && (
        <table className="sounds__measures" data-testid="measures">
          <thead>
            <tr>
              <th>Sound</th>
              <th>Peak</th>
              <th>Clipped</th>
              <th>Loudest</th>
              <th>Loudest A</th>
              <th>Length</th>
              <th>Centre</th>
              {PARTS.map((part) => (
                <th key={part.name}>{part.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ name, measured }) => (
              <tr key={name}>
                <td>{name}</td>
                <td>{cell(measured.peak)}</td>
                <td>{measured.clipped}</td>
                <td>{cell(measured.loudest)}</td>
                <td>{cell(measured.loudestA)}</td>
                <td>{cell(measured.length, 2)}</td>
                <td>{Math.round(measured.attackCentre)}</td>
                {measured.bands.map((part, i) => (
                  <td key={i} title={BANDS.map((band, j) => `${band.name}: ${cell(part[j], 0)}%`).join(", ")}>
                    {part.map((share) => cell(share, 0)).join(" / ")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {rows && <p className="sounds__note">Bands: {BANDS.map((band) => band.name).join(" / ")} Hz, in percent.</p>}
    </section>
  );
}

export default function SoundPreview() {
  const sound = useSound();
  const [choice, setChoice] = useState<Choice>(loadChoice);
  const chosen = trialOf(choice);
  const player = usePlayer();
  // The chosen ones are used by the game until the page is loaded again, the single player round too
  useEffect(() => {
    effects.setTrial(trialOf(choice));
    try {
      window.sessionStorage.setItem(KEY, JSON.stringify(choice));
    } catch {
      // Not remembered, but used for now
    }
  }, [choice]);
  const choose = (sound: Sound, id: string) => setChoice((now) => ({ ...now, [sound]: id }));
  const play = (scene: Scene, trial: SoundTrial) => player.play(scene, { ...chosen, ...trial }, chosen);
  // A variant of "now" takes away what was chosen for its sound, so that the current one is heard
  const only = <K extends keyof SoundTrial>(key: K, value: SoundTrial[K]): SoundTrial => ({ [key]: value });

  return (
    <section className="view sounds">
      <h2>Sounds</h2>
      <p className="sounds__note">
        A trial of the sounds of the basic explosion, the Baby Nuke and the Nuke, and the Funky Bomb (issue 236), second
        round. For the explosions and the nukes, A is the sound of now with an attack added, a small step, and B to D
        aim for a realistic explosion. For the Funky Bomb, each variant is the sound of now softened a step further.
        Each is played over a picture of it on a little field. Choose one of each with Use: the chosen ones are then
        used in the game on this device, until the page is loaded again. Everything is made in the browser; no sound
        files.
      </p>
      {!sound.effects && (
        <p className="sounds__warning" role="alert">
          The sound effects are off.{" "}
          <button className="button button--small" onClick={() => setSound({ effects: true })}>
            Turn them on
          </button>
        </p>
      )}
      <div className="sounds__round">
        <span>
          Chosen: explosion {choice.explode.toUpperCase()}, nuke bang {choice.bang.toUpperCase()}, Funky chirp{" "}
          {choice.chirp.toUpperCase()}, Funky ball {choice.ball.toUpperCase()}.
        </span>
        <button className="button button--primary" onClick={() => navigate({ view: "solo" })}>
          Play a round with these
        </button>
        <button className="button button--small" onClick={() => setChoice(NONE)}>
          Back to now
        </button>
      </div>
      <div className="sounds__sticky">
        <Stage shown={player.shown} />
      </div>

      <section className="sounds__part">
        <h3>The basic explosion</h3>
        <p className="sounds__note">
          Baby Missile, Missile and the other weapons with a basic explosion; the sizes here are a Baby Missile, a
          Missile and a Heavy Roller. MIRV is five Missiles 0.12 s apart, a chain ten 0.06 s apart: they are for hearing
          how they add up.
        </p>
        <ul className="sounds__list">
          {EXPLOSIONS.map((variant) => (
            <Row
              key={variant.id}
              variant={variant}
              chosen={choice.explode === variant.id}
              onChoose={() => choose("explode", variant.id)}
            >
              {SIZES.map((size) => (
                <button
                  key={size.name}
                  className="button button--small"
                  onClick={() => play(blastScene(size.radius), only("explode", variant.play))}
                >
                  {size.name}
                </button>
              ))}
              <button
                className="button button--small"
                onClick={() => play(manyScene(5, 0.12, 40), only("explode", variant.play))}
              >
                MIRV
              </button>
              <button
                className="button button--small"
                onClick={() => play(manyScene(10, 0.06, 40), only("explode", variant.play))}
              >
                Chain
              </button>
            </Row>
          ))}
        </ul>
      </section>

      <section className="sounds__part">
        <h3>The Baby Nuke and the Nuke</h3>
        <p className="sounds__note">
          The bang at the start changes; the growl is as now, for as long as the ball is shown (1.6 s for a Baby Nuke,
          2.3 s for a Nuke), and so is the roar under it, but in C. The bang is at the moment the ball appears, where
          the flash of issue 237 will be; the white flash here stands in for it. The last ball of a Funky Bomb has this
          sound too.
        </p>
        <ul className="sounds__list">
          {BANGS.map((variant) => (
            <Row
              key={variant.id}
              variant={variant}
              chosen={choice.bang === variant.id}
              onChoose={() => choose("bang", variant.id)}
            >
              {NUKES.map((nuke) => (
                <button
                  key={nuke.name}
                  className="button button--small"
                  onClick={() => play(nukeScene(nuke.radius, nuke.weapon), only("nukeBang", variant.play))}
                >
                  {nuke.name}
                </button>
              ))}
            </Row>
          ))}
        </ul>
      </section>

      <section className="sounds__part">
        <h3>The Funky Bomb</h3>
        <p className="sounds__note">
          The chirp of each bomb as it flies, and the hopping of its ball as it grows. A throw is the first ball, eight
          bombs one after another, and the last ball, which roars as a Baby Nuke does with the nuke bang chosen above.
          The chirp and the ball can be chosen apart; each row plays its own chirp with its own ball.
        </p>
        <ul className="sounds__list">
          {CHIRPS.map((variant) => {
            const ball = BALLS.find((each) => each.id === variant.id)!;
            const both = { ...only("chirp", variant.play), ...only("funkyBall", ball.play) };
            return (
              <li
                key={variant.id}
                className={`sounds__variant${choice.chirp === variant.id || choice.ball === variant.id ? " sounds__variant--chosen" : ""}`}
              >
                <div className="sounds__about">
                  <strong>{variant.name}</strong>
                  <span>{variant.id === "now" ? `${variant.about} ${ball.about}` : variant.about}</span>
                </div>
                <div className="sounds__buttons">
                  <button className="button button--small" onClick={() => play(funkyScene(1), both)}>
                    One bomb
                  </button>
                  <button className="button button--small" onClick={() => play(funkyScene(8), both)}>
                    A throw
                  </button>
                  <label className="sounds__choose">
                    <input
                      type="radio"
                      checked={choice.chirp === variant.id}
                      onChange={() => choose("chirp", variant.id)}
                    />{" "}
                    Use chirp
                  </label>
                  <label className="sounds__choose">
                    <input
                      type="radio"
                      checked={choice.ball === variant.id}
                      onChange={() => choose("ball", variant.id)}
                    />{" "}
                    Use ball
                  </label>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="sounds__part">
        <h3>Everything at once</h3>
        <p className="sounds__note">
          A Nuke, a chain of ten Missiles and a Funky Bomb of eight bombs together, with the chosen sounds: for hearing
          that nothing breaks up or clips when much goes off.
        </p>
        <button className="button" onClick={() => play(allScene(), {})}>
          Play everything at once
        </button>
      </section>

      <Measures />
    </section>
  );
}
