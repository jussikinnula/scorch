import React, { useEffect, useState } from "react";

import { blastRadius, EXPLOSION_GROWTH, explosionTime } from "../../shared/sim/shots";
import { findWeapon } from "../../shared/weapons";
import { Demo, playScene, Step } from "../arsenal/demo";
import Field from "../components/Field";
import { useFieldView } from "../hooks/useFieldView";
import { effects, setSound, useSound } from "../sound/sound";
import { TrialGroup, trialOf, VARIANTS } from "../sound/variants";
import "./soundTrial.css";

const radiusOf = (weapon: string) => blastRadius(findWeapon(weapon)!);

/** A nuclear weapon goes off alone, for as long as it is shown in the game. */
const nuke = (weapon: string) => {
  const radius = radiusOf(weapon);
  effects.nuke(radius, explosionTime(radius, weapon) / 1000);
};

/** Plays something a while later with the sounds that are tried now, even if another is chosen in between. */
const later = (play: () => void, wait: number) => {
  const trial = effects.trial;
  setTimeout(() => {
    const before = effects.trial;
    effects.trial = trial;
    play();
    effects.trial = before;
  }, wait);
};

/** One after another, each so many milliseconds after the one before. */
const inRow = (count: number, gap: number, play: (index: number) => void) => {
  for (let index = 0; index < count; index++) later(() => play(index), index * gap);
};

/** How long a ball of a Funky Bomb grows, in seconds: as a ball of 30 pixels does in the game. */
const BALL_TIME = (explosionTime(30) * EXPLOSION_GROWTH) / 1000;

/** A throw of a Funky Bomb, without its last ball: bombs flying for about a second, from left to right, each a ball. */
function funkyThrow() {
  inRow(6, 140, (index) => {
    const time = 0.75 + 0.12 * (index % 3) + 0.05 * index;
    const at = 0.2 + 0.12 * index;
    effects.chirp(time, 2 + (index % 3), at);
    later(() => effects.funkyBall(BALL_TIME, at), time * 1000);
  });
}

interface Play {
  name: string;
  play: () => void;
  /** How long it is heard, in milliseconds: the variant chosen comes after the sound of now by this much. */
  long: number;
}

interface Scene {
  name: string;
  steps: Step[];
}

const GROUPS: { id: TrialGroup; name: string; alone: Play[]; scenes: Scene[] }[] = [
  {
    id: "explosion",
    name: "The explosion",
    alone: [
      { name: "Baby Missile", play: () => effects.explode(radiusOf("baby-missile")), long: 1200 },
      { name: "Missile", play: () => effects.explode(radiusOf("missile")), long: 1300 },
      { name: "Heavy Roller", play: () => effects.explode(radiusOf("heavy-roller")), long: 1700 },
      {
        name: "Five Missiles in a row",
        play: () => inRow(5, 380, () => effects.explode(radiusOf("missile"))),
        long: 3000
      },
      {
        name: "A MIRV, all at once",
        play: () => inRow(5, 30, (index) => effects.explode(radiusOf("mirv"), 0.2 + index * 0.15)),
        long: 1800
      }
    ],
    scenes: [
      { name: "Baby Missile", steps: [{ by: "you", fire: "baby-missile" }] },
      { name: "Missile", steps: [{ by: "you", fire: "missile" }] },
      { name: "MIRV", steps: [{ by: "you", fire: "mirv", angle: 70 }] },
      { name: "Death's Head", steps: [{ by: "you", fire: "deaths-head", angle: 70 }] },
      { name: "Heavy Roller", steps: [{ by: "you", fire: "heavy-roller", uphill: true }] }
    ]
  },
  {
    id: "nuke",
    name: "The Baby Nuke and the Nuke",
    alone: [
      { name: "Baby Nuke", play: () => nuke("baby-nuke"), long: 3500 },
      { name: "Nuke", play: () => nuke("nuke"), long: 4500 }
    ],
    scenes: [
      { name: "Baby Nuke", steps: [{ by: "you", fire: "baby-nuke" }] },
      { name: "Nuke", steps: [{ by: "you", fire: "nuke" }] }
    ]
  },
  {
    id: "funky",
    name: "The Funky Bomb",
    alone: [
      { name: "One bomb", play: () => effects.chirp(0.9, 3), long: 1400 },
      { name: "One ball", play: () => effects.funkyBall(BALL_TIME), long: 800 },
      { name: "A throw, without the last ball", play: funkyThrow, long: 2800 }
    ],
    scenes: [{ name: "Funky Bomb", steps: [{ by: "you", fire: "funky-bomb" }] }]
  }
];

type Chosen = Record<TrialGroup, string>;
const NOW: Chosen = { explosion: "now", nuke: "now", funky: "now" };

/**
 * A trial of other sounds of the explosions, the bang of the nuclear weapons and the Funky Bomb (issue 236): each can
 * be heard alone, after the sound of now, or with what it belongs to on a little field of the real game. What is
 * chosen here is heard in the game too, in this tab, until it is reloaded. Not linked from anywhere.
 */
