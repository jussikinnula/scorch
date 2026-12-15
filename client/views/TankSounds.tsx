import React, { useEffect, useMemo, useRef, useState } from "react";

import {
  FieldState,
  PlayerInfo,
  ServerMessage,
  SHOTS_INTERVAL,
  TANK_TYPES,
  TerrainChange
} from "../../shared/protocol";
import { TANK_WIDTHS } from "../../shared/sim/field";
import { DEATH_KINDS, DeathKind, deathShot, Shot, stepShots, STEPS_PER_SECOND } from "../../shared/sim/shots";
import Field from "../components/Field";
import { BlowLook, endOf } from "../components/wrecks";
import { Api } from "../hooks/useApiConnection";
import { useFieldView } from "../hooks/useFieldView";
import { navigate } from "../routes";
import { effects, setSound, useSound } from "../sound/sound";
import { BLOW_SOUNDS, END_SOUNDS, loadWreck, saveWreck, startTrialRound, WreckChoice } from "../sound/wreck";
import "./tankSounds.css";

/**
 * The trial of the sounds of a tank that blows up (issue 315, the page #/tank-sounds). The tanks are destroyed by the
 * simulation of the game and shown and heard by what shows and plays a round (useFieldView, Field), so that what is heard
 * here is what is heard in the game. Not linked from anywhere; it goes once a sound is chosen.
 */

const DEATH_NAMES: Record<DeathKind, string> = {
  vanish: "Nothing else",
  missile: "Missile",
  "baby-nuke": "Baby Nuke",
  nuke: "Nuke",
  "funky-bomb": "Funky Bomb",
  napalm: "Napalm",
  beam: "Beam",
  sparks: "Sparks",
  dirt: "Dirt"
};
type DeathChoice = DeathKind | "any";
/** "Any" draws them as often as the game does. */
const DEATHS: { id: DeathChoice; name: string }[] = [
  { id: "vanish", name: DEATH_NAMES.vanish },
  { id: "any", name: "Any, as in the game" },
  ...DEATH_KINDS.filter(({ death }) => death !== "vanish").map(({ death }) => ({ id: death, name: DEATH_NAMES[death] }))
];
type FlyChoice = BlowLook | "any";
const FLIES: { id: FlyChoice; name: string }[] = [
  { id: "any", name: "Any" },
  { id: "drop", name: "Two plates drop" },
  { id: "plates", name: "Six plates fly" },
  { id: "turret", name: "The turret flies" }
];

const COUNT = 5;
const SLOT = 124;
const HEIGHT = 230;
const SEED = 315;
/** How long after each other the tanks of a row are destroyed, in milliseconds. */
const ROW = 1100;

/** A small field with five tanks, each of which blows up in the way that was asked for: that is drawn from its id. */
function makeField(flies: FlyChoice, first: number) {
  const width = SLOT * COUNT;
  const ground = (x: number) => Math.round(176 + 7 * Math.sin(x / 41) + 3 * Math.sin(x / 17));
  const tops = Array.from({ length: width }, (_, x) => ground(x));
  const players: PlayerInfo[] = [];
  let id = first;
  const tanks = Array.from({ length: COUNT }, (_, i) => {
    while (flies !== "any" && endOf(SEED, id).blow !== flies) id++;
    const tank = TANK_TYPES[(id * 3 + i) % TANK_TYPES.length];
    const x = SLOT * (i + 0.5);
    const half = TANK_WIDTHS[tank] / 2 + 2;
    for (let at = Math.floor(x - half); at <= Math.ceil(x + half); at++) tops[at] = ground(x);
    players.push({ id, name: "", connected: true, wins: 0, money: 0, score: 0, interest: 0, tank, team: 0 });
    const angle = i % 2 ? 125 : 50;
    const made = {
      id,
      x,
      y: ground(x),
      angle,
      power: 500,
      energy: 100,
      shield: 0,
      shieldMax: 0,
      width: TANK_WIDTHS[tank]
    };
    id++;
    return made;
  });
  const field: FieldState = {
    width,
    height: HEIGHT,
    terrain: tops.map((top) => [top, HEIGHT]),
    tanks,
    wind: 30,
    walls: "none",
    scenery: { sky: "plain", ground: "earth", seed: SEED }
  };
  return { field, players, next: id };
}

const STEPS = Math.round((STEPS_PER_SECOND * SHOTS_INTERVAL) / 1000);

/** A battle of tanks that only blow up, told as the server tells a round. */
class Battle {
  readonly api: Api;
  players: PlayerInfo[] = [];
  private listener: (message: ServerMessage) => void = () => {};
  private field: FieldState | null = null;
  private shots: Shot[] = [];
  private waiting: { at: number; tank: number }[] = [];
  private nextShot = 1;
  private firstId = 0;
  private timer: number | null = null;

