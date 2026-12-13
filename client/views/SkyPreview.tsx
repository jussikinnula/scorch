import React, { useEffect, useMemo, useRef, useState } from "react";

import { FieldState, PLAYER_TANK_TYPES, Scenery, Sky } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { playerColor } from "../colors";
import { dirtOutline } from "../components/Field";
import { dirtPicture, drawScenery, ORIGINAL_LOOK, SkyLook } from "../components/Scenery";
import { drawBarrels, drawTankBody } from "../tanks";
import "./SkyPreview.css";

/**
 * How wide the field is drawn, in pixels of the screen: a phone held sideways (about 800 points at 3 pixels to a
 * point), a desktop screen of 1920 pixels, and a 4K TV, where the steps and any banding show the most.
 */
const SIZES = [
  { id: "phone", name: "Phone", pixels: 2400 },
  { id: "desktop", name: "Desktop", pixels: 1920 },
  { id: "4k", name: "4K TV", pixels: 3840 }
] as const;
type Size = (typeof SIZES)[number]["id"];

/** How large a pixel of the canvas is shown: fitted to the page, or one, two or four pixels of the screen. */
const ZOOMS = [
  { id: "fit", name: "Fit" },
  { id: "1", name: "1:1 pixels" },
  { id: "2", name: "2×" },
  { id: "4", name: "4×" }
] as const;
type Zoom = (typeof ZOOMS)[number]["id"];

interface Variant {
  name: string;
  look: SkyLook;
}

const NOW: Variant = { name: "Now: bands as the original", look: ORIGINAL_LOOK };
const SMOOTH: Variant = { name: "Smooth", look: { bands: "smooth", cloud: "steps" } };
const DITHERED: Variant = { name: "Smooth, dithered", look: { bands: "dithered", cloud: "steps" } };

/** The skies that have bands or a cloud to smooth, and the ways each is shown. Plain, Stars and Black are one colour. */
const SKIES: { sky: Sky; name: string; variants: Variant[] }[] = [
  { sky: "shaded", name: "Shaded", variants: [NOW, SMOOTH, DITHERED] },
  { sky: "sunset", name: "Sunset", variants: [NOW, SMOOTH, DITHERED] },
  {
    sky: "storm",
    name: "Stormy",
    variants: [
      NOW,
      { name: "Smooth, cloud with a hard edge", look: { bands: "smooth", cloud: "hard" } },
      { name: "Smooth, cloud with a soft edge", look: { bands: "smooth", cloud: "soft" } },
      { name: "Smooth, cloud soft and textured", look: { bands: "smooth", cloud: "textured" } },
      { name: "Smooth and dithered, cloud with a soft edge", look: { bands: "dithered", cloud: "soft" } }
    ]
  },
  { sky: "cavern", name: "Cavern", variants: [NOW, SMOOTH, DITHERED] }
];

/** The first seed of a Sunset that has its sun, which is drawn first from the generator of the sky. */
const SUN_SEED = Array.from({ length: 50 }, (_, seed) => seed + 1).find((seed) => createRandom(seed)() < 0.5)!;

/** A field of the sky with its land and four tanks on it, the same for every way of drawing the sky. */
function makeField(sky: Sky): FieldState {
  const scenery: Scenery = { sky, ground: "earth", seed: sky === "sunset" ? SUN_SEED : 7 };
  const field = createField([0, 1, 2, 3], createRandom(11), 0, "none", {}, "large", undefined, scenery);
  field.tanks.forEach((tank, i) => (tank.angle = [135, 60, 100, 30][i]));
  return field;
}

