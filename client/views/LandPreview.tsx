import React, { useMemo, useState } from "react";

import { LAND_FORMS, LandForm, PlayerInfo, Scenery, TANK_TYPES } from "../../shared/protocol";
import { createField, TANK_WIDTHS } from "../../shared/sim/field";
import { FORM_WEIGHTS } from "../../shared/sim/landForms";
import { createRandom } from "../../shared/sim/random";
import { Land } from "../../shared/sim/terrain";
import Field, { noAction } from "../components/Field";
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

/** The name of each form, and what it is. */
const FORMS: Record<LandForm, { name: string; about: string }> = {
  classic: {
    name: "Classic",
    about:
      "The land SCORCH has always had, of the original's kind: three waves joined with smoothstep, which stops flat at each of its points, and bumps of 12 pixels on top. Any of the six dirts."
  },
  gentle: {
    name: "Gentle slopes",
    about:
      "As high as Classic, but four waves of halving width, each a third of the last, joined so that a slope goes on through each point, with a fine grain on the slopes. Earth and the greens."
  },
  rolling: {
    name: "Rolling hills",
    about: "Fewer, rounder and lower hills with broad valleys between them. The greens."
  },
  ridges: {
    name: "Ridges",
    about: "Sharp crests and rounded valleys, as of mountains worn by water. Limestone, earth and grass."
  },
  canyon: {
    name: "Canyon",
    about:
      "A high plain, gently uneven, cut by one or two canyons with steep walls and a ledge on the way down. Sand, limestone and earth."
  },
  mesas: {
    name: "Mesas",
    about:
      "Three or four levels of broad flat tops with sides nearly as steep as cliffs between them. Sand and limestone."
  },
  dunes: {
    name: "Dunes",
    about:
      "A row of dunes with a long gentle side towards the wind and a short steep side away from it, on a slow swell. Lower than the others. Sand."
  }
};

const SKIES = [
  { id: "plain", name: "Plain" },
  { id: "sunset", name: "Sunset" },
  { id: "stars", name: "Stars" },
  { id: "cavern", name: "Cavern" }
] as const;
type SkyChoice = (typeof SKIES)[number]["id"];

const LEVELS = [
  { id: "0", name: "0" },
  { id: "20", name: "20 (default)" },
  { id: "50", name: "50" },
  { id: "100", name: "100" }
] as const;
type Level = (typeof LEVELS)[number]["id"];
const FLAT = [
  { id: "off", name: "Off" },
  { id: "on", name: "On" }
] as const;

const LAYOUTS = [
  { id: "two", name: "Two in a row" },
  { id: "one", name: "One in a row" }
] as const;
type LayoutChoice = (typeof LAYOUTS)[number]["id"];

const COLUMNS = [...LAND_FORMS, "game"] as const;
type Numbers = (typeof numbers)["forms"]["classic"];
const TOTAL = LAND_FORMS.reduce((sum, form) => sum + FORM_WEIGHTS[form], 0);

