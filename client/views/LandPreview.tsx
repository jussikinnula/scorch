import React, { useMemo, useState } from "react";

import { PlayerInfo, Scenery, TANK_TYPES } from "../../shared/protocol";
import { TANK_WIDTHS } from "../../shared/sim/field";
import { STYLE_INFO, StyleGround, styledField, TERRAIN_STYLES, TerrainStyle } from "../../shared/sim/terrainStyles";
import Field, { noAction } from "../components/Field";
import { dirtColor } from "../components/Scenery";
import numbers from "./landNumbers.json";
import "./landPreview.css";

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
const WIDTHS = Object.fromEntries(PLAYERS.map(({ id, tank }) => [id, TANK_WIDTHS[tank]]));

/** What each style is, for the one who chooses. */
const ABOUT: Record<TerrainStyle, string> = {
  now: "The land of the game: three waves joined with smoothstep, which stops flat at each of its points, and bumps of 12 pixels on top.",
  gentle:
    "As high as now, but four waves of halving width, each a third of the last, joined so that a slope goes on through each point: no shelves on the sides of the hills, and a fine grain of a pixel or two on the slopes.",
  rolling:
    "Fewer, rounder and lower hills with broad valleys between them: the tops start lower, at a third of the height, and less of the land is steep.",
  mesas:
    "Three or four levels of broad flat tops with sides nearly as steep as cliffs between them, and a little rubble on the tops. On rock.",
  dunes:
    "A row of dunes with a long gentle side towards the wind and a short steep side away from it, on a slow swell, with small ripples. On sand."
};

const SKIES = [
  { id: "plain", name: "Plain" },
  { id: "sunset", name: "Sunset" },
  { id: "stars", name: "Stars" }
] as const;
type SkyChoice = (typeof SKIES)[number]["id"];

const LAYOUTS = [
  { id: "two", name: "Two in a row" },
  { id: "one", name: "One in a row" }
] as const;
type LayoutChoice = (typeof LAYOUTS)[number]["id"];

type Numbers = (typeof numbers)["styles"]["now"];

/** The rows of the table of numbers: what was measured, and how to read it. */
const ROWS: { name: string; about: string; value: (n: Numbers) => string }[] = [
  { name: "Highest hill", about: "% of the height from the top", value: (n) => `${n.highest} %` },
  { name: "Deepest valley", about: "% of the height from the top", value: (n) => `${n.lowest} %` },
  { name: "Middle of the land", about: "% of the height from the top", value: (n) => `${n.middle} %` },
  { name: "Slope", about: "mean, over 8 px", value: (n) => `${n.slope}°` },
  { name: "Steep slope", about: "the steepest tenth begins at", value: (n) => `${n.slope90}°` },
  { name: "Steeper than 45°", about: "% of the land, over 8 px", value: (n) => `${n.steep45} %` },
  {
    name: "Level ground",
    about: "% of the land a tank stands on with less than 4 px to dig",
    value: (n) => `${n.level} %`
  },
  {
    name: "Spot dug for a tank",
    about: "pixels, mean and the deepest tenth",
    value: (n) => `${n.notch} / ${n.notch90}`
  },
  { name: "Slips when driven", about: "% of drives of 80 px that slip and fall", value: (n) => `${n.slips} %` },
  { name: "Stopped when driven", about: "% of drives stopped by a slope too steep", value: (n) => `${n.blocked} %` },
  { name: "Neighbours hidden", about: "% with no straight line of fire", value: (n) => `${n.hidden} %` },
  {
    name: "Hill between neighbours",
    about: "px over the higher tank, mean and the highest tenth",
    value: (n) => `${n.hill} / ${n.hill90}`
  },
  { name: "Height between neighbours", about: "px, mean", value: (n) => `${n.climb}` },
  { name: "Shooter hits", about: "% of first shots", value: (n) => `${n.hit.shooter} %` },
  { name: "Tosser hits", about: "% within three shots", value: (n) => `${n.hit.tosser} %` },
  { name: "Chooser hits", about: "% within three shots", value: (n) => `${n.hit.chooser} %` },
  { name: "Spoiler hits", about: "% of first shots", value: (n) => `${n.hit.spoiler} %` },
  { name: "Dirt that falls", about: "px² into the crater of a Missile under a tank", value: (n) => `${n.dirt}` },
  { name: "How far it falls", about: "px, mean", value: (n) => `${n.drop}` }
];

/**
 * The forms of the land to choose from (issue 467): the land of the game beside four other styles at the same seed,
 * each drawn with the game's own dirt and light on its own ground, and what each would change in play, measured with
 * the simulation (tools/terrain/measure.ts). Not linked from anywhere; no game uses the styles.
 */
