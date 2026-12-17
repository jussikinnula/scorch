import React, { useEffect, useMemo, useRef, useState } from "react";

import { ExplosionScale, FieldState, PlayerInfo, SHOTS_INTERVAL, Sky, TANK_TYPES } from "../../shared/protocol";
import { ballisticPower } from "../../shared/sim/ballistic";
import { createField, TANK_WIDTHS } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { blastRadius, isFunkyLast, launch, Shot, stepShots, STEPS_PER_SECOND } from "../../shared/sim/shots";
import { groundAt, hasCeiling } from "../../shared/sim/terrain";
import { findWeapon } from "../../shared/weapons";
import { ballsOfFire, ballTime, drawBlast } from "../components/blasts";
import Field, { Action, dropPartTraces, extendPartTrace, layoutField, noAction, Trace } from "../components/Field";
import { prepareFilms } from "../components/fire";
import { DyeId } from "../components/fireFilm";
import { smokeColor } from "../components/smoke";
import "./funkyPreview.css";

/** The looks of the hues to choose from (issue 383). */
const LOOKS: { id: DyeId | "now"; name: string; title: string; about: string }[] = [
  {
    id: "now",
    name: "0",
    title: "0 · Now",
    about: "The smoke alone is dyed, in the four measured hues, at six tenths of their light."
  },
  {
    id: "stronger",
    name: "1",
    title: "1 · Stronger smoke",
    about: "The smoke is brighter and more strongly dyed, and comes a little sooner. The fire stays as it is."
  },
  {
    id: "glowing",
    name: "2",
    title: "2 · Glowing smoke",
    about: "As 1, and what glows behind the smoke and the light around the ball have the hue too."
  },
  {
    id: "tinted",
    name: "3",
    title: "3 · Tinted fire",
    about: "As 2, and the fire has the hue at the edge of the ball. Its middle stays hot and pale."
  },
  {
    id: "waves",
    name: "4",
    title: "4 · A second hue",
    about: "As 2, with a second of the four hues that wanders through the smoke: a hint of the waves of the original."
  },
  {
    id: "spread",
    name: "5",
    title: "5 · Hues further apart",
    about:
      "As 2, but in gold, violet, red and rose. These are our own and not the hues measured from the original, of which three are near each other."
  }
];
type LookId = (typeof LOOKS)[number]["id"];
const dyeOf = (id: LookId) => (id === "now" ? undefined : id);

const SHOTS = [
  { id: "one", name: "A Funky Bomb" },
  { id: "three", name: "Three at once" },
  { id: "beside", name: "Beside a MIRV and a Baby Nuke" }
] as const;
type ShotId = (typeof SHOTS)[number]["id"];

/** What is fired in each shot, and how far from the target each comes down. */
const FIRED: Record<ShotId, { weapon: string; aside: number }[]> = {
  one: [{ weapon: "funky-bomb", aside: 0 }],
  three: [-260, 0, 260].map((aside) => ({ weapon: "funky-bomb", aside })),
  beside: [
    { weapon: "funky-bomb", aside: 0 },
    { weapon: "mirv", aside: -330 },
    { weapon: "baby-nuke", aside: 420 }
  ]
};

const SCALES: { id: ExplosionScale; name: string }[] = [
  { id: "normal", name: "Normal" },
  { id: "medium", name: "Medium" },
  { id: "large", name: "Large" }
];
const SKIES: { id: Sky; name: string }[] = [
  { id: "stars", name: "Night" },
  { id: "plain", name: "Day" },
  { id: "sunset", name: "Sunset" },
  { id: "cavern", name: "Cavern" },
  { id: "storm", name: "Stormy" }
];
const SPEEDS = [
  { id: "1", name: "As in the game" },
  { id: "0.5", name: "½" },
  { id: "0.25", name: "¼" },
  { id: "0.1", name: "⅒" },
  { id: "0", name: "Stopped" }
] as const;
const ZOOMS = [
  { id: "2.4", name: "Close" },
  { id: "1", name: "The whole field" }
] as const;
const SIZES = [
  { id: "page", name: "As wide as fits" },
  { id: "phone", name: "Phone" }
] as const;

const NAMES = ["Ann", "Bo", "Cy", "Di", "Ed"];
const PLAYERS: PlayerInfo[] = NAMES.map((name, id) => ({
  id,
  name,
  connected: true,
  wins: 0,
  money: 0,
  score: 0,
  interest: 0,
  tank: TANK_TYPES[id % TANK_TYPES.length],
  team: id
}));