/** The rows of the table of numbers: what was measured, and how to read it. */
const ROWS: { name: string; about: string; value: (n: Numbers) => string }[] = [
  { name: "Highest hill", about: "% of the height from the top", value: (n) => `${n.highest} %` },
  { name: "Deepest valley", about: "% of the height from the top", value: (n) => `${n.lowest} %` },
  { name: "Slope", about: "mean, over 8 px", value: (n) => `${n.slope}°` },
  { name: "Steep slope", about: "the steepest tenth begins at", value: (n) => `${n.slope90}°` },
  { name: "Steeper than 45°", about: "% of the land, over 8 px", value: (n) => `${n.steep45} %` },
  {
    name: "Level ground",
    about: "% of the land with less than 4 px to dig under a tank",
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
  { name: "Dirt that falls", about: "px² left hanging by a Missile under a tank", value: (n) => `${n.dirt}` },
  { name: "How far it falls", about: "px, mean", value: (n) => `${n.drop}` }
];

/**
 * The forms of the land (issue 467), each drawn as the game draws it at a seed, with the game's own dirt and light, and
 * what each changes in play, measured with the simulation (tools/terrain/measure.ts). Not linked from anywhere: it is
 * for looking at the forms before the page is removed.
 */
export default function LandPreview() {
  const [seed, setSeed] = useState(1);
  const [sky, setSky] = useState<SkyChoice>("plain");
  const [bumpiness, setBumpiness] = useState<Level>("20");
  const [slope, setSlope] = useState<Level>("20");
  const [flat, setFlat] = useState<"off" | "on">("off");
  const [layout, setLayout] = useState<LayoutChoice>("two");
  const action = useMemo(noAction, []);
  const fields = useMemo(() => {
    const land: Land = { bumpiness: Number(bumpiness), slope: Number(slope), flattenPeaks: flat === "on" };
    return LAND_FORMS.map((form) => {
      const scenery: Scenery = { sky, ground: "earth", seed, form };
      const ids = PLAYERS.map(({ id }) => id);
      return { form, field: createField(ids, createRandom(seed), 0, "none", WIDTHS, "large", land, scenery) };
    });
  }, [seed, sky, bumpiness, slope, flat]);

  return (
    <section className="view terrain">
      <h2>Forms of the land</h2>
      <p className="terrain__note">
        Issue 467. Each round draws one of these forms from its seed, and a dirt of the original that suits it. Every
        form is drawn here at the same seed, as the game would draw it: the dirt and the places of the tanks follow the
        seed and the form.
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
        <Choice label="Sky" options={SKIES} value={sky} onChange={setSky} />
        <Choice label="Bumpiness" options={LEVELS} value={bumpiness} onChange={setBumpiness} />
        <Choice label="Slope" options={LEVELS} value={slope} onChange={setSlope} />
        <Choice label="Flatten Peaks" options={FLAT} value={flat} onChange={setFlat} />
        <Choice label="Panes" options={LAYOUTS} value={layout} onChange={setLayout} />
      </div>
      <div className={layout === "one" ? "terrain__panes terrain__panes--one" : "terrain__panes"}>
        {fields.map(({ form, field }) => (
          <figure
            key={form}
            className="terrain__pane"
            style={{ "--shape": `${field.width} / ${field.height}` } as React.CSSProperties}
          >
            <figcaption>
              <strong>{`${FORMS[form].name}, ${Math.round((FORM_WEIGHTS[form] / TOTAL) * 100)} % of the rounds.`}</strong>{" "}
              {FORMS[form].about}
            </figcaption>
            <Field
              key={`${seed} ${sky} ${bumpiness} ${slope} ${flat}`}
              field={field}
              players={PLAYERS}
              action={action}
              wind={0}
              boxed
            />
          </figure>
        ))}
      </div>

      <h3>What each changes in play</h3>
      <p className="terrain__note">
        Measured with the simulation of the game over seeds 1 to {numbers.seeds} of each form, with {numbers.tanks}{" "}
        tanks, the default land and wind (tools/terrain/measure.ts). Each computer player fires from each tank at the
        tank it chooses, with the Baby Missile. &quot;The game&quot; is all of the forms, each as often as it comes.
      </p>
      <div className="terrain__table">
        <table>
          <thead>
            <tr>
              <th />
              {COLUMNS.map((column) => (
                <th key={column}>{column === "game" ? "The game" : FORMS[column].name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>
                How often<span>% of the rounds</span>
              </th>
              {COLUMNS.map((column) => (
                <td key={column}>
                  {column === "game" ? "100 %" : `${Math.round((FORM_WEIGHTS[column] / TOTAL) * 100)} %`}
                </td>
              ))}
            </tr>
            {ROWS.map((row) => (
              <tr key={row.name}>
                <th>
                  {row.name}
                  <span>{row.about}</span>
                </th>
                {COLUMNS.map((column) => (
                  <td key={column}>{row.value(numbers.forms[column])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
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