export default function LandPreview() {
  const [seed, setSeed] = useState(1);
  const [sky, setSky] = useState<SkyChoice>("plain");
  const [ground, setGround] = useState<GroundChoice>("suited");
  const [layout, setLayout] = useState<LayoutChoice>("two");
  const action = useMemo(noAction, []);
  const fields = useMemo(
    () =>
      TERRAIN_STYLES.map((style) => {
        const dirt = ground === "suited" ? STYLE_INFO[style].ground : ground === "seed" ? null : ground;
        const scenery: Scenery = { sky, ground: "earth", seed: dirt ? seedOfDirt(seed, dirt) : seed };
        return {
          style,
          field: styledField(
            style,
            PLAYERS.map(({ id }) => id),
            seed,
            WIDTHS,
            0,
            scenery
          )
        };
      }),
    [seed, sky, ground]
  );

  return (
    <section className="view terrain">
      <h2>Forms of the land</h2>
      <p className="terrain__note">
        A trial for issue 467. The land of the game now, and four other styles of profile at the same seed, with the
        tanks at the same places. Nothing in a game changes: every round has the land of &quot;Now&quot;.
      </p>
      <div className="terrain__controls">
        <div className="terrain__choice">
          <span className="terrain__label">Seed</span>
          <button type="button" className="terrain__button" onClick={() => setSeed((s) => Math.max(1, s - 1))}>
            −
          </button>
          <input
            className="terrain__seed"
            aria-label="Seed"
            type="number"
            min={1}
            value={seed}
            onChange={(event) => setSeed(Math.max(1, Math.floor(Number(event.target.value)) || 1))}
          />
          <button type="button" className="terrain__button" onClick={() => setSeed((s) => s + 1)}>
            +
          </button>
          <button
            type="button"
            className="terrain__button"
            onClick={() => setSeed(1 + Math.floor(Math.random() * 100000))}
          >
            Any
          </button>
        </div>
        <Choice label="Ground" options={GROUNDS} value={ground} onChange={setGround} />
        <Choice label="Sky" options={SKIES} value={sky} onChange={setSky} />
        <Choice label="Panes" options={LAYOUTS} value={layout} onChange={setLayout} />
      </div>
      <div className={layout === "one" ? "terrain__panes terrain__panes--one" : "terrain__panes"}>
        {fields.map(({ style, field }) => (
          <figure
            key={style}
            className="terrain__pane"
            style={{ "--shape": `${field.width} / ${field.height}` } as React.CSSProperties}
          >
            <figcaption>
              <strong>{STYLE_INFO[style].name}</strong> {ABOUT[style]}
            </figcaption>
            <Field key={`${seed} ${sky} ${ground}`} field={field} players={PLAYERS} action={action} wind={0} boxed />
          </figure>
        ))}
      </div>

      <h3>What each would change in play</h3>
      <p className="terrain__note">
        Measured with the simulation of the game over seeds 1 to {numbers.seeds}, with {numbers.tanks} tanks at the same
        places in every style, the default land and wind (tools/terrain/measure.ts). Each computer player fires from
        each tank at the tank it chooses, with the Baby Missile.
      </p>
      <div className="terrain__table">
        <table>
          <thead>
            <tr>
              <th />
              {TERRAIN_STYLES.map((style) => (
                <th key={style}>{STYLE_INFO[style].name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.name}>
                <th>
                  {row.name}
                  <span>{row.about}</span>
                </th>
                {TERRAIN_STYLES.map((style) => (
                  <td key={style}>{row.value(numbers.styles[style])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>What has to be decided</h3>
      <ul className="terrain__about">
        <li>
          <strong>Whether any of them is wanted at all.</strong> The original has one kind of profile, and the land of
          now is our reading of it (docs/ORIGINAL.md, &quot;The land&quot;). Every style here is our own.
        </li>
        <li>
          <strong>An option or the default.</strong> As a setting of the game (a &quot;Land style&quot; beside Bumpiness
          and Slope) it has to be sent with the settings, which changes the protocol: a new version, and a client and a
          server of different versions do not play together. As a change of the default it changes the rules for
          everyone with no choice, and the game is further from the original in every round.
        </li>
        <li>
          <strong>Random by the ground.</strong> A third way: each style comes with the ground it suits (Dunes on sand,
          Mesas on rock), chosen from the seed as the ground is now. Still a change of the rules that every client must
          have.
        </li>
        <li>
          <strong>The land settings.</strong> The styles are drawn at the default land: Bumpiness, Slope and Flatten
          Peaks would have to be given a meaning in each, and the Cavern and the scanned mountains stay as they are.
        </li>
      </ul>
    </section>
  );
}

const GROUNDS = [
  { id: "suited", name: "Suited to each" },
  { id: "seed", name: "Of the seed" },
  { id: "soil", name: "Soil" },
  { id: "rock", name: "Rock" },
  { id: "sand", name: "Sand" },
  { id: "grass", name: "Grass" }
] as const;
type GroundChoice = (typeof GROUNDS)[number]["id"];

/** The colour of the dirt the game paints in each material (client/components/materialDirt.ts), and grass. */
const DIRTS: Record<StyleGround, string> = { soil: "#9a6545", rock: "#d7d7be", sand: "#db9271", grass: "#248e24" };

/**
 * The game draws the colour of the dirt from the seed of the scenery (dirtColor), so a dirt is shown with the first
 * seed from this one on that draws it. Only the scenery takes that seed: the land and the tanks keep the seed chosen,
 * though the clouds of the sky may differ between the panes.
 */
function seedOfDirt(seed: number, dirt: StyleGround) {
  let found = seed;
  while (dirtColor({ seed: found }) !== DIRTS[dirt] && found < seed + 1000) found++;
  return found;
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
    <div className="terrain__choice">
      <span className="terrain__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === value ? "terrain__button terrain__button--on" : "terrain__button"}
          onClick={() => onChange(option.id)}
        >
          {option.name}
        </button>
      ))}
    </div>
  );
}
