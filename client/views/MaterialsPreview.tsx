import React, { useEffect, useMemo, useState } from "react";

import { FieldState, Mountain, PlayerInfo, Sky, TANK_TYPES, TerrainChange } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { blastRadius } from "../../shared/sim/shots";
import { applyTerrainOp, DEFAULT_LAND, Terrain } from "../../shared/sim/terrain";
import { findWeapon } from "../../shared/weapons";
import Field, { noAction } from "../components/Field";
import { LOOKS } from "../components/materialLooks";
import type { MaterialChoice } from "../components/materials";
import { DIRT_COLORS, dirtColor } from "../components/Scenery";
import "./materialsPreview.css";

/** The kinds of ground of the trial: the six colours of dirt, the three mountains, and the cave. */
type Kind = { id: string; name: string; color?: string; mountain?: Mountain; cave?: boolean };
const KINDS: Kind[] = [
  { id: "#d7d7be", name: "Pale", color: "#d7d7be" },
  { id: "#9a6545", name: "Brown", color: "#9a6545" },
  { id: "#db9271", name: "Salmon", color: "#db9271" },
  { id: "#51fb51", name: "Green", color: "#51fb51" },
  { id: "#248e24", name: "Dark green", color: "#248e24" },
  { id: "#92db71", name: "Light green", color: "#92db71" },
  { id: "rock", name: "Rock", mountain: "rock" },
  { id: "ice", name: "Ice", mountain: "ice" },
  { id: "snow", name: "Snow", mountain: "snow" },
  { id: "cavern", name: "Cavern", cave: true }
];

const DAYS: { id: Sky; name: string }[] = [
  { id: "shaded", name: "Shaded" },
  { id: "plain", name: "Plain" },
  { id: "sunset", name: "Sunset" }
];
const NIGHTS: { id: Sky; name: string }[] = [
  { id: "stars", name: "Stars" },
  { id: "black", name: "Black" },
  { id: "storm", name: "Stormy (wet ground)" }
];
const STRENGTHS = [
  { id: 0.6, name: "Gentle" },
  { id: 1, name: "As painted" },
  { id: 1.4, name: "Bold" }
];

const PLAYERS: PlayerInfo[] = ["Ann", "Bo", "Cy", "Di"].map((name, id) => ({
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

/** A seed from `from` on whose dirt is of a colour. */
function seedOf(color: string, from: number) {
  let seed = from;
  while (dirtColor({ seed }) !== color) seed++;
  return seed;
}

/** The game's own large field of four tanks for a kind of ground, the cave in a colour. */
function makeField(kind: Kind, caveColor: string, seed: number): FieldState {
  const at = kind.mountain ? seed : seedOf(kind.color ?? caveColor, seed);
  return createField([0, 1, 2, 3], createRandom(at), 0, "none", {}, "large", DEFAULT_LAND, {
    sky: kind.cave ? "cavern" : "shaded",
    ground: "earth",
    seed: at,
    ...(kind.mountain ? { mountain: kind.mountain } : {})
  });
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
  options: readonly { id: T; name: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="materials__choice" role="group" aria-label={label}>
      <span className="materials__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === value ? "materials__button materials__button--on" : "materials__button"}
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.name}
        </button>
      ))}
    </div>
  );
}

/** A pane that shows its field three times as large around the place the pointer is at, pixel for pixel. */
function Enlarged({ on, children }: { on: boolean; children: React.ReactNode }) {
  const [at, setAt] = useState({ x: 50, y: 70 });
  const move = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setAt({ x: ((event.clientX - box.left) / box.width) * 100, y: ((event.clientY - box.top) / box.height) * 100 });
  };
  return (
    <div className="materials__lens" onPointerMove={on ? move : undefined} onPointerDown={on ? move : undefined}>
      <div
        className={on ? "materials__lensed materials__lensed--on" : "materials__lensed"}
        style={on ? { transformOrigin: `${at.x}% ${at.y}%` } : undefined}
      >
        {children}
      </div>
    </div>
  );
}

const STORED = "scorch-materials-trial";

/** What was chosen on this device the last time, for each kind of ground. */
function storedLooks(): Record<string, number> {
  try {
    return JSON.parse(window.localStorage.getItem(STORED) ?? "{}") as Record<string, number>;
  } catch {
    return {};
  }
}

/**
 * A trial of materials for the ground (issue 305): each kind of ground on the game's own field, in each look beside
 * the look of now, under a sky of the day and one of the night, with buttons to blast a crater of a Nuke, to drop
 * dirt, to burn the ground, to see it enlarged and over the whole window. Not linked from anywhere.
 */