/** Nearly level land, so that the bombs of a Funky Bomb do not fall back into one hole and can be told apart. */
const GENTLE = { bumpiness: 5, slope: 5, flattenPeaks: false };

/** The game's own large field with five tanks on it: the same land for a seed. */
function makeField(seed: number, sky: Sky, scale: ExplosionScale): FieldState {
  const widths = Object.fromEntries(PLAYERS.map((player) => [player.id, TANK_WIDTHS[player.tank]]));
  const ids = PLAYERS.map((player) => player.id);
  const scenery = { sky, ground: "earth" as const, seed };
  const field = createField(ids, createRandom(seed), 0, "none", widths, "large", GENTLE, scenery);
  return { ...field, scale, wind: 40 };
}

type Point = { x: number; y: number };

/** The top of the ground at a place, which in the cavern is under the ceiling. */
const levelAt = (field: FieldState, x: number) => groundAt(field.terrain, x, field.height, hasCeiling(field));

/** Where a shot comes down unless a point of the field was pressed: on the ground beside the middle tank. */
function usualTarget(field: FieldState): Point {
  const middle = [...field.tanks].sort((a, b) => a.x - b.x)[2];
  const x = Math.round(middle.x + 70);
  return { x, y: levelAt(field, x) };
}

/** A projectile at a target, from the tank that is the furthest from it. */
function shotAt(field: FieldState, weapon: string, target: Point, id: number): Shot {
  const shooter = [...field.tanks].sort((a, b) => Math.abs(b.x - target.x) - Math.abs(a.x - target.x))[0];
  const aimed = { ...shooter, angle: shooter.x < target.x ? 60 : 120 };
  const power = field.scenery?.sky === "cavern" ? null : ballisticPower(field, aimed, target);
  if (power !== null) return launch({ ...aimed, power }, id, weapon);
  // Out of the reach of every tank, or under the ceiling of the cavern: it falls on the target
  return { id, owner: shooter.id, weapon, x: target.x, y: Math.max(1, target.y - 60), vx: 0, vy: 250 };
}

/** The projectiles of a shot, around a target. */
const shotsOf = (field: FieldState, shot: ShotId, target: Point): Shot[] =>
  FIRED[shot].map(({ weapon, aside }, i) => {
    const x = Math.min(field.width - 5, Math.max(5, target.x + aside));
    return shotAt(field, weapon, aside ? { x, y: levelAt(field, x) } : target, i + 1);
  });

/** How long before the first explosion the shot is joined, in steps: its flight up there is the same in every look. */
const LEAD = 33;
/** How long after everything is over the next shot comes with Repeat on, in milliseconds. */
const PAUSE = 2600;
const STEPS = Math.round((STEPS_PER_SECOND * SHOTS_INTERVAL) / 1000);

interface Battle {
  field: FieldState;
  shots: Shot[];
  nextId: number;
  /** Where each bomb of a Funky Bomb was thrown from, by its id: it waits there for its turn. */
  thrown: Map<number, Point>;
  /** When the next tick of the simulation is, on the clock of the page. */
  next: number;
  /** Since when nothing has moved. */
  quiet: number | null;
}

/**
 * A shot played by the simulation of the game, on a clock that can be slowed down and stopped: what flies and explodes
 * goes to each of the fields that are shown, so that they all show the same shot.
 */
