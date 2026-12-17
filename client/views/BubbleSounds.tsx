import React, { useEffect, useMemo, useState } from "react";

import {
  FieldState,
  PlayerInfo,
  ServerMessage,
  SHOTS_INTERVAL,
  TANK_TYPES,
  TerrainChange
} from "../../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS } from "../../shared/sim/field";
import {
  gravityOf,
  launch,
  Shot,
  SPEED_PER_POWER,
  stepShots,
  STEPS_PER_SECOND,
  turretTip
} from "../../shared/sim/shots";
import { DEATH_LINES, FIRE_LINES, pickLine } from "../../shared/talk";
import Field from "../components/Field";
import { Api } from "../hooks/useApiConnection";
import { useFieldView } from "../hooks/useFieldView";
import { navigate } from "../routes";
import { loadRadio, RADIO_SOUNDS, RadioSound, saveRadio, startTrialRound } from "../sound/radio";
import { effects, setSound, useSound } from "../sound/sound";
import "./bubbleSounds.css";

/**
 * The trial of the sound of a speech bubble (issue 316, the page #/bubble-sounds). The bubbles, the shots and the
 * explosions are told to what shows and plays a round (useFieldView, Field) as the server tells them, so that what is
 * heard here is what is heard in the game. Not linked from anywhere; it goes once a sound is chosen.
 */

const COUNT = 10;
const SLOT = 96;
const WIDTH = SLOT * COUNT;
const HEIGHT = 330;
/** How long after each other the tanks of a row talk, in milliseconds. */
const ROW = 250;
/** How far the shot of the page flies, in tanks, and how steeply it is fired, in degrees. */
const FLIES = 4;
const ANGLE = 60;

/** A small field with ten tanks on it. */
function makeField() {
  const ground = (x: number) => Math.round(282 + 8 * Math.sin(x / 61) + 3 * Math.sin(x / 19));
  const tops = Array.from({ length: WIDTH }, (_, x) => ground(x));
  const players: PlayerInfo[] = [];
  const tanks = Array.from({ length: COUNT }, (_, id) => {
    const tank = TANK_TYPES[id % TANK_TYPES.length];
    const x = SLOT * (id + 0.5);
    const half = TANK_WIDTHS[tank] / 2 + 2;
    for (let at = Math.floor(x - half); at <= Math.ceil(x + half); at++) tops[at] = ground(x);
    players.push({
      id,
      name: `Tank ${id + 1}`,
      connected: true,
      wins: 0,
      money: 0,
      score: 0,
      interest: 0,
      tank,
      team: 0
    });
    const aim = { angle: id < COUNT / 2 ? ANGLE : 180 - ANGLE, power: 500 };
    return { id, x, y: ground(x), ...aim, energy: 100, shield: 0, shieldMax: 0, width: TANK_WIDTHS[tank] };
  });
  const field: FieldState = {
    width: WIDTH,
    height: HEIGHT,
    terrain: tops.map((top) => [top, HEIGHT]),
    tanks,
    wind: 0,
    walls: "none",
    scenery: { sky: "plain", ground: "earth", seed: 316 }
  };
  return { field, players };
}

const STEPS = Math.round((STEPS_PER_SECOND * SHOTS_INTERVAL) / 1000);

/** A round in which the tanks talk when they are told to, told as the server tells a round. */
class Talk {
  readonly api: Api;
  readonly players: PlayerInfo[];
  private listener: (message: ServerMessage) => void = () => {};
  private field: FieldState;
  private shots: Shot[] = [];
  private nextShot = 1;
  private talker = 0;
  private timer: number | null = null;
  private waiting = new Set<number>();
  /** Whether the shot of the page has exploded. */
  private hit = false;

  constructor() {
    const { field, players } = makeField();
    this.field = field;
    this.players = players;
    this.api = {
      connected: true,
      mismatch: null,
      send: () => true,
      subscribe: (listener) => {
        this.listener = listener;
        return () => {};
      }
    };
  }

  fresh() {
    this.stop();
    this.field = makeField().field;
    this.listener({ type: "shots", shots: [] });
    this.listener({ type: "field", field: structuredClone(this.field) });
  }

  stop() {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.shots = [];
    this.waiting.forEach((timer) => window.clearTimeout(timer));
    this.waiting.clear();
  }

  private say(id: number, lines = FIRE_LINES) {
    this.listener({ type: "say", id, text: pickLine(lines, Math.random) });
  }

  /** One tank talks, the next one each time. */
  one() {
    // Far from the one before it, so that the bubbles are not on top of each other
    this.talker = (this.talker + 3) % COUNT;
    this.say(this.talker);
  }

  /** Every tank talks, one each time so many milliseconds have gone. */
  all(apart: number) {
    for (let id = 0; id < COUNT; id++) {
      if (apart === 0) {
        this.say(id);
        continue;
      }
      const timer = window.setTimeout(() => {
        this.waiting.delete(timer);
        this.say(id);
      }, id * apart);
      this.waiting.add(timer);
    }
  }