export default function MaterialsPreview() {
  const [kindId, setKindId] = useState(KINDS[0].id);
  const [caveColor, setCaveColor] = useState(DIRT_COLORS[1]);
  const [day, setDay] = useState<Sky>("shaded");
  const [night, setNight] = useState<Sky>("stars");
  const [chosen, setChosen] = useState<Record<string, number>>(storedLooks);
  const [strength, setStrength] = useState(1);
  const [large, setLarge] = useState(false);
  const [full, setFull] = useState<Sky | null>(null);
  const [seed, setSeed] = useState(305);
  const [changes, setChanges] = useState<TerrainChange[]>([]);
  const rate = useFrameRate();

  const kind = KINDS.find((each) => each.id === kindId)!;
  const looks = LOOKS[kind.id];
  const pick = (look: number) => {
    const next = { ...chosen, [kind.id]: look };
    setChosen(next);
    try {
      window.localStorage.setItem(STORED, JSON.stringify(next));
    } catch {
      // The choice is then only kept while the page is open
    }
  };
  const picked = Math.min(chosen[kind.id] ?? 0, looks.length - 1);

  const made = useMemo(() => makeField(kind, caveColor, seed), [kindId, caveColor, seed]);
  // The land with the craters, the dirt dropped on it and the burns since, settled after each
  const field = useMemo(() => {
    const terrain: Terrain = made.terrain.map((column) => [...column]);
    const burnt: Terrain = made.terrain.map(() => []);
    for (const change of changes) applyTerrainOp(terrain, change, made.height, burnt, !!kind.cave);
    // The tanks stand on what is left under them, and come down to it as in a game
    const tanks = made.tanks.map((tank) => {
      let y = made.height;
      for (let x = Math.round(tank.x) - 7; x <= Math.round(tank.x) + 7; x++) {
        const column = terrain[x] ?? [];
        const ground = kind.cave && column[0] === 0 ? column[2] : column[0];
        if (ground !== undefined) y = Math.min(y, ground);
      }
      return { ...tank, y };
    });
    return { ...made, terrain, burnt, tanks };
  }, [made, changes]);

  const random = useMemo(() => createRandom(seed * 31 + changes.length), [seed, changes.length]);
  const groundAt = (x: number) => {
    const column = field.terrain[x] ?? [];
    return (kind.cave && column[0] === 0 ? column[2] : column[0]) ?? field.height;
  };
  const somewhere = () => Math.floor((0.08 + 0.84 * random()) * field.width);
  const nuke = () => {
    const x = somewhere();
    const r = blastRadius(findWeapon("nuke")!);
    setChanges((all) => [...all, { op: "carve", x, y: groundAt(x), r }, { op: "settle" }]);
  };
  const drop = () => {
    const x = somewhere();
    const ground = groundAt(x);
    const r = blastRadius(findWeapon("dirt-ball")!);
    // A ball of dirt high over the ground and the half of it in a cut below, so that it all falls
    const y = Math.max(r, ground - 2.5 * r);
    setChanges((all) => [
      ...all,
      { op: "carve", x: x + r, y: ground + r / 2, r: Math.round(r / 2) },
      { op: "fill", x, y: Math.round(y), r },
      { op: "settle" }
    ]);
  };
  const burn = () => {
    // Napalm that lay a few pixels deep over a stretch of the ground
    const x = Math.min(field.width - 140, somewhere());
    setChanges((all) => [...all, { op: "scorch", x, depths: Array.from({ length: 120 }, () => 3) }]);
  };
  const mend = () => setChanges([]);

  const skies = kind.cave
    ? [{ sky: "cavern" as Sky, name: "Cavern" }]
    : [
        { sky: day, name: `Day: ${DAYS.find((each) => each.id === day)!.name}` },
        { sky: night, name: `Night: ${NIGHTS.find((each) => each.id === night)!.name}` }
      ];
  const under = (sky: Sky): FieldState => ({ ...field, scenery: { ...field.scenery!, sky } });
  const actions = useMemo(() => looks.map(() => [noAction(), noAction()]), [looks, seed, kindId]);
  // What each pane draws its ground in: only the look of its row, for the kind that is shown
  const choices = useMemo<MaterialChoice[]>(
    () => looks.map((_, look) => ({ looks: { [kind.id]: look }, strength })),
    [looks, kind.id, strength]
  );
  const title = (look: number) => `${look} · ${looks[look].name}`;
  const summary = KINDS.map((each) => {
    const look = Math.min(chosen[each.id] ?? 0, LOOKS[each.id].length - 1);
    return `${each.name} ${look} · ${LOOKS[each.id][look].name}`;
  }).join(", ");
  const tools = (
    <>
      <button type="button" className="materials__button" onClick={nuke}>
        Blast a Nuke
      </button>
      <button type="button" className="materials__button" onClick={drop}>
        Drop dirt
      </button>
      <button type="button" className="materials__button" onClick={burn}>
        Burn the ground
      </button>
      <button type="button" className="materials__button" onClick={mend}>
        Mend the land
      </button>
      <button
        type="button"
        className="materials__button"
        onClick={() => {
          mend();
          // The next round of this ground: for a colour, the next seed that draws it
          setSeed(made.scenery!.seed + 1);
        }}
      >
        Another round
      </button>
    </>
  );

  return (
    <section className="materials">
      <h2>The materials of the ground</h2>
      <p className="materials__note">
        Issue 305: what the ground of each colour, the mountains and the cave could be made of, painted so that it looks
        like the real thing, as finely as this screen shows it. The colour is still the measured one: every material of
        a colour is of that colour as a whole, and the mountains are in the colours of their palettes. Everything is
        drawn with code from the place and the seed of the round, the same on every screen. Only the look changes: the
        outline, the craters and what the dirt does are as before. A fine picture is painted coarsely at once and
        sharpens in a second or two.
      </p>
      <div className="materials__controls">
        <Choice
          label="Ground"
          options={KINDS}
          value={kindId}
          onChange={(id) => {
            setKindId(id);
            mend();
          }}
        />
        {kind.cave && (
          <Choice
            label="Colour"
            options={KINDS.filter((each) => each.color).map((each) => ({ id: each.color!, name: each.name }))}
            value={caveColor}
            onChange={setCaveColor}
          />
        )}
        <Choice
          label="My choice"
          options={looks.map((_, look) => ({ id: look, name: title(look) }))}
          value={picked}
          onChange={pick}
        />
        {!kind.cave && <Choice label="Day" options={DAYS} value={day} onChange={setDay} />}
        {!kind.cave && <Choice label="Night" options={NIGHTS} value={night} onChange={setNight} />}
        <Choice label="Strength" options={STRENGTHS} value={strength} onChange={setStrength} />
        <div className="materials__choice">
          <span className="materials__label">Try</span>
          {tools}
          <button
            type="button"
            className={large ? "materials__button materials__button--on" : "materials__button"}
            aria-pressed={large}
            onClick={() => setLarge(!large)}
          >
            Enlarged ×3
          </button>
          <button type="button" className="materials__button" onClick={() => setFull(skies[0].sky)}>
            Whole window
          </button>
          <span className="materials__rate" role="status">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
        </div>
      </div>
      <p className="materials__note">
        <strong>My choices:</strong> {summary}. Strength: {STRENGTHS.find((each) => each.id === strength)!.name}.
        {large && " Enlarged: move the pointer over a field, or tap it, to look at another place."}
      </p>
      <ul className="materials__about">
        {looks.map((each, look) => (
          <li key={each.name}>
            <strong>{title(look)}:</strong> {each.about}
          </li>
        ))}
      </ul>
      {full && (
        <>
          {/* The look chosen over the whole window, as a game draws it on a TV */}
          <Field
            key={`${kindId} ${picked} ${full}`}
            field={under(full)}
            players={PLAYERS}
            action={actions[0][0]}
            materials={choices[picked]}
          />
          <button type="button" className="materials__button materials__back" onClick={() => setFull(null)}>
            Back
          </button>
          <span className="materials__float">
            {looks.map((_, look) => (
              <button
                key={look}
                type="button"
                className={look === picked ? "materials__button materials__button--on" : "materials__button"}
                onClick={() => pick(look)}
              >
                {title(look)}
              </button>
            ))}
            {skies.length > 1 && (
              <button
                type="button"
                className="materials__button"
                onClick={() => setFull(full === skies[0].sky ? skies[1].sky : skies[0].sky)}
              >
                Day / night
              </button>
            )}
            {tools}
            <span className="materials__rate">
              {rate.fps} frames a second, longest frame {rate.worst} ms
            </span>
          </span>
        </>
      )}
      {/* Hidden under the whole window, so that only its field is drawn while its frame rate is measured */}
      <div className={skies.length > 1 ? "materials__grid" : "materials__grid materials__grid--one"} hidden={!!full}>
        {!full &&
          looks.map((_, row) =>
            skies.map((sky, column) => (
              <figure key={`${kindId} ${row} ${sky.sky}`} className="materials__pane">
                <figcaption>
                  {title(row)} — {sky.name}
                </figcaption>
                <Enlarged on={large}>
                  <Field
                    field={under(sky.sky)}
                    players={PLAYERS}
                    action={actions[row][column]}
                    boxed
                    materials={choices[row]}
                  />
                </Enlarged>
              </figure>
            ))
          )}
      </div>
    </section>
  );
}
