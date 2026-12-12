import React, { useEffect, useRef, useState } from "react";

import { PLAYER_TANK_TYPES, Scenery, Sky, TANK_TYPES, TankType } from "../../shared/protocol";
import { FIELD_HEIGHT, FIELD_WIDTH, TANK_HEIGHT, TANK_WIDTHS, TURRET_LENGTH } from "../../shared/sim/field";
import { PLAYER_COLORS } from "../colors";
import { DIRT_COLORS, drawScenery } from "../components/Scenery";
import {
  drawTankLook,
  ORIGINAL_GREY,
  ORIGINAL_ICON,
  ORIGINAL_TRACES,
  outlines,
  TANK_LOOKS,
  TankLook
} from "../preview/tankLooks";
import { TANK_NAMES } from "../tanks";
import { useTheme } from "../theme";
import "../preview/tanks.css";

/**
 * How wide the field is drawn, in pixels of the screen, at the sizes the game is played at: on a phone (390 points
 * at 3 pixels to a point), a laptop, a 1440p screen and a 4K TV, and a close-up.
 */
const SIZES = [
  { id: "phone", name: "Phone", pixels: 1170 },
  { id: "laptop", name: "Laptop", pixels: 1280 },
  { id: "1440p", name: "1440p", pixels: 2560 },
  { id: "4k", name: "4K TV", pixels: 3840 },
  { id: "close", name: "Close-up ×6", pixels: FIELD_WIDTH * 6 }
] as const;
type Size = (typeof SIZES)[number]["id"];

const SKIES: Sky[] = ["plain", "shaded", "sunset", "stars", "storm"];

/** The colours a tank is shown in: players of the game, and two darker than any of them, to see that dark ones hold. */
const COLORS = [PLAYER_COLORS[0], PLAYER_COLORS[3], PLAYER_COLORS[2], PLAYER_COLORS[1], "#2a3a8c", "#6b1424"];

/** The tanks of a strip: the barrel at a few angles to each side, one with its shield up, in the colours above. */
const POSES: { angle: number; color: string; shield?: boolean }[] = [
  { angle: 160, color: COLORS[0] },
  { angle: 120, color: COLORS[1] },
  { angle: 90, color: COLORS[2], shield: true },
  { angle: 60, color: COLORS[3] },
  { angle: 20, color: COLORS[4] },
  { angle: 45, color: COLORS[5] }
];

/** The part of the field a strip shows, in its pixels: from this far down the field, with the ground this far into it. */
const STRIP_TOP = 520;
const STRIP_HEIGHT = 76;
const GROUND = 62;
const SPACING = 64;

interface Look {
  size: Size;
  sky: Sky;
  dirt: string;
}

/**
 * A strip of the field at the size of a screen, a pixel of its canvas to a pixel of the screen: the sky and the dirt
 * of the original, and tanks standing on the dirt.
 */
function Strip({
  view,
  tanks,
  label
}: {
  view: Look;
  tanks: { type: TankType; look: TankLook; angle: number; color: string; shield?: boolean }[];
  label: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scale = SIZES.find((size) => size.id === view.size)!.pixels / FIELD_WIDTH;
  const width = tanks.length * SPACING;
  const device = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const [pixelsWide, pixelsHigh] = [Math.round(width * scale), Math.round(STRIP_HEIGHT * scale)];
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    const scenery: Scenery = { sky: view.sky, ground: "earth", seed: 7 };
    drawScenery(context, 0, -STRIP_TOP, FIELD_WIDTH, FIELD_HEIGHT, scenery);
    context.fillStyle = view.dirt;
    context.fillRect(0, GROUND, width, STRIP_HEIGHT - GROUND);
    tanks.forEach((tank, i) =>
      drawTankLook(context, tank.look, tank.type, SPACING * (i + 0.5), GROUND, tank.angle, tank.color, tank.shield)
    );
  }, [view, tanks, scale, width]);
  return (
    <canvas
      ref={canvas}
      className="tanks__strip"
      width={pixelsWide}
      height={pixelsHigh}
      style={{ width: pixelsWide / device, height: pixelsHigh / device }}
      role="img"
      aria-label={label}
    />
  );
}

/** How much bigger a tank is drawn in the picker than on the field, as TankPicker has it. */
const PICKER_SCALE = 2;
const PICKER_WIDTH = (Math.max(...Object.values(TANK_WIDTHS)) + 8) * PICKER_SCALE;
const PICKER_HEIGHT = (TANK_HEIGHT + TURRET_LENGTH + 2) * PICKER_SCALE;