  constructor(private readonly changed: () => void) {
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

  fresh(flies: FlyChoice) {
    const { field, players, next } = makeField(flies, this.firstId);
    this.firstId = next % 200;
    [this.field, this.players, this.shots, this.waiting] = [field, players, [], []];
    this.listener({ type: "shots", shots: [] });
    this.listener({ type: "field", field: structuredClone(field) });
    this.changed();
  }

  /** Destroys so many tanks, one each time so many milliseconds have gone. There is a new field when too few are left. */
  destroy(count: number, apart: number, death: DeathChoice, flies: FlyChoice) {
    const left = () => this.field?.tanks.filter(({ energy }) => energy > 0) ?? [];
    if (left().length < count || this.waiting.length > 0) this.fresh(flies);
    const now = performance.now();
    this.waiting = left()
      .slice(0, count)
      .map(({ id }, i) => ({ at: now + 60 + i * apart, tank: id }));
    this.death = death;
    this.timer ??= window.setInterval(() => this.tick(), SHOTS_INTERVAL);
  }
  private death: DeathChoice = "vanish";

  stop() {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
  }

  private tick() {
    const field = this.field;
    if (!field) return;
    let told = false;
    while (this.waiting.length > 0 && this.waiting[0].at <= performance.now()) {
      const tank = field.tanks.find(({ id }) => id === this.waiting[0].tank)!;
      this.waiting.shift();
      // One that another has already destroyed has an explosion of its own coming
      if (tank.energy <= 0) continue;
      tank.energy = 0;
      told = true;
      let left = Math.random() * DEATH_KINDS.reduce((sum, { seen }) => sum + seen, 0);
      const kind =
        this.death === "any"
          ? DEATH_KINDS.find(({ seen }) => (left -= seen) < 0)
          : DEATH_KINDS.find(({ death }) => death === this.death);
      this.shots.push(deathShot(tank, tank.id, this.nextShot++, kind));
    }
    const changes: TerrainChange[] = [];
    for (let step = 0; step < STEPS; step++) {
      const moved = stepShots(field, this.shots, () => this.nextShot++);
      this.shots = moved.shots;
      for (const event of moved.events) {
        if (event.event === "explode") {
          const { x, y, radius, weapon, part } = event;
          this.listener({ type: "explode", x, y, radius, weapon, ...(part === undefined ? {} : { part }) });
        } else if (event.event === "beam") {
          const { x1, y1, x2, y2, weapon } = event;
          this.listener({ type: "beam", x1, y1, x2, y2, weapon });
        } else if (event.event === "burn") {
          const { id, x, depths, weapon } = event;
          this.listener({ type: "burn", id, x, depths, weapon });
        } else {
          if (event.event === "terrain") changes.push(...event.ops);
          told = true;
        }
      }
    }
    if (told) this.listener({ type: "terrain", changes, tanks: structuredClone(field.tanks) });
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
    if (this.shots.length === 0 && this.waiting.length === 0) this.stop();
  }
}

function Choice<T extends string>({
  label,
  options,
  value,
  onChange
}: {
  label: string;
  options: readonly { id: T; name: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <label className="tank-sounds__choice">
      {label}
      <select className="weapon__select" value={value} onChange={(event) => onChange(event.target.value as T)}>
        {options.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function TankSounds() {
  const sound = useSound();
  const [chosen, setChosen] = useState<WreckChoice>(loadWreck);
  const [death, setDeath] = useState<DeathChoice>("vanish");
  const [flies, setFlies] = useState<FlyChoice>("any");
  const [, redraw] = useState(0);
  const battle = useMemo(() => new Battle(() => redraw((n) => n + 1)), []);
  const { field, action } = useFieldView(battle.api, "");
  const latest = useRef({ death, flies });
  latest.current = { death, flies };

  useEffect(() => {
    battle.fresh("any");
    return () => battle.stop();
  }, [battle]);

  const play = (count: number, apart = 0) => {
    effects.touched();
    battle.destroy(count, apart, latest.current.death, latest.current.flies);
  };
  const choose = (changed: Partial<WreckChoice>) => {
    const choice = { ...chosen, ...changed };
    setChosen(choice);
    saveWreck(choice);
    effects.setWreck(choice);
    play(1);
  };

  const list = <T extends string>(
    label: string,
    options: readonly { id: T; name: string; about: string }[],
    value: T,
    onChoose: (id: T) => void
  ) => (
    <ul className="tank-sounds__list" aria-label={label}>
      {options.map(({ id, name, about }) => (
        <li key={id}>
          <button
            type="button"
            className={`tank-sounds__variant${id === value ? " tank-sounds__variant--chosen" : ""}`}
            aria-pressed={id === value}
            onClick={() => onChoose(id)}
          >
            <strong>{name}</strong>
            <span>{about}</span>
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <section className="tank-sounds">
      <h2>A tank that blows up is heard</h2>
      <p>
        Issue 315. Press a sound to choose it: a tank blows up with it, and the game in this tab has it too. The plates
        and the turret are heard when they are seen to land.
      </p>
      {!sound.effects && (
        <p className="tank-sounds__warning">
          The effects are off.{" "}
          <button type="button" className="button" onClick={() => setSound({ effects: true })}>
            Turn them on
          </button>
        </p>
      )}
      <div className="tank-sounds__stage">
        <div className="tank-sounds__field">
          {field && <Field boxed field={field} players={battle.players} action={action} sounds={effects} />}
        </div>
        <div className="tank-sounds__buttons">
          <button type="button" className="button button--small button--primary" onClick={() => play(1)}>
            One tank
          </button>
          <button type="button" className="button button--small" onClick={() => play(COUNT, ROW)}>
            Five in a row
          </button>
          <button type="button" className="button button--small" onClick={() => play(COUNT)}>
            Five at once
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
      <div className="tank-sounds__buttons">
        <Choice label="It goes up in" options={DEATHS} value={death} onChange={setDeath} />
        <Choice
          label="What flies"
          options={FLIES}
          value={flies}
          onChange={(wanted) => {
            setFlies(wanted);
            battle.fresh(wanted);
          }}
        />
      </div>
      <h3>1. As the tank blows up</h3>
      {list("As the tank blows up", BLOW_SOUNDS, chosen.blow, (blow) => choose({ blow }))}
      <h3>2. As its energy runs out, 1.2 seconds before</h3>
      {list("As its energy runs out", END_SOUNDS, chosen.end, (end) => choose({ end }))}
    </section>
  );
}
