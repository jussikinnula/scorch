import React, { useState } from "react";

import { DEFAULT_TANK, FieldState, PlayerInfo } from "../../shared/protocol";
import { addTank } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { changeTerrain, generateTerrain } from "../../shared/sim/terrain";
import Field from "../components/Field";
import { DIRT_ACCENTS, DIRT_KINDS, DIRT_VARIANT, DIRT_VARIANTS } from "../components/dirtTexture";
import { DIRT_COLORS, dirtColor } from "../components/Scenery";

/**
 * How large the sample field is, in pixels of the field: a part of the large field, as many pixels of the page wide
 * as it has, which is about how large the game draws it in a window 1280 pixels wide.
 */
export const SAMPLE_WIDTH = 400;
export const SAMPLE_HEIGHT = 225;
/** The seed of the land of the sample, the same in every row so that only the dirt differs. */
const LAND_SEED = 202;

/** The first seed of a round whose dirt is of a colour, so that the texture of that colour is drawn from it. */
export function seedOf(color: string) {
  for (let seed = 1; seed < 10000; seed++) if (dirtColor({ seed }) === color) return seed;
  return 0;
}

/**
 * A small field for comparing the dirt: hills with two tanks for scale, two craters and a hole under the surface whose
 * roof hangs over it, all in the given colour.
 */
export function sampleField(color: string): FieldState {
  const field: FieldState = {
    width: SAMPLE_WIDTH,
    height: SAMPLE_HEIGHT,
    terrain: generateTerrain(SAMPLE_WIDTH, SAMPLE_HEIGHT, createRandom(LAND_SEED)),
    tanks: [],
    wind: 0,
    walls: "none",
    scenery: { sky: "shaded", ground: "earth", seed: seedOf(color) }
  };
  const ground = (x: number) => field.terrain[x][0];
  changeTerrain(field, { op: "carve", x: 200, y: ground(200), r: 24 });
  changeTerrain(field, { op: "carve", x: 300, y: ground(300), r: 12 });
  changeTerrain(field, { op: "carve", x: 350, y: ground(350) + 22, r: 14 });
  // The tanks last, where the craters left room for them
  addTank(field, 0);
  addTank(field, 1);
  return field;
}

const PLAYERS: PlayerInfo[] = ["Alpha", "Bravo"].map((name, id) => ({
  id,
  name,
  connected: true,
  wins: 0,
  money: 0,
  score: 0,
  interest: 0,
  tank: DEFAULT_TANK,
  team: 0
}));

const FIELDS = Object.fromEntries(DIRT_COLORS.map((color) => [color, sampleField(color)]));

/**
 * The textures of the dirt side by side (issue 202): a row for each of the six flat colours of the original, a column
 * for each way of drawing it, with the smoothing of the surface on or off and the pixels enlarged three times if
 * wanted. Not linked from anywhere: it is for choosing the way the game draws.
 */
export default function Ground() {
  const [smooth, setSmooth] = useState(true);
  const [zoom, setZoom] = useState(1);
  return (
    <section className="view ground">
      <h2>Ground</h2>
      <p>
        The dirt of the six flat colours of the original, drawn as in the game at its size in a window 1280 pixels wide.
        Every texture uses only colours of the original: the colour of the round, the other dirt colour shown with it,
        and 5/6 and 4/6 of the colour, the first shades Napalm darkens dirt to. The game draws{" "}
        {DIRT_VARIANTS.find((variant) => variant.id === DIRT_VARIANT)?.name}.
      </p>
      <div className="ground__controls">
        <span>Smoothing of the surface:</span>
        {[true, false].map((on) => (
          <button
            key={String(on)}
            className={`button button--small${smooth === on ? " button--chosen" : ""}`}
            aria-pressed={smooth === on}
            onClick={() => setSmooth(on)}
          >
            {on ? "On" : "Off"}
          </button>
        ))}
        <span>Zoom:</span>
        {[1, 3].map((times) => (
          <button
            key={times}
            className={`button button--small${zoom === times ? " button--chosen" : ""}`}
            aria-pressed={zoom === times}
            onClick={() => setZoom(times)}
          >
            {times}×
          </button>
        ))}
      </div>
      <table className="ground__table">
        <thead>
          <tr>
            <th />
            {DIRT_VARIANTS.map((variant) => (
              <th key={variant.id} scope="col">
                <strong>{variant.name}</strong>
                <span>{variant.about}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {DIRT_COLORS.map((color) => (
            <tr key={color}>
              <th scope="row">
                <span className="ground__swatch" style={{ background: color }} />
                {color} {DIRT_KINDS[color]}
                <span>with {DIRT_ACCENTS[color]}</span>
              </th>
              {DIRT_VARIANTS.map((variant) => (
                <td key={variant.id}>
                  <div className="ground__sample" style={{ width: SAMPLE_WIDTH * zoom, height: SAMPLE_HEIGHT * zoom }}>
                    <div style={{ width: SAMPLE_WIDTH, transform: `scale(${zoom})` }}>
                      <Field field={FIELDS[color]} players={PLAYERS} boxed texture={variant.id} smooth={smooth} />
                    </div>
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