function useBattle(
  start: FieldState,
  shot: ShotId,
  speed: number,
  repeat: boolean,
  count: number,
  target: Point | null,
  fired: number
) {
  const actions = useRef<Action[]>([]);
  while (actions.current.length < count) actions.current.push(noAction());
  const clock = useRef(1000);
  const [field, setField] = useState(start);
  const latest = useRef({ speed, repeat });
  latest.current = { speed, repeat };

  useEffect(() => {
    let battle: Battle;
    let round = 0;
    const begin = () => {
      // Each time a little beside the last, so that the explosions are not all the same one
      const beside = Math.round(60 * Math.sin(round * 2.4));
      const usual = usualTarget(start);
      const x = Math.min(start.width - 5, Math.max(5, (target ?? usual).x + (target ? 0 : beside)));
      const at = target ?? { x, y: levelAt(start, x) };
      round++;
      const fresh = (): Battle => {
        const copy = structuredClone(start);
        return {
          field: copy,
          shots: shotsOf(copy, shot, at),
          nextId: 100,
          thrown: new Map(),
          next: clock.current,
          quiet: null
        };
      };
      // Played once unseen to know when it first goes off, and joined a moment before that
      const unseen = fresh();
      let steps = 0;
      while (unseen.shots.length > 0 && steps < 3000) {
        const moved = stepShots(unseen.field, unseen.shots, () => unseen.nextId++);
        unseen.shots = moved.shots;
        steps++;
        if (moved.events.some((event) => event.event === "explode")) break;
      }
      battle = fresh();
      for (let step = 0; step < steps - LEAD; step++)
        battle.shots = stepShots(battle.field, battle.shots, () => battle.nextId++).shots;
      for (const action of actions.current) Object.assign(action, noAction());
      setField(structuredClone(battle.field));
    };

    /** Moves the battle by the time between two tellings of the server, and tells the fields what happened. */
    const advance = (now: number) => {
      let told = false;
      for (let step = 0; step < STEPS; step++) {
        const moved = stepShots(battle.field, battle.shots, () => battle.nextId++);
        battle.shots = moved.shots;
        for (const { id, x, y, part, wait } of moved.shots)
          if (part !== undefined && wait) battle.thrown.set(id, { x, y });
        for (const event of moved.events) {
          if (event.event === "explode") {
            const { x, y, radius, weapon, part } = event;
            for (const action of actions.current) {
              action.explosions.push({ x, y, radius, weapon, part, at: now });
              // The trace of a thrown bomb ends where it went off: of those of its part, the one that came nearest
              const away = (trace: Trace) => Math.abs(trace.points[trace.points.length - 1].x - x);
              const [trace] = [...action.traces.values()]
                .filter((each) => part !== undefined && each.part === part)
                .sort((a, b) => away(a) - away(b));
              if (trace) extendPartTrace(trace, { x, y }, battle.field);
              if (isFunkyLast({ weapon, radius, part }, battle.field.scale)) dropPartTraces(action.traces);
            }
          } else if (event.event !== "burn" && event.event !== "beam") told = true;
        }
      }
      const seen = battle.shots
        .filter((each) => !each.landing && !each.settlement && !each.wait && !each.last)
        .map(({ id, owner, weapon, x, y, part }) => ({ id, owner, weapon, x, y, part }));
      for (const action of actions.current) {
        for (const each of seen) {
          if (each.part === undefined) continue;
          const trace = action.traces.get(each.id) ?? { owner: each.owner, part: each.part, points: [] };
          const from = battle.thrown.get(each.id);
          if (trace.points.length === 0 && from) trace.points.push(from);
          extendPartTrace(trace, each, battle.field);
          action.traces.set(each.id, trace);
        }
        action.previous = action.shots;
        action.shots = seen;
        action.at = now;
      }
      if (told) setField(structuredClone(battle.field));
    };

    begin();
    let frame = 0;
    let last = performance.now();
    const tick = (real: number) => {
      const { speed, repeat } = latest.current;
      clock.current += Math.min(100, Math.max(0, real - last)) * speed;
      last = real;
      while (clock.current >= battle.next) {
        if (battle.shots.length > 0) advance(battle.next);
        else battle.quiet ??= battle.next;
        battle.next += SHOTS_INTERVAL;
      }
      if (battle.quiet !== null && repeat && clock.current - battle.quiet > PAUSE) begin();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [start, shot, target, fired, count]);

  return { field, actions: actions.current, clock };
}

/** The frames a second and the longest frame of the last second, read from requestAnimationFrame. */
function useFrameRate() {
  const [rate, setRate] = useState({ fps: 0, worst: 0 });
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let times: number[] = [];
    let shown = last;
    const tick = (now: number) => {
      times.push(now - last);
      last = now;
      if (now - shown > 1000) {
        setRate({ fps: Math.round((times.length * 1000) / (now - shown)), worst: Math.round(Math.max(...times)) });
        times = [];
        shown = now;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  return rate;
}

function Choice<T extends string>({
  label,
  options,
  value,
  onChange
}: {
  label: string;
  options: readonly { id: T; name: string; letter?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="funky__choice" role="group" aria-label={label}>
      <span className="funky__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === value ? "funky__button funky__button--on" : "funky__button"}
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.letter ? `${option.letter} · ${option.name}` : option.name}
        </button>
      ))}
    </div>
  );
}

/** The colours of each sky behind the balls that are drawn one by one, from the top down: near those of the fields. */
const BEHIND: Partial<Record<Sky, [string, string]>> = {
  stars: ["#05060f", "#101634"],
  plain: ["#4d7fc4", "#a9c8ea"],
  sunset: ["#4a2b5e", "#e0764a"],
  cavern: ["#15100d", "#2a1f19"],
  storm: ["#20242e", "#4a505e"]
};
/** The moments of a ball that are drawn one by one, from 0 (it goes off) to 1 (its smoke is all that is left). */
const MOMENTS = [0.12, 0.35, 0.55, 0.75, 0.95];
const CELL = 60;

/** The four hues of a look one by one, at five moments of their life, with the last large ball after them. */
function Strip({ look, sky, soft }: { look: LookId; sky: Sky; soft: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const columns = 4 * MOMENTS.length + 4;
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    const fill = context.createLinearGradient(0, 0, 0, 2 * CELL);
    BEHIND[sky]!.forEach((color, i) => fill.addColorStop(i, color));
    context.setTransform(2, 0, 0, 2, 0, 0);
    context.fillStyle = fill;
    context.fillRect(0, 0, columns * CELL, 2 * CELL);
    const radius = 22;
    const weapon = "funky-bomb";
    const balls = [0, 1, 2, 3].flatMap((part) =>
      MOMENTS.map((age, i) => ({
        x: (part * MOMENTS.length + i + 0.5) * CELL,
        radius,
        part: part as number | undefined,
        age
      }))
    );
    const last = blastRadius(findWeapon(weapon)!) * 2;
    balls.push({ x: (columns - 2) * CELL, radius: last, part: undefined, age: 0.45 });
    let next = 0;
    let frame = 0;
    // A ball a frame, so that the page does not stop while the pictures of them all are made
    const draw = () => {
      const { age, ...ball } = balls[next++];
      const explosion = { ...ball, y: CELL, weapon, at: 0 };
      context.save();
      if (ball.part === undefined) {
        context.translate(ball.x, CELL);
        context.scale(0.6, 0.6);
        context.translate(-ball.x, -CELL);
      }
      drawBlast(
        context,
        explosion,
        age * ballTime(explosion, "normal"),
        "normal",
        0.5,
        soft,
        false,
        smokeColor(sky),
        dyeOf(look)
      );
      context.restore();
      if (next < balls.length) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [look, sky, soft, columns]);
  return <canvas ref={canvas} className="funky__strip" width={columns * CELL * 2} height={2 * CELL * 2} />;
}

/**
 * A trial of stronger hues for the bombs of a Funky Bomb (issue 383), played by the simulation of the game on its own
 * field, beside the look of now. Not linked from anywhere.
 */
export default function FunkyPreview() {
  const [look, setLook] = useState<LookId>("glowing");
  const [shot, setShot] = useState<ShotId>("one");
  const [scale, setScale] = useState<ExplosionScale>("normal");
  const [sky, setSky] = useState<Sky>("stars");
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]["id"]>("0.5");
  const [zoom, setZoom] = useState<(typeof ZOOMS)[number]["id"]>("2.4");
  const [size, setSize] = useState<(typeof SIZES)[number]["id"]>("page");
  const [soft, setSoft] = useState(false);
  const [repeat, setRepeat] = useState(true);
  const [full, setFull] = useState(false);
  const [seed, setSeed] = useState(383);
  const [target, setTarget] = useState<Point | null>(null);
  const [fired, setFired] = useState(0);
  const fields = useRef<HTMLElement>(null);
  const rate = useFrameRate();

  const start = useMemo(() => makeField(seed, sky, scale), [seed, sky, scale]);
  const battle = useBattle(start, shot, Number(speed), repeat, full ? 1 : LOOKS.length, target, fired);
  const clock = () => battle.clock.current;

  // The pictures of every look that is shown are made ahead together: the fields leave it to the page here
  useEffect(() => {
    let stop = () => {};
    const wait = setTimeout(() => {
      const canvas = fields.current?.querySelector<HTMLCanvasElement>(".field canvas, canvas.field");
      if (!canvas) return;
      const shown = full ? [look] : LOOKS.map(({ id }) => id);
      const balls = ballsOfFire(scale).flatMap((ball) =>
        ball.kind === "funky" ? shown.map((id) => ({ ...ball, dye: dyeOf(id) })) : [ball]
      );
      stop = prepareFilms(balls, smokeColor(sky), layoutField(start, canvas.width, canvas.height).scale);
    }, 300);
    return () => {
      clearTimeout(wait);
      stop();
    };
  }, [full, look, sky, scale, zoom, size, start]);

  const fireAt = (point: Point) => {
    setTarget(point);
    setFired((n) => n + 1);
  };

  // Seen close, a pane shows the part of the field around where the shot comes down
  const near = Number(zoom);
  const { x, y } = target ?? usualTarget(start);
  const part = (middle: number) => Math.min(1 - 1 / near, Math.max(0, middle - 0.5 / near)) * 100;
  const close = {
    width: `${near * 100}%`,
    transform: `translate(${-part(x / start.width)}%, ${-part((y - 75) / start.height)}%)`
  };
  const rates = `${rate.fps} frames a second, longest frame ${rate.worst} ms`;

  const playing = (
    <>
      <Choice
        label="Shot"
        options={SHOTS}
        value={shot}
        onChange={(next) => {
          setShot(next);
          setFired((n) => n + 1);
        }}
      />
      <Choice label="Speed" options={SPEEDS} value={speed} onChange={setSpeed} />
      <Choice label="Sky" options={SKIES} value={sky} onChange={setSky} />
    </>
  );

  return (
    <section className={full ? "funky funky--full" : "funky"} ref={fields}>
      <h2>The hues of a Funky Bomb</h2>
      <p className="funky__note">
        A trial page: which of these should the game have? Press a field to fire at that place. The shots are played by
        the game&apos;s own simulation, so the sizes, the craters, the damage and the timing are the same in every look.
        The last large ball and the other weapons are as they are now.
      </p>
      <ul className="funky__about">
        {LOOKS.map((each) => (
          <li key={each.id}>
            <strong>{`${each.title}:`}</strong> {each.about}
          </li>
        ))}
      </ul>
      {!full && (
        <div className="funky__controls">
          {playing}
          <Choice label="Scale" options={SCALES} value={scale} onChange={setScale} />
          <Choice label="Seen" options={ZOOMS} value={zoom} onChange={setZoom} />
          <Choice label="Size" options={SIZES} value={size} onChange={setSize} />
          <div className="funky__choice">
            <button type="button" className="funky__button" onClick={() => setFired((n) => n + 1)}>
              Fire again
            </button>
            <button
              type="button"
              className="funky__button"
              onClick={() => {
                setTarget(null);
                setSeed((n) => n + 1);
              }}
            >
              Another land
            </button>
            <label className="funky__check">
              <input type="checkbox" checked={repeat} onChange={(event) => setRepeat(event.target.checked)} /> Repeat
            </label>
            <label className="funky__check">
              <input type="checkbox" checked={soft} onChange={(event) => setSoft(event.target.checked)} /> Reduced
              motion
            </label>
            <span className="funky__rate">{rates}</span>
          </div>
        </div>
      )}
      {full && (
        <>
          <Field
            field={battle.field}
            players={PLAYERS}
            action={battle.actions[0]}
            wind={start.wind}
            onPoint={fireAt}
            trial={{ dye: dyeOf(look), clock, soft }}
          />
          <div className="funky__over">
            <button type="button" className="funky__button" onClick={() => setFull(false)}>
              Back
            </button>
            <Choice label="Look" options={LOOKS} value={look} onChange={setLook} />
            {playing}
            <span className="funky__rate">{rates}</span>
          </div>
        </>
      )}
      {/* Not drawn behind the whole window, so that its frame rate is its own */}
      {!full && (
        <>
          <div className={`funky__panes funky__panes--${size}`}>
            {LOOKS.map(({ id, title }, i) => (
              <figure key={id} className="funky__pane">
                <figcaption>
                  {title}{" "}
                  <button
                    type="button"
                    className="funky__button"
                    aria-label={`${title}, whole window`}
                    onClick={() => {
                      setLook(id);
                      setFull(true);
                    }}
                  >
                    Whole window
                  </button>
                </figcaption>
                <div className="funky__window" style={{ aspectRatio: `${start.width} / ${start.height}` }}>
                  <div
                    className="funky__field"
                    style={{ ...close, "--shape": `${start.width} / ${start.height}` } as React.CSSProperties}
                  >
                    <Field
                      field={battle.field}
                      players={PLAYERS}
                      action={battle.actions[i]}
                      wind={start.wind}
                      boxed
                      onPoint={fireAt}
                      trial={{ dye: dyeOf(id), clock, soft }}
                    />
                  </div>
                </div>
              </figure>
            ))}
          </div>
          <h3>The four hues one by one</h3>
          <p className="funky__note">
            Each bomb at five moments of its life, from the fire to the last of its smoke, and the last large ball.
          </p>
          {LOOKS.map(({ id, title }) => (
            <figure key={id} className="funky__moments">
              <figcaption>{title}</figcaption>
              <Strip look={id} sky={sky} soft={soft} />
            </figure>
          ))}
        </>
      )}
    </section>
  );
}
