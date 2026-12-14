import React, { useEffect, useMemo, useState } from "react";

import { FieldState, Mountain, PlayerInfo, Sky, TANK_TYPES, TerrainChange } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { blastRadius } from "../../shared/sim/shots";
import { applyTerrainOp, DEFAULT_LAND, Terrain } from "../../shared/sim/terrain";
import { findWeapon } from "../../shared/weapons";
import Field, { noAction } from "../components/Field";
import { dirtColor } from "../components/Scenery";
import "./groundPreview.css";

type Look = { name: string; about: string };

const NOW = "As the ground is now in this pull request.";

/** The looks of the grass of the green and the dark green to choose from (issue 275). */
const GRASS_LOOKS: Look[] = [
  { name: "Now", about: `${NOW} Short dark blades in rows, and round stones of the other green.` },
  {
    name: "Lawn",
    about:
      "A dense lawn of short, fine blades, two or three for every few pixels, each dark at its root and lit at its " +
      "tip, leaning and bending a little, some a little yellower and some bluer, over darker ground; lighter and " +
      "darker in large patches. No stones."
  },
  {
    name: "Tufts",
    about:
      "A shorter lawn with tufts of longer, bent blades fanning out of one root, each tuft over a little shadow. No " +
      "stones."
  },
  {
    name: "Moss",
    about:
      "Small round cushions of moss close together, each lit from the upper left and darker where it meets the " +
      "next, with a few bright tips. No blades and no stones."
  }
];

/** The looks of the scanned mountains to choose from (issue 275). */
const MOUNTAIN_LOOKS: Look[] = [
  { name: "Now", about: `${NOW} The face of the mountain in the 16 colours of the original, dithered.` },
  {
    name: "Smooth",
    about:
      "The same mountain, its light worked out at every pixel of the field in smooth tones along the palette instead " +
      "of 16 dithered colours, with a fine relief of grains and knobs lit from the same side."
  },
  {
    name: "Weathered",
    about:
      "As Smooth, and deeper, darker gullies where less of the sky reaches, thin cracks in the rock, more snow on " +
      "the ledges turned up, and glints of the light on the ice."
  },
  {
    name: "Sunlit",
    about: "As Weathered, and the shadows that the ridges cast across the face, with a little more contrast."
  }
];

