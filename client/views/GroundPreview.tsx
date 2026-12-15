import React, { useEffect, useMemo, useState } from "react";

import { FieldState, Mountain, PlayerInfo, Sky, TANK_TYPES, TerrainChange } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { blastRadius } from "../../shared/sim/shots";
import { applyTerrainOp, DEFAULT_LAND, Terrain } from "../../shared/sim/terrain";
import { findWeapon } from "../../shared/weapons";
import Field, { Action, noAction } from "../components/Field";
import { GROUND_LIGHTS, GROUND_LOOKS } from "../components/groundLook";
import { dirtColor } from "../components/Scenery";
import "./groundPreview.css";

/** Every kind of ground of the game: the six colours of dirt, the three mountains, and the Cavern in one of the colours. */
type Kind = { id: string; name: string; color?: string; mountain?: Mountain; cavern?: boolean };
const KINDS: Kind[] = [
  { id: "pale", name: "Pale", color: "#d7d7be" },
  { id: "brown", name: "Brown", color: "#9a6545" },
  { id: "salmon", name: "Salmon", color: "#db9271" },
  { id: "light", name: "Light green", color: "#92db71" },
  { id: "green", name: "Green (moss)", color: "#51fb51" },
  { id: "dark", name: "Dark green (tufts)", color: "#248e24" },
  { id: "rock", name: "Rock", mountain: "rock" },
  { id: "ice", name: "Ice", mountain: "ice" },
  { id: "snow", name: "Snow", mountain: "snow" },
  { id: "cavern", name: "Cavern", color: "#9a6545", cavern: true }
];

type Choosable<T> = { id: T; name: string };
const DAYS: Choosable<Sky>[] = [
  { id: "sunset", name: "Sunset" },
  { id: "shaded", name: "Shaded" },
  { id: "plain", name: "Plain" }
];
const NIGHTS: Choosable<Sky>[] = [
  { id: "stars", name: "Stars" },
  { id: "storm", name: "Stormy" },
  { id: "black", name: "Black" }
];

const PLAYERS: PlayerInfo[] = ["Ann", "Bo", "Cy", "Di", "Eve", "Flo"].map((name, id) => ({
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
/** Two of the tanks are hurt, so that their smoke is seen against the ground too. */
const ENERGIES = [100, 35, 100, 70, 15, 100];
/** The wind of the trial, which leans the smoke and drifts the clouds. */
const WIND = 30;

/** A seed from `from` on whose dirt is of a colour. */
function seedOf(color: string, from: number) {
  let seed = from;
  while (dirtColor({ seed }) !== color) seed++;
  return seed;
}

/** The game's own large field of six tanks for a kind of ground, with a patch that Napalm has burnt. */
function makeField(kind: Kind, seed: number): FieldState {
  const at = kind.color ? seedOf(kind.color, seed) : seed;
  const field = createField([0, 1, 2, 3, 4, 5], createRandom(at), 0, "none", {}, "large", DEFAULT_LAND, {
    sky: kind.cavern ? "cavern" : "shaded",
    ground: "earth",
    seed: at,
    ...(kind.mountain ? { mountain: kind.mountain } : {})
  });
  const tanks = field.tanks.map((tank) => ({ ...tank, energy: ENERGIES[tank.id], angle: tank.id % 2 ? 125 : 55 }));
  return { ...field, tanks };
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

function Choice<T extends string | number>({
  label,
  options,
  value,
  onChange
}: {
  label: string;
  options: readonly Choosable<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="ground__choice" role="group" aria-label={label}>
      <span className="ground__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === value ? "ground__button ground__button--on" : "ground__button"}
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.name}
        </button>
      ))}
    </div>
  );
}

const title = (look: number) => `${look} · ${GROUND_LOOKS[look].name}`;
const LOOKS = GROUND_LOOKS.map((_, id) => ({ id, name: title(id) }));
const LIGHTS = GROUND_LIGHTS.map((each, id) => ({ id, name: each.name }));
const VIEWS: Choosable<"looks" | "grounds">[] = [
  { id: "looks", name: "One ground in every look" },
  { id: "grounds", name: "Every ground in one look" }
];

/** The first choice of a list that the address of the page asks for, e.g. ?ground=rock&look=2, or a value of its own. */
function asked<T extends string | number>(name: string, options: readonly Choosable<T>[], otherwise: T) {
  const wanted = new URLSearchParams(window.location.search).get(name);
  return options.find((option) => String(option.id) === wanted)?.id ?? otherwise;
}

/**
 * A trial of grounds that go together with the skies and the tanks (issue 302): every kind of ground on the game's own
 * field with its skies, clouds, tanks and smoke, by day and by night, in each look beside the look of now, and over
 * the whole window as on a TV. Not linked from anywhere.
 */