/** The field drawn at the size of a screen, a pixel of the canvas to a pixel of the screen, with its sky in a look. */
function Picture({ field, look, pixels, zoom }: { field: FieldState; look: SkyLook; pixels: number; zoom: Zoom }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scale = pixels / field.width;
  const [width, height] = [pixels, Math.round(field.height * scale)];
  const device = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const started = useRef(0);
  const [took, setTook] = useState<number | null>(null);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    started.current = performance.now();
    context.setTransform(1, 0, 0, 1, 0, 0);
    const dirt = drawScenery(context, 0, 0, width, height, field.scenery, look);
    setTook(performance.now() - started.current);
    const layout = { scale, left: 0, top: 0 };
    const picture = field.scenery ? dirtPicture(field.scenery, field.width, field.height) : null;
    context.save();
    context.beginPath();
    dirtOutline(context, field.terrain, layout);
    if (picture) {
      context.clip();
      context.imageSmoothingEnabled = false;
      context.drawImage(picture, 0, 0, picture.width * 2 * scale, picture.height * 2 * scale);
    } else {
      context.fillStyle = dirt;
      context.fill();
    }
    context.restore();
    context.setTransform(scale, 0, 0, scale, 0, 0);
    field.tanks.forEach((tank, i) => {
      const type = PLAYER_TANK_TYPES[(i * 2) % PLAYER_TANK_TYPES.length];
      drawBarrels(context, type, tank.x, tank.y, tank.angle, playerColor(tank.id));
      drawTankBody(context, type, tank.x, tank.y, playerColor(tank.id), tank.angle);
    });
  }, [field, look, width, height, scale]);
  const shown =
    zoom === "fit" ? undefined : { width: (width * Number(zoom)) / device, height: (height * Number(zoom)) / device };
  return (
    <>
      <canvas
        ref={canvas}
        className={`skies__picture skies__picture--${zoom === "fit" ? "fit" : "zoomed"}`}
        width={width}
        height={height}
        style={shown}
      />
      {took !== null && <small className="skies__took">The sky took {took.toFixed(1)} ms to draw.</small>}
    </>
  );
}

/**
 * The skies smoothed (issue 234): each sky that has bands or a cloud as the original draws it now, beside smooth
 * gradients through the same colours and ways of drawing the storm cloud, with the dirt and tanks over them, at the
 * size of a phone, a desktop and a 4K TV. Not linked from anywhere: it is for choosing the look.
 */
export default function SkyPreview() {
  const [size, setSize] = useState<Size>("desktop");
  const [zoom, setZoom] = useState<Zoom>("fit");
  const [sky, setSky] = useState<Sky>("storm");
  const chosen = SKIES.find((each) => each.sky === sky)!;
  const field = useMemo(() => makeField(sky), [sky]);
  const pixels = SIZES.find((each) => each.id === size)!.pixels;
  return (
    <section className="view skies">
      <h2>Skies</h2>
      <p>
        Each sky as it is drawn now, in the bands of the original, beside smooth gradients through the same colours at
        the same places. The storm cloud keeps its measured wave, depth and shade from black. Choose a size, and look at
        it 1:1 or larger to see the steps and any banding as a screen of that size shows them.
      </p>
      <div className="skies__choices">
        <Choice
          label="Sky"
          options={SKIES.map((each) => ({ id: each.sky, name: each.name }))}
          value={sky}
          set={setSky}
        />
        <Choice label="Size" options={SIZES} value={size} set={setSize} />
        <Choice label="Zoom" options={ZOOMS} value={zoom} set={setZoom} />
      </div>
      <div className={`skies__grid skies__grid--${zoom === "fit" ? "fit" : "zoomed"}`}>
        {chosen.variants.map((variant) => (
          <figure key={variant.name} className="skies__variant">
            <figcaption>{variant.name}</figcaption>
            <div className="skies__frame">
              <Picture field={field} look={variant.look} pixels={pixels} zoom={zoom} />
            </div>
          </figure>
        ))}
      </div>
    </section>
  );
}

/** A row of buttons of which one is chosen. */
function Choice<T extends string>({
  label,
  options,
  value,
  set
}: {
  label: string;
  options: readonly { id: T; name: string }[];
  value: T;
  set: (value: T) => void;
}) {
  return (
    <div className="skies__choice" role="group" aria-label={label}>
      <span>{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          className={`button button--small${option.id === value ? " skies__chosen" : ""}`}
          aria-pressed={option.id === value}
          onClick={() => set(option.id)}
        >
          {option.name}
        </button>
      ))}
    </div>
  );
}
