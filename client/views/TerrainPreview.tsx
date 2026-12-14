import React, { useEffect, useMemo, useState } from "react";

import { FieldState, Mountain, PlayerInfo, Sky, TANK_TYPES, TerrainChange } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { blastRadius } from "../../shared/sim/shots";
import { applyTerrainOp, DEFAULT_LAND, Terrain } from "../../shared/sim/terrain";
import { findWeapon } from "../../shared/weapons";
import Field, { noAction, TerrainTrial } from "../components/Field";
import { DIRT_COLORS, dirtColor } from "../components/Scenery";
import { Ground, GroundStrip, TerrainLook } from "../components/terrainLook";
import "./terrainPreview.css";

type Look = { id: TerrainLook; letter: string; name: string; about: string };

/** The looks of the ground to choose from (issue 275). */
const LOOKS: Look[] = [
  { id: "now", letter: "0", name: "Now", about: "The ground as it is now: the original's colours, dither and grass." },
  {
    id: "lit",
    letter: "A",
    name: "Lit",
    about:
      "The texture of now, with light: no light line along the edge, but light on the faces turned to the sky's " +
      "side, shade on the others, a soft darker band under the surface, darker deeper down, and a faint shadow in " +
      "crater bottoms, under overhangs and on the underside of dirt over air."
  },
  {
    id: "grains",
    letter: "B",
    name: "Grains and stones",
    about:
      "The light of A, and a finer picture at the pixels of the field: the colour wanders a little in patches and " +
      "grains, small stones lit from the side of the light, grass of many blades of different lengths and shades, " +
      "some leaning, and the burnt dirt charred in patches."
  },
  {
    id: "deep",
    letter: "C",
    name: "Deep",
    about:
      "As B, stronger: a deeper band and depth, more light on the slopes, larger and more stones, denser grass and " +
      "faint layers in the dirt."
  }
];

const COLOR_NAMES: Record<string, string> = {
  "#d7d7be": "Pale",
  "#9a6545": "Brown",
  "#51fb51": "Green",
  "#248e24": "Dark green",
  "#db9271": "Salmon",
  "#92db71": "Light green"
};

/** Every kind of ground: the six colours, the three mountains and the Cavern, whose dirt is salmon. */
type Kind = { id: string; name: string; ground: Ground; cavern?: boolean };
const KINDS: Kind[] = [
  ...DIRT_COLORS.map((color) => ({ id: color, name: COLOR_NAMES[color], ground: { color } })),
  ...(["rock", "ice", "snow"] as Mountain[]).map((mountain) => ({
    id: mountain,
    name: mountain[0].toUpperCase() + mountain.slice(1),
    ground: { mountain }
  })),
  { id: "cavern", name: "Cavern", ground: { color: "#db9271" }, cavern: true }
];

const DAYS: { id: Sky; name: string }[] = [
  { id: "shaded", name: "Shaded" },
  { id: "plain", name: "Plain" },
  { id: "sunset", name: "Sunset" }
];
const NIGHTS: { id: Sky; name: string }[] = [
  { id: "stars", name: "Stars" },
  { id: "black", name: "Black" },
  { id: "storm", name: "Stormy" }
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

/** The game's own large field of four tanks for a kind of ground, or for all of them side by side. */
function makeField(kind: Kind | null, seed: number): { field: FieldState; strips?: GroundStrip[] } {
  const make = (sky: Sky, mountain: Mountain | undefined, at: number) =>
    createField([0, 1, 2, 3], createRandom(at), 0, "none", {}, "large", DEFAULT_LAND, {
      sky,
      ground: "earth",
      seed: at,
      ...(mountain ? { mountain } : {})
    });
  if (kind) {
    const mountain = "mountain" in kind.ground ? kind.ground.mountain : undefined;
    const at = "color" in kind.ground ? seedOf(kind.ground.color, seed) : seed;
    return { field: make(kind.cavern ? "cavern" : "shaded", mountain, at) };
  }
  // Every ground side by side, each in a strip of its own; the last is the Cavern, with its ceiling
  const field = make("shaded", undefined, seed);
  const width = field.width / KINDS.length;
  const strips = KINDS.map((each, i) => ({
    from: Math.round(i * width),
    ground: each.ground,
    seed: "color" in each.ground ? seedOf(each.ground.color, seed + i * 100) : seed + i
  }));
  const cave = make("cavern", undefined, seed);
  const from = strips[strips.length - 1].from;
  const terrain = field.terrain.map((column, x) => (x >= from ? cave.terrain[x] : column));
  return { field: { ...field, terrain, tanks: field.tanks.filter((tank) => tank.x < from - 20) }, strips };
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
  options: readonly { id: T; name: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="terrain__choice" role="group" aria-label={label}>
      <span className="terrain__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === value ? "terrain__button terrain__button--on" : "terrain__button"}
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.name}
        </button>
      ))}
    </div>
  );
}