export default function GroundPreview() {
  const [view, setView] = useState(() => asked("view", VIEWS, "looks"));
  const [kindId, setKindId] = useState(() => asked("ground", KINDS, "brown"));
  const [day, setDay] = useState(() => asked("day", DAYS, "sunset"));
  const [night, setNight] = useState(() => asked("night", NIGHTS, "stars"));
  const [look, setLook] = useState(() => asked("look", LOOKS, LOOKS[Math.min(1, LOOKS.length - 1)].id));
  const [light, setLight] = useState(() => asked("light", LIGHTS, 1));
  const [full, setFull] = useState<"day" | "night" | null>(() =>
    asked(
      "full",
      [
        { id: "day", name: "" },
        { id: "night", name: "" }
      ] as Choosable<"day" | "night">[],
      "" as "day"
    )
  );
  // Over the whole window, a tap on the picture hides the buttons and shows them again
  const [bare, setBare] = useState(false);
  const [seed, setSeed] = useState(302);
  const [changes, setChanges] = useState<TerrainChange[]>([]);
  const [burnt, setBurnt] = useState(false);
  const rate = useFrameRate();

  /** A field with the craters and the dirt dropped on it since, and the burnt patch. */
  const land = (made: FieldState): FieldState => {
    const terrain: Terrain = made.terrain.map((column) => [...column]);
    for (const change of changes)
      applyTerrainOp(terrain, change, made.height, undefined, made.scenery?.sky === "cavern");
    const topOf = (x: number) => {
      const column = terrain[x] ?? [];
      return column[made.scenery?.sky === "cavern" ? 2 : 0] ?? made.height;
    };
    // The tanks stand on what is left under them, and come down to it as in a game
    const tanks = made.tanks.map((tank) => {
      let y = made.height;
      for (let x = Math.round(tank.x) - 7; x <= Math.round(tank.x) + 7; x++) y = Math.min(y, topOf(x));
      return { ...tank, y };
    });
    const marks = terrain.map((_, x) => {
      const deep = 22 * Math.sqrt(Math.max(0, 1 - ((x - made.width * 0.36) / 90) ** 2));
      return burnt && deep > 1 ? [topOf(x), Math.min(made.height, Math.round(topOf(x) + deep))] : [];
    });
    return { ...made, terrain, tanks, ...(burnt ? { burnt: marks } : {}) };
  };

  const kind = KINDS.find((each) => each.id === kindId)!;
  const made = useMemo(() => new Map(KINDS.map((each) => [each.id, makeField(each, seed)])), [seed]);
  const fields = useMemo(() => {
    const shown = view === "grounds" && !full ? KINDS : [kind];
    return new Map(shown.map((each) => [each.id, land(made.get(each.id)!)]));
  }, [made, changes, burnt, kindId, view, full]);
  /** The field of a ground under a sky, the same object until either changes. */
  const under = useMemo(() => {
    const all = new Map<string, FieldState>();
    return (of: Kind, sky: Sky) => {
      const key = `${of.id} ${sky}`;
      const field = fields.get(of.id)!;
      if (!all.has(key)) all.set(key, of.cavern ? field : { ...field, scenery: { ...field.scenery!, sky } });
      return all.get(key)!;
    };
  }, [fields]);

  // The blasts of the panes, each its own: the latest of them, whose smoke the wind blows
  const actions = useMemo(() => new Map<string, Action>(), [kindId, seed, view]);
  const actionOf = (key: string) => {
    if (!actions.has(key)) actions.set(key, noAction());
    return actions.get(key)!;
  };

  const nuke = () => {
    const x = Math.floor((0.08 + 0.84 * Math.random()) * 1280);
    const r = blastRadius(findWeapon("nuke")!);
    // In every field shown, where its own ground is: the crater is the same place in each
    const field = fields.get(kindId) ?? [...fields.values()][0];
    const column = field.terrain[x] ?? [];
    const y = column[field.scenery?.sky === "cavern" ? 2 : 0] ?? field.height;
    for (const action of actions.values())
      action.explosions = [...action.explosions.slice(-3), { x, y, radius: r, weapon: "nuke", at: performance.now() }];
    setChanges((all) => [...all, { op: "carve", x, y, r }, { op: "settle" }]);
  };
  const drop = () => {
    const x = Math.floor((0.08 + 0.84 * Math.random()) * 1280);
    const r = blastRadius(findWeapon("dirt-ball")!);
    setChanges((all) => [...all, { op: "fill", x, y: Math.round(r * 2), r }, { op: "settle" }]);
  };
  const mend = () => {
    setChanges([]);
    setBurnt(false);
  };

  const skies = kind.cavern
    ? [{ id: "day", sky: "cavern" as Sky, name: "Cavern" }]
    : [
        { id: "day", sky: day, name: DAYS.find((each) => each.id === day)!.name },
        { id: "night", sky: night, name: NIGHTS.find((each) => each.id === night)!.name }
      ];

  const pane = (of: Kind, at: number, sky: Sky, caption: string) => {
    const key = `${of.id} ${at} ${sky}`;
    return (
      <figure key={key} className="ground__pane">
        <figcaption>{caption}</figcaption>
        <Field
          field={under(of, sky)}
          players={PLAYERS}
          action={actionOf(key)}
          wind={WIND}
          boxed
          ground={at}
          groundLight={light}
        />
      </figure>
    );
  };

  const tools = (
    <>
      <button type="button" className="ground__button" onClick={nuke}>
        Nuke
      </button>
      <button type="button" className="ground__button" onClick={drop}>
        Drop dirt
      </button>
      <button type="button" className="ground__button" onClick={() => setBurnt((on) => !on)} aria-pressed={burnt}>
        Burn
      </button>
      <button type="button" className="ground__button" onClick={mend}>
        Mend
      </button>
    </>
  );

  return (
    <section className="ground">
      <h2>The ground, with the skies and the tanks</h2>
      <p className="ground__note">
        Issue 302: how the ground goes together with the new skies and tanks. Only the picture of the ground differs
        between the looks. Its outline, the craters and what the dirt does are the same in all of them, and 0 is the
        game as it is.
      </p>
      <div className="ground__controls">
        <Choice label="View" options={VIEWS} value={view} onChange={setView} />
        <Choice
          label="Ground"
          options={KINDS}
          value={kindId}
          onChange={(id) => {
            setKindId(id);
            setChanges([]);
          }}
        />
        <Choice label="Day" options={DAYS} value={day} onChange={setDay} />
        <Choice label="Night" options={NIGHTS} value={night} onChange={setNight} />
        <Choice label="Look" options={LOOKS} value={look} onChange={setLook} />
        <Choice label="Light of the sky" options={LIGHTS} value={light} onChange={setLight} />
        <div className="ground__choice">
          {tools}
          <button type="button" className="ground__button" onClick={() => setSeed((n) => n + 1)}>
            Another round
          </button>
          <button type="button" className="ground__button" onClick={() => setFull("day")}>
            Whole window, as on a TV
          </button>
          <span className="ground__rate" role="status">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
        </div>
      </div>
      <ul className="ground__about">
        {GROUND_LOOKS.map((each, i) => (
          <li key={each.name}>
            <strong>{title(i)}:</strong> {each.about}
          </li>
        ))}
        <li>
          <strong>Light of the sky:</strong> how strongly the sky of the round colours the ground of looks 1 to 3: warm
          at sunset, a little blue by day, dim and blue at night, and darkest in the middle of the Cavern.
        </li>
      </ul>
      {full && (
        <>
          <div className="ground__behind" />
          <div onClick={() => setBare((on) => !on)}>
            <Field
              key={kindId}
              field={under(kind, full === "day" ? day : night)}
              players={PLAYERS}
              action={actionOf("full")}
              wind={WIND}
              ground={look}
              groundLight={light}
            />
          </div>
          <div className="ground__float" hidden={bare}>
            <button type="button" className="ground__button" onClick={() => setFull(null)}>
              Back
            </button>
            {LOOKS.map((each) => (
              <button
                key={each.id}
                type="button"
                className={each.id === look ? "ground__button ground__button--on" : "ground__button"}
                aria-pressed={each.id === look}
                onClick={() => setLook(each.id)}
              >
                {each.name}
              </button>
            ))}
            <select aria-label="Ground" value={kindId} onChange={(event) => setKindId(event.target.value)}>
              {KINDS.map((each) => (
                <option key={each.id} value={each.id}>
                  {each.name}
                </option>
              ))}
            </select>
            <button type="button" className="ground__button" onClick={() => setFull(full === "day" ? "night" : "day")}>
              {full === "day" ? "Night" : "Day"}
            </button>
            <button type="button" className="ground__button" onClick={() => setLight((light + 1) % LIGHTS.length)}>
              Light: {LIGHTS[light].name}
            </button>
            {tools}
            <span className="ground__rate">{rate.fps} fps. Tap the picture to hide the buttons.</span>
          </div>
        </>
      )}
      {/* Nothing under the whole window, so that its frame rate is its own */}
      {!full && (
        <div className="ground__grid">
          {view === "looks"
            ? GROUND_LOOKS.map((_, at) => skies.map((sky) => pane(kind, at, sky.sky, `${title(at)}, ${sky.name}`)))
            : KINDS.map((each) =>
                each.cavern
                  ? pane(each, look, "cavern", `${each.name}, ${title(look)}`)
                  : [day, night].map((sky) => pane(each, look, sky, `${each.name}, ${title(look)}`))
              )}
        </div>
      )}
    </section>
  );
}
