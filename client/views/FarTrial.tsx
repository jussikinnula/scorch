import React, { useMemo, useState } from "react";

import { FieldState, Mountain, PlayerInfo, Scenery, Sky, SKIES, TANK_TYPES } from "../../shared/protocol";
import { createField, TANK_WIDTHS } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import Field from "../components/Field";
import { drawFarLayers, FAR_LOOK, FAR_LOOKS } from "../components/farLayers";
import { drawScenery } from "../components/Scenery";
import "./farTrial.css";

const SKY_NAMES: Record<Sky, string> = {
  plain: "Day",
  storm: "Stormy",
  stars: "Night",
  shaded: "Shaded",
  sunset: "Sunset",
  cavern: "Cavern",
  black: "Black"
};
const NAMES = ["Ann", "Bo", "Cy", "Di", "Ed", "Flo"];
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
const GROUNDS = [
  { id: "earth", name: "Random land" },
  { id: "snow", name: "Random land in snow" },
  { id: "rock", name: "Mountain of rock" },
  { id: "ice", name: "Mountain of snow" }
] as const;
const SIZES = [
  { id: "upright", name: "Phone upright" },
  { id: "sideways", name: "Phone sideways" },
  { id: "big", name: "Big screen" }
] as const;
type GroundId = (typeof GROUNDS)[number]["id"];
type SizeId = (typeof SIZES)[number]["id"];

/** The game's own large field with six tanks on it, for a sky, a ground and a seed. */
function makeField(sky: Sky, ground: GroundId, seed: number): FieldState {
  const widths = Object.fromEntries(PLAYERS.map((player) => [player.id, TANK_WIDTHS[player.tank]]));
  const mountain: Mountain | undefined = ground === "rock" ? "rock" : ground === "ice" ? "snow" : undefined;
  const scenery: Scenery = {
    sky,
    ground: ground === "snow" || ground === "ice" ? "snow" : "earth",
    seed,
    ...(mountain && sky !== "cavern" ? { mountain } : {})
  };
  return createField(
    PLAYERS.map(({ id }) => id),
    createRandom(seed),
    0,
    "none",
    widths,
    "large",
    undefined,
    scenery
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
    <div className="far__choice" role="group" aria-label={label}>
      <span className="far__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className="far__button"
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.name}
        </button>
      ))}
    </div>
  );
}

/** The median of what a drawing took, in milliseconds, over a number of runs. */
function median(times: number[]) {
  const sorted = [...times].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/**
 * How long drawing the sky of a round takes on this device, without and with the layers of the look of the game, at
 * Full HD and 4K: the median of a number of runs over all the skies, in milliseconds. The sky of the game also has the
 * cloud of a storm and the aurora of a night, which are the same with or without the layers.
 */
function measure(): string[] {
  const lines: string[] = [];
  for (const [width, height] of [
    [1920, 1080],
    [3840, 2160]
  ]) {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [width, height];
    const context = canvas.getContext("2d");
    if (!context) return ["No canvas to measure on."];
    const alone: number[] = [];
    const both: number[] = [];
    for (let run = 0; run < 7; run++) {
      for (const name of SKIES) {
        const scenery: Scenery = { sky: name, ground: "earth", seed: 464 + run };
        // Reading a pixel waits until the canvas has really drawn: the sky alone, then the sky with its layers
        const start = performance.now();
        drawScenery(context, 0, 0, width, height, scenery);
        context.getImageData(0, 0, 1, 1);
        const between = performance.now();
        drawScenery(context, 0, 0, width, height, scenery);
        drawFarLayers(context, 0, 0, width, height, scenery, FAR_LOOK);
        context.getImageData(0, 0, 1, 1);
        const end = performance.now();
        alone.push(between - start);
        both.push(end - between);
      }
    }
    lines.push(
      `${width}×${height}: the sky alone ${median(alone).toFixed(1)} ms, with its distant layers ${median(both).toFixed(1)} ms (the slowest ${Math.max(...both).toFixed(1)} ms), once for a round and a size.`
    );
  }
  return lines;
}

/**
 * A trial of the distant layers of land behind the playing field (issue 464): the same field with each look, side
 * by side. Not linked from anywhere.
 */
export default function FarTrial() {
  const [sky, setSky] = useState<Sky>("plain");
  const [ground, setGround] = useState<GroundId>("earth");
  const [size, setSize] = useState<SizeId>("sideways");
  const [seed, setSeed] = useState(464);
  const [measured, setMeasured] = useState<string[]>([]);
  const field = useMemo(() => makeField(sky, ground, seed), [sky, ground, seed]);

  return (
    <section className="view far">
      <h2>Distant layers behind the field</h2>
      <p className="far__note">
        A trial page: how many distant layers of hills, mountains or forest behind the playing field, and how tall and
        hazy? The same field is drawn with each look; &ldquo;0 · Now&rdquo; has none. They come from the seed of the
        round: mountains or hills far away and hills or a forest nearest, rocky ridges behind a mountain and snow on the
        peaks in snow. Each farther layer has more of the colour of the sky, and their foot fades into the sky, so a
        hole blown to the bottom shows the sky. None in the Cavern, whose cave is of the dirt, nor under the Black sky
        of the original. They are drawn once with the sky for a round and a size, at every quality.
      </p>
      <div className="far__controls">
        <Choice label="Sky" options={SKIES.map((id) => ({ id, name: SKY_NAMES[id] }))} value={sky} onChange={setSky} />
        <Choice label="Ground" options={GROUNDS} value={ground} onChange={setGround} />
        <Choice label="Size" options={SIZES} value={size} onChange={setSize} />
        <div className="far__choice">
          <button type="button" className="far__button" onClick={() => setSeed((n) => n + 1)}>
            Another round
          </button>
          <button type="button" className="far__button" onClick={() => setMeasured(measure())}>
            Measure the cost on this device
          </button>
        </div>
      </div>
      {measured.map((line) => (
        <p key={line} className="far__measure">
          {line}
        </p>
      ))}
      <div className={`far__panes far__panes--${size}`}>
        {FAR_LOOKS.map((look) => (
          <figure key={look.name} className="far__pane">
            <figcaption>
              {look.name}
              {look.layers > 0 && (
                <span className="far__about">
                  {" "}
                  · {look.layers} {look.layers === 1 ? "layer" : "layers"}, up to {Math.round(look.tall * 100)} % of the
                  height
                  {look === FAR_LOOK && " · in the game"}
                </span>
              )}
            </figcaption>
            <div className="far__window" style={{ aspectRatio: `${field.width} / ${field.height}` }}>
              <Field field={field} players={PLAYERS} boxed far={look} />
            </div>
          </figure>
        ))}
      </div>
    </section>
  );
}