const title = (look: Look) => `${look.letter} · ${look.name}`;

/** Napalm burnt into the dirt in the middle of each strip of a field, or at a few places of a field of one ground. */
function burns(field: FieldState, strips: GroundStrip[] | undefined): TerrainChange[] {
  const places = strips
    ? strips.map((strip, i) => (strip.from + (strips[i + 1]?.from ?? field.width)) / 2)
    : [0.2, 0.5, 0.8].map((at) => at * field.width);
  return places.map((middle) => {
    const depths = Array.from({ length: 40 }, (_, k) => Math.round(4 * Math.sin((Math.PI * (k + 0.5)) / 40)));
    return { op: "scorch", x: Math.round(middle - 20), depths };
  });
}

/**
 * A trial of the looks of the ground (issue 275): every kind of ground side by side on the game's own field, under a
 * sky of the day and one of the night, in each look beside the ground of now, with buttons to blast a crater of a
 * Nuke and to drop a ball of dirt, to see the light follow the dirt and the redraw after it. Not linked from anywhere.
 */
export default function TerrainPreview() {
  const [kindId, setKindId] = useState<string>("all");
  const [day, setDay] = useState<Sky>("shaded");
  const [night, setNight] = useState<Sky>("stars");
  const [look, setLook] = useState<TerrainLook>("grains");
  const [full, setFull] = useState(false);
  const [seed, setSeed] = useState(275);
  const [changes, setChanges] = useState<TerrainChange[]>([]);
  const rate = useFrameRate();

  const kind = KINDS.find((each) => each.id === kindId) ?? null;
  const made = useMemo(() => makeField(kind, seed), [kindId, seed]);
  // The land with Napalm burnt into it, and the craters and the dirt dropped on it since, settled after each
  const field = useMemo(() => {
    const base = made.field;
    const terrain: Terrain = base.terrain.map((column) => [...column]);
    const burnt: Terrain = terrain.map(() => []);
    for (const change of [...burns(base, made.strips), ...changes])
      applyTerrainOp(terrain, change, base.height, burnt, true);
    // The tanks stand on what is left under them, and come down to it as in a game
    const tanks = base.tanks.map((tank) => {
      let y = base.height;
      for (let x = Math.round(tank.x) - 7; x <= Math.round(tank.x) + 7; x++) {
        const column = terrain[x] ?? [];
        const i = column[0] === 0 && column.length > 2 ? 2 : 0;
        if (column.length > i) y = Math.min(y, column[i]);
      }
      return { ...tank, y };
    });
    return { ...base, terrain, burnt, tanks };
  }, [made, changes]);

  const random = useMemo(() => createRandom(seed * 31 + changes.length), [seed, changes.length]);
  const nuke = () => {
    const x = Math.floor((0.08 + 0.84 * random()) * field.width);
    const column = field.terrain[x] ?? [];
    const ground = column[column[0] === 0 && column.length > 2 ? 2 : 0] ?? field.height;
    const r = blastRadius(findWeapon("nuke")!);
    setChanges((all) => [...all, { op: "carve", x, y: ground, r }, { op: "settle" }]);
  };
  const drop = () => {
    const x = Math.floor((0.08 + 0.84 * random()) * field.width);
    const column = field.terrain[x] ?? [];
    const ground = column[column[0] === 0 && column.length > 2 ? 2 : 0] ?? field.height;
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

  const cavern = !!kind?.cavern;
  const skies: { sky: Sky; name: string }[] = cavern
    ? [{ sky: "cavern", name: "Cavern" }]
    : [
        { sky: day, name: `Day: ${DAYS.find((each) => each.id === day)!.name}` },
        { sky: night, name: `Night: ${NIGHTS.find((each) => each.id === night)!.name}` }
      ];
  const under = (sky: Sky): FieldState => ({ ...field, scenery: { ...field.scenery!, sky } });
  const trial = (id: TerrainLook): TerrainTrial => ({ look: id, ...(made.strips ? { strips: made.strips } : {}) });
  const actions = useMemo(() => LOOKS.map(() => skies.map(() => noAction())), [skies.length, seed, kindId]);

  return (
    <section className="terrain">
      <h2>The ground</h2>
      <p className="terrain__note">
        Issue 275: the ground a step more photorealistic, with the original&apos;s colours and character. All of it is
        drawn inside the outline of the dirt, so its edge stays sharp. Only the look: the terrain, the craters and what
        the dirt does are as before. The picture comes from the place and the seed, so every screen sees the same, and
        it stays in place when the dirt is carved or falls; the light is read from the dirt each time it changes.
      </p>
      <div className="terrain__controls">
        <Choice
          label="Ground"
          options={[{ id: "all", name: "Every ground" }, ...KINDS.map((each) => ({ id: each.id, name: each.name }))]}
          value={kindId}
          onChange={(id) => {
            setKindId(id);
            setChanges([]);
          }}
        />
        <Choice label="Day" options={DAYS} value={day} onChange={setDay} />
        <Choice label="Night" options={NIGHTS} value={night} onChange={setNight} />
        <Choice
          label="Large"
          options={LOOKS.map((each) => ({ id: each.id, name: `${each.letter} ${each.name}` }))}
          value={look}
          onChange={setLook}
        />
        <div className="terrain__choice">
          <button type="button" className="terrain__button" onClick={nuke}>
            Blast a Nuke
          </button>
          <button type="button" className="terrain__button" onClick={drop}>
            Drop dirt
          </button>
          <button type="button" className="terrain__button" onClick={() => setChanges([])}>
            Mend the land
          </button>
          <button
            type="button"
            className="terrain__button"
            onClick={() => {
              setChanges([]);
              setSeed((n) => n + 1);
            }}
          >
            Another round
          </button>
          <button type="button" className="terrain__button" onClick={() => setFull(true)}>
            Whole window
          </button>
          <span className="terrain__rate" role="status">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
        </div>
      </div>
      <ul className="terrain__about">
        {LOOKS.map((each) => (
          <li key={each.id}>
            <strong>{title(each)}:</strong> {each.about}
          </li>
        ))}
      </ul>
      {full && (
        <>
          {/* The look chosen as large over the whole window, under the sky of the day, as a game draws it */}
          <Field field={under(skies[0].sky)} players={PLAYERS} action={actions[0][0]} terrain={trial(look)} />
          <button type="button" className="terrain__button terrain__back" onClick={() => setFull(false)}>
            Back
          </button>
          <span className="terrain__float">
            <button type="button" className="terrain__button" onClick={nuke}>
              Nuke
            </button>
            <button type="button" className="terrain__button" onClick={drop}>
              Dirt
            </button>
            <span className="terrain__rate">
              {rate.fps} frames a second, longest frame {rate.worst} ms
            </span>
          </span>
        </>
      )}
      {/* Hidden under the whole window, so that only its field is drawn while its frame rate is measured */}
      <div className={`terrain__grid terrain__grid--${skies.length}`} hidden={full}>
        {!full &&
          LOOKS.map((each, row) =>
            skies.map((sky, column) => (
              <figure key={`${each.id} ${sky.sky}`} className="terrain__pane">
                <figcaption>
                  {title(each)} — {sky.name}
                </figcaption>
                <Field
                  field={under(sky.sky)}
                  players={PLAYERS}
                  action={actions[row]?.[column]}
                  boxed
                  terrain={trial(each.id)}
                />
                {made.strips && (
                  <div className="terrain__strips" aria-hidden>
                    {KINDS.map((ground) => (
                      <span key={ground.id}>{ground.name}</span>
                    ))}
                  </div>
                )}
              </figure>
            ))
          )}
      </div>
    </section>
  );
}