/** The grounds of the trial: the two greens of grass, the green that stays as it is, and the three mountains. */
type Kind = { id: string; name: string; color?: string; mountain?: Mountain };
const KINDS: Kind[] = [
  { id: "dark", name: "Dark green", color: "#248e24" },
  { id: "green", name: "Green", color: "#51fb51" },
  { id: "light", name: "Light green (stays as it is)", color: "#92db71" },
  { id: "rock", name: "Rock", mountain: "rock" },
  { id: "ice", name: "Ice", mountain: "ice" },
  { id: "snow", name: "Snow", mountain: "snow" }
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

/** The game's own large field of four tanks for a kind of ground. */
function makeField(kind: Kind, seed: number): FieldState {
  const at = kind.color ? seedOf(kind.color, seed) : seed;
  return createField([0, 1, 2, 3], createRandom(at), 0, "none", {}, "large", DEFAULT_LAND, {
    sky: "shaded",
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

/**
 * A trial of new looks of the greens and of the scanned mountains (issue 275): each ground on the game's own field,
 * under a sky of the day and one of the night, in each look beside the look of now, with buttons to blast a crater of
 * a Nuke and to drop a ball of dirt. Not linked from anywhere.
 */
export default function GroundPreview() {
  const [kindId, setKindId] = useState("dark");
  const [day, setDay] = useState<Sky>("shaded");
  const [night, setNight] = useState<Sky>("stars");
  const [large, setLarge] = useState(1);
  const [full, setFull] = useState(false);
  const [seed, setSeed] = useState(275);
  const [changes, setChanges] = useState<TerrainChange[]>([]);
  const rate = useFrameRate();

  const kind = KINDS.find((each) => each.id === kindId)!;
  const looks = kind.mountain ? MOUNTAIN_LOOKS : kind.id === "light" ? GRASS_LOOKS.slice(0, 1) : GRASS_LOOKS;
  const made = useMemo(() => makeField(kind, seed), [kindId, seed]);
  // The land with the craters and the dirt dropped on it since, settled after each
  const field = useMemo(() => {
    const terrain: Terrain = made.terrain.map((column) => [...column]);
    for (const change of changes) applyTerrainOp(terrain, change, made.height, undefined, true);
    // The tanks stand on what is left under them, and come down to it as in a game
    const tanks = made.tanks.map((tank) => {
      let y = made.height;
      for (let x = Math.round(tank.x) - 7; x <= Math.round(tank.x) + 7; x++) {
        const column = terrain[x] ?? [];
        if (column.length > 0) y = Math.min(y, column[0]);
      }
      return { ...tank, y };
    });
    return { ...made, terrain, tanks };
  }, [made, changes]);

  const random = useMemo(() => createRandom(seed * 31 + changes.length), [seed, changes.length]);
  const groundAt = (x: number) => (field.terrain[x] ?? [])[0] ?? field.height;
  const nuke = () => {
    const x = Math.floor((0.08 + 0.84 * random()) * field.width);
    const r = blastRadius(findWeapon("nuke")!);
    setChanges((all) => [...all, { op: "carve", x, y: groundAt(x), r }, { op: "settle" }]);
  };
  const drop = () => {
    const x = Math.floor((0.08 + 0.84 * random()) * field.width);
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

  const skies = [
    { sky: day, name: `Day: ${DAYS.find((each) => each.id === day)!.name}` },
    { sky: night, name: `Night: ${NIGHTS.find((each) => each.id === night)!.name}` }
  ];
  const under = (sky: Sky): FieldState => ({ ...field, scenery: { ...field.scenery!, sky } });
  const actions = useMemo(() => looks.map(() => skies.map(() => noAction())), [looks.length, seed, kindId]);
  const title = (look: number) => `${look} · ${looks[look].name}`;
  const shown = Math.min(large, looks.length - 1);

  return (
    <section className="ground">
      <h2>The greens and the mountains</h2>
      <p className="ground__note">
        Issue 275: new looks for the grass of the dark green and the green, and the scanned mountains made more like a
        photograph. The light green of single grains stays as it is. Everything is drawn from the place and the seed of
        the round, the same on every screen; the mountains are still drawn by us, in the colours of the original. Only
        the look changes: the terrain and what the dirt does are as before.
      </p>
      <div className="ground__controls">
        <Choice
          label="Ground"
          options={KINDS.map((each) => ({ id: each.id, name: each.name }))}
          value={kindId}
          onChange={(id) => {
            setKindId(id);
            setChanges([]);
          }}
        />
        <Choice label="Day" options={DAYS} value={day} onChange={setDay} />
        <Choice label="Night" options={NIGHTS} value={night} onChange={setNight} />
        <Choice
          label="Whole window"
          options={looks.map((each, i) => ({ id: i, name: title(i) }))}
          value={shown}
          onChange={setLarge}
        />
        <div className="ground__choice">
          <button type="button" className="ground__button" onClick={nuke}>
            Blast a Nuke
          </button>
          <button type="button" className="ground__button" onClick={drop}>
            Drop dirt
          </button>
          <button type="button" className="ground__button" onClick={() => setChanges([])}>
            Mend the land
          </button>
          <button
            type="button"
            className="ground__button"
            onClick={() => {
              setChanges([]);
              setSeed((n) => n + 1);
            }}
          >
            Another round
          </button>
          <button type="button" className="ground__button" onClick={() => setFull(true)}>
            Whole window
          </button>
          <span className="ground__rate" role="status">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
        </div>
      </div>
      <ul className="ground__about">
        {looks.map((each, i) => (
          <li key={each.name}>
            <strong>{title(i)}:</strong> {each.about}
          </li>
        ))}
      </ul>
      {full && (
        <>
          {/* The look chosen over the whole window, under the sky of the day, as a game draws it */}
          <Field
            key={`${kindId} ${shown}`}
            field={under(skies[0].sky)}
            players={PLAYERS}
            action={actions[0][0]}
            look={shown}
          />
          <button type="button" className="ground__button ground__back" onClick={() => setFull(false)}>
            Back
          </button>
          <span className="ground__float">
            <button type="button" className="ground__button" onClick={nuke}>
              Nuke
            </button>
            <button type="button" className="ground__button" onClick={drop}>
              Dirt
            </button>
            <span className="ground__rate">
              {rate.fps} frames a second, longest frame {rate.worst} ms
            </span>
          </span>
        </>
      )}
      {/* Hidden under the whole window, so that only its field is drawn while its frame rate is measured */}
      <div className="ground__grid" hidden={full}>
        {!full &&
          looks.map((each, row) =>
            skies.map((sky, column) => (
              <figure key={`${kindId} ${row} ${sky.sky}`} className="ground__pane">
                <figcaption>
                  {title(row)} — {sky.name}
                </figcaption>
                <Field field={under(sky.sky)} players={PLAYERS} action={actions[row]?.[column]} boxed look={row} />
              </figure>
            ))
          )}
      </div>
    </section>
  );
}