export default function SoundTrial() {
  const sound = useSound();
  const [chosen, setChosen] = useState<Chosen>(() => NOW);
  const [scene, setScene] = useState<{ steps: Step[]; run: number } | null>(null);
  const [demo, setDemo] = useState<{ demo: Demo; id: number } | null>(null);

  useEffect(() => {
    effects.trial = trialOf(chosen);
  }, [chosen]);

  useEffect(() => {
    if (!scene) return;
    const started = playScene({ steps: scene.steps, settings: { fieldSize: "medium" } }, () => {});
    setDemo((last) => ({ demo: started, id: (last?.id ?? 0) + 1 }));
    return () => {
      started.close();
      setDemo(null);
    };
  }, [scene]);

  // The field listens once it is there: what happened before is told to it at once
  useEffect(() => demo?.demo.start(), [demo]);

  /** Plays something with the sound of now, and then with the variant chosen. */
  const compare = (group: TrialGroup, play: Play) => {
    effects.trial = trialOf({ ...chosen, [group]: "now" });
    play.play();
    effects.trial = trialOf(chosen);
    later(play.play, play.long);
  };

  return (
    <section className="view sound-trial">
      <h2>The sounds of the explosions</h2>
      <p className="sound-trial__note">
        A trial page for issue 236, the third round: other sounds for the explosion, the bang of the Baby Nuke and the
        Nuke, and the Funky Bomb, to choose one of each. &ldquo;0 · Now&rdquo; is the sound of the game. Pick a variant,
        then play a sound alone, play it right after the sound of now to compare, or fire the weapon on the field to
        hear it with its explosion and the flash. What is picked here is heard in the game too, in this tab, until it is
        reloaded. Listen on a phone as well: small speakers play little of the deepest sounds.
      </p>
      {!sound.effects && (
        <p className="sound-trial__warning">
          The sound effects are off.{" "}
          <button type="button" className="sound-trial__button" onClick={() => setSound({ effects: true })}>
            Turn them on
          </button>
        </p>
      )}
      <div className="sound-trial__layout">
        <div className="sound-trial__window">
          {demo ? (
            <TrialField key={demo.id} demo={demo.demo} />
          ) : (
            <p className="sound-trial__still">Fire something to see it here.</p>
          )}
        </div>
        <div className="sound-trial__groups">
          {GROUPS.map((group) => (
            <section key={group.id} className="sound-trial__group" aria-label={group.name}>
              <h3>{group.name}</h3>
              <div className="sound-trial__variants" role="radiogroup" aria-label={`${group.name}: the variant`}>
                {VARIANTS[group.id].map((variant) => (
                  <button
                    key={variant.id}
                    type="button"
                    role="radio"
                    className="sound-trial__variant"
                    aria-checked={chosen[group.id] === variant.id}
                    onClick={() => setChosen((last) => ({ ...last, [group.id]: variant.id }))}
                  >
                    <strong>{variant.name}</strong>
                    <span>{variant.about}</span>
                  </button>
                ))}
              </div>
              <div className="sound-trial__plays" role="group" aria-label={`${group.name}: alone`}>
                <span className="sound-trial__label">Alone</span>
                {group.alone.map((play) => (
                  <button key={play.name} type="button" className="sound-trial__button" onClick={play.play}>
                    {play.name}
                  </button>
                ))}
              </div>
              {chosen[group.id] !== "now" && (
                <div className="sound-trial__plays" role="group" aria-label={`${group.name}: now, then the variant`}>
                  <span className="sound-trial__label">Now, then this</span>
                  {group.alone.map((play) => (
                    <button
                      key={play.name}
                      type="button"
                      className="sound-trial__button"
                      onClick={() => compare(group.id, play)}
                    >
                      {play.name}
                    </button>
                  ))}
                </div>
              )}
              <div className="sound-trial__plays" role="group" aria-label={`${group.name}: on the field`}>
                <span className="sound-trial__label">On the field</span>
                {group.scenes.map((each) => (
                  <button
                    key={each.name}
                    type="button"
                    className="sound-trial__button"
                    onClick={() => setScene((last) => ({ steps: each.steps, run: (last?.run ?? 0) + 1 }))}
                  >
                    Fire a {each.name}
                  </button>
                ))}
              </div>
            </section>
          ))}
          <p>
            <a className="sound-trial__button" href="#/solo">
              Play a round with these
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}

/** The field of the scene, as it plays: it makes the sounds as a game does. */
function TrialField({ demo }: { demo: Demo }) {
  const { state, field, action } = useFieldView(demo.api, demo.room);
  if (!state || state.phase !== "playing" || !field) return <div className="sound-trial__still" />;
  return <Field boxed field={field} players={state.players} action={action} wind={state.wind} walls={state.walls} />;
}