  /** A tank talks as it fires, another one as that shot explodes, and the one that is hit when it is destroyed. */
  fire() {
    this.fresh();
    const tank = { ...this.field.tanks[1], angle: ANGLE };
    const aimed = this.field.tanks[1 + FLIES];
    // A Baby Missile, whose launch and explosion are the softest, destroys the tank it hits
    aimed.energy = 20;
    this.hit = false;
    // The speed that takes it from the tip of the turret to the middle of that tank
    const tip = turretTip(tank);
    const far = aimed.x - tip.x;
    const down = aimed.y - TANK_HEIGHT / 2 - tip.y;
    const steep = (ANGLE * Math.PI) / 180;
    const speed = (far / Math.cos(steep)) * Math.sqrt(gravityOf(this.field) / 2 / (far * Math.tan(steep) + down));
    this.shots = [launch({ ...tank, power: speed / SPEED_PER_POWER }, this.nextShot++)];
    this.tellShots();
    this.say(tank.id);
    this.timer = window.setInterval(() => this.tick(), SHOTS_INTERVAL);
  }

  private tellShots() {
    this.listener({
      type: "shots",
      shots: this.shots
        .filter((shot) => !shot.landing && !shot.settlement && !shot.wait && !shot.last)
        .map(({ id, owner, weapon, x, y, part, spill }) => ({
          id,
          owner,
          weapon,
          x: Math.round(x),
          y: Math.round(y),
          ...(part === undefined ? {} : { part }),
          ...(spill ? { landed: true as const } : {})
        }))
    });
  }

  private tick() {
    const changes: TerrainChange[] = [];
    let told = false;
    for (let step = 0; step < STEPS; step++) {
      const moved = stepShots(this.field, this.shots, () => this.nextShot++);
      this.shots = moved.shots;
      for (const event of moved.events) {
        if (event.event === "explode") {
          const { x, y, radius, weapon, part } = event;
          this.listener({ type: "explode", x, y, radius, weapon, ...(part === undefined ? {} : { part }) });
          // Only with the explosion of the shot, and not with that of the tank it destroys
          if (!this.hit) this.say(COUNT - 2);
          this.hit = true;
        } else if (event.event === "beam") {
          const { x1, y1, x2, y2, weapon } = event;
          this.listener({ type: "beam", x1, y1, x2, y2, weapon });
        } else if (event.event === "burn") {
          const { id, x, depths, weapon } = event;
          this.listener({ type: "burn", id, x, depths, weapon });
        } else if (event.event === "terrain") {
          changes.push(...event.ops);
          told = true;
        } else if (event.event === "damage") {
          told = true;
          if (event.energy === 0) this.say(event.id, DEATH_LINES);
        }
      }
    }
    if (told) this.listener({ type: "terrain", changes, tanks: structuredClone(this.field.tanks) });
    this.tellShots();
    if (this.shots.length === 0 && this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }
}

export default function BubbleSounds() {
  const sound = useSound();
  const [chosen, setChosen] = useState<RadioSound>(loadRadio);
  const talk = useMemo(() => new Talk(), []);
  const { field, action, bubbles } = useFieldView(talk.api, "");

  useEffect(() => {
    talk.fresh();
    return () => talk.stop();
  }, [talk]);

  const play = (how: () => void) => () => {
    effects.touched();
    how();
  };
  const choose = (id: RadioSound) => {
    setChosen(id);
    saveRadio(id);
    effects.setRadio(id);
    effects.touched();
    talk.one();
  };

  return (
    <section className="bubble-sounds">
      <h2>A speech bubble is heard</h2>
      <p>
        Issue 316. Press a sound to choose it: a tank talks with it, and the game in this tab has it too. It is the same
        for every tank, for Talking Tanks and for the chat.
      </p>
      {!sound.effects && (
        <p className="bubble-sounds__warning">
          The effects are off.{" "}
          <button type="button" className="button" onClick={() => setSound({ effects: true })}>
            Turn them on
          </button>
        </p>
      )}
      <div className="bubble-sounds__stage">
        <div className="bubble-sounds__field">
          {field && (
            <Field boxed field={field} players={talk.players} bubbles={bubbles} action={action} sounds={effects} />
          )}
        </div>
        <div className="bubble-sounds__buttons">
          <button type="button" className="button button--small button--primary" onClick={play(() => talk.one())}>
            One tank talks
          </button>
          <button type="button" className="button button--small" onClick={play(() => talk.fire())}>
            With a shot and an explosion
          </button>
          <button type="button" className="button button--small" onClick={play(() => talk.all(0))}>
            Ten at once
          </button>
          <button type="button" className="button button--small" onClick={play(() => talk.all(ROW))}>
            Ten in a row
          </button>
          <button
            type="button"
            className="button button--small"
            onClick={() => {
              startTrialRound();
              navigate({ view: "solo" });
            }}
          >
            Play a round with it
          </button>
        </div>
      </div>
      <h3>The sound</h3>
      <ul className="bubble-sounds__list" aria-label="The sound of a speech bubble">
        {RADIO_SOUNDS.map(({ id, name, about }) => (
          <li key={id}>
            <button
              type="button"
              className={`bubble-sounds__variant${id === chosen ? " bubble-sounds__variant--chosen" : ""}`}
              aria-pressed={id === chosen}
              onClick={() => choose(id)}
            >
              <strong>{name}</strong>
              <span>{about}</span>
            </button>
          </li>
        ))}
      </ul>
      <p>
        With a shot and an explosion, a tank talks as it fires, another one at the very moment of the explosion, and the
        one that is hit when it is destroyed. Ten at once are heard as one, and of ten in a row each is softer than the
        one before. In the round every tank talks each time it fires and when it is destroyed.
      </p>
    </section>
  );
}