/** A tank as the picker of the game draws it, with its barrel up at an angle, in a look. */
function PickerIcon({ type, look, color }: { type: TankType; look: TankLook; color: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const device = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, PICKER_WIDTH * device, PICKER_HEIGHT * device);
    context.setTransform(PICKER_SCALE * device, 0, 0, PICKER_SCALE * device, 0, 0);
    drawTankLook(context, look, type, PICKER_WIDTH / PICKER_SCALE / 2, PICKER_HEIGHT / PICKER_SCALE - 1, 60, color);
  }, [type, look, color, device]);
  return (
    <canvas
      ref={canvas}
      width={PICKER_WIDTH * device}
      height={PICKER_HEIGHT * device}
      style={{ width: PICKER_WIDTH, height: PICKER_HEIGHT }}
      aria-hidden="true"
    />
  );
}

/** The picker of the player setup (TankPicker) with its pictures in a look. */
function Picker({ look, types = PLAYER_TANK_TYPES }: { look: TankLook; types?: readonly TankType[] }) {
  const [chosen, setChosen] = useState<TankType>(types[0]);
  const { theme } = useTheme();
  // The colours of TankPicker: dark on the keys of the day and light on those of the night, lit when chosen
  const [plain, lit] = theme === "night" ? ["#c3c7d6", "#ffd35a"] : ["#454952", "#ffd24a"];
  return (
    <div className="tank-picker" role="group" aria-label={`Picker, ${look}`}>
      <div className="tank-picker__types">
        {types.map((type) => (
          <button
            key={type}
            type="button"
            className={`button button--small tank-picker__type${chosen === type ? " button--chosen" : ""}`}
            aria-pressed={chosen === type}
            onClick={() => setChosen(type)}
          >
            <PickerIcon type={type} look={look} color={chosen === type ? lit : plain} />
            {TANK_NAMES[type]}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * An icon of the original drawn from its trace, a pixel of the original to so many of the screen: square as in the
 * player setup, or as wide as the default graphics mode of the original (360x480) has them on the field.
 */
function Trace({ icon, color, wide }: { icon: number; color: string; wide: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const rows = ORIGINAL_TRACES[icon - 1];
  const [across, down] = wide ? [12, 7] : [7, 7];
  const device = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const [width, height] = [rows[0].length * across, rows.length * down];
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    context.setTransform(device, 0, 0, device, 0, 0);
    context.fillStyle = "#000";
    context.fillRect(0, 0, width, height);
    rows.forEach((line, row) =>
      [...line].forEach((cell, column) => {
        if (cell === ".") return;
        context.fillStyle = cell === "o" ? ORIGINAL_GREY : color;
        context.fillRect(column * across, row * down, across, down);
      })
    );
    // The outline of the body, traced around its pixels
    context.strokeStyle = "rgba(255, 255, 255, 0.55)";
    context.lineWidth = 1;
    for (const loop of [...outlines(rows, "#"), ...outlines(rows, "o")]) {
      context.beginPath();
      loop.forEach(([column, row], i) =>
        i === 0 ? context.moveTo(column * across, row * down) : context.lineTo(column * across, row * down)
      );
      context.closePath();
      context.stroke();
    }
  }, [rows, color, across, down, width, height, device]);
  return (
    <canvas
      ref={canvas}
      width={width * device}
      height={height * device}
      style={{ width, height }}
      role="img"
      aria-label={`Icon ${icon} of the original`}
    />
  );
}

/** Which of our types is drawn after an icon of the original. */
const typeOfIcon = (icon: number) => TANK_TYPES.find((type) => ORIGINAL_ICON[type] === icon)!;

/** A row of buttons that chooses one of a few values. */
function Choice<T extends string>({
  label,
  value,
  options,
  onChange
}: {
  label: string;
  value: T;
  options: readonly { id: T; name: string; swatch?: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="tanks__choice" role="group" aria-label={label}>
      <span>{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={`button button--small${value === option.id ? " button--chosen" : ""}`}
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
        >
          {option.swatch && <i className="tanks__swatch" style={{ background: option.swatch }} />}
          {option.name}
        </button>
      ))}
    </div>
  );
}

/**
 * The trial of tanks in the look of the original (issue 229): the seven icons of the original, and for each of our
 * types the current picture beside four after the original, on the field at the sizes of the screens it is played on
 * and in the picker. Not linked from anywhere.
 */
export default function TankPreview() {
  const [view, setView] = useState<Look>({ size: "laptop", sky: "plain", dirt: DIRT_COLORS[3] });
  const [wide, setWide] = useState(true);
  return (
    <div className="tanks">
      <h2>Tanks after the original</h2>
      <p className="tanks__note">
        Issue 229. The tanks of the original, captured from Scorched Earth 1.5 in DOSBox-X, and our seven types drawn
        after them in four ways, beside the pictures the game has now. Each picture fills the box where its tank is hit,
        and its barrels turn where the simulation turns them: what a tank does is not changed. Like the original, the
        tanks after it turn to face the way their barrel points. Choose per type or a whole set.
      </p>

      <div className="tanks__controls">
        <Choice
          label="Size"
          value={view.size}
          options={SIZES.map((size) => ({ id: size.id, name: size.name }))}
          onChange={(size) => setView({ ...view, size })}
        />
        <Choice
          label="Sky"
          value={view.sky}
          options={SKIES.map((sky) => ({ id: sky, name: sky[0].toUpperCase() + sky.slice(1) }))}
          onChange={(sky) => setView({ ...view, sky })}
        />
        <Choice
          label="Dirt"
          value={view.dirt}
          options={DIRT_COLORS.map((dirt) => ({ id: dirt, name: dirt, swatch: dirt }))}
          onChange={(dirt) => setView({ ...view, dirt })}
        />
      </div>
      <p className="tanks__note">
        The strips are drawn a pixel of the canvas to a pixel of the screen, as wide as the field is on that screen
        (phone: 1170 pixels, laptop: 1280, 1440p: 2560, 4K: 3840), so on this screen they are as big as on that one. The
        tanks have the barrel at 160°, 120°, 90° with the shield up, 60°, 20° and 45°, in four colours of players and
        two darker than any player has.
      </p>

      <section className="tanks__part">
        <h3>The seven of the original</h3>
        <p className="tanks__note">
          From the left as the player setup of the original has them, traced from captures of it (the captures
          themselves are not in the repository). The barrel is at the angle the setup draws it; on the field the wheels
          and the treads are grey, as here. Icons 1 and 2 have no wheels or treads: in the original they are fixed
          emplacements, which cannot move.
        </p>
        <Choice
          label="Pixels"
          value={wide ? "wide" : "square"}
          options={[
            { id: "wide", name: "Wide, as on the field in 360x480" },
            { id: "square", name: "Square, as in 640x480" }
          ]}
          onChange={(value) => setWide(value === "wide")}
        />
        <div className="tanks__icons">
          {[1, 2, 3, 4, 5, 6, 7].map((icon) => (
            <figure key={icon} className="tanks__icon">
              <Trace icon={icon} color="#ff2828" wide={wide} />
              <figcaption>
                Icon {icon} → {TANK_NAMES[typeOfIcon(icon)]}
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="tanks__part">
        <h3>The whole set</h3>
        {TANK_LOOKS.map((look) => (
          <div key={look.id} className="tanks__look">
            <h4>{look.name}</h4>
            <p className="tanks__about">{look.about}</p>
            <Strip
              view={view}
              label={`All types, ${look.name}`}
              tanks={TANK_TYPES.map((type, i) => ({
                type,
                look: look.id,
                angle: i % 2 ? 120 : 60,
                color: PLAYER_COLORS[i]
              }))}
            />
            <Picker look={look.id} />
          </div>
        ))}
      </section>

      {TANK_TYPES.map((type) => (
        <section key={type} className="tanks__part">
          <h3>
            {TANK_NAMES[type]} · icon {ORIGINAL_ICON[type]} of the original
          </h3>
          <div className="tanks__type">
            <figure className="tanks__icon">
              <Trace icon={ORIGINAL_ICON[type]} color={COLORS[0]} wide={wide} />
              <figcaption>The original</figcaption>
            </figure>
            <div className="tanks__looks">
              {TANK_LOOKS.map((look) => (
                <div key={look.id} className="tanks__row">
                  <h4>{look.name}</h4>
                  <Strip
                    view={view}
                    label={`${TANK_NAMES[type]}, ${look.name}`}
                    tanks={POSES.map((pose) => ({ type, look: look.id, ...pose }))}
                  />
                  <PickerIcon type={type} look={look.id} color="#ffd24a" />
                </div>
              ))}
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}
