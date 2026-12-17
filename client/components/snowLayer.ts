/**
 * The background of a field where it snows (issue 387): the sky turned grey behind the land, and the new snow on the
 * land, drawn into a canvas that is copied in the place of the background. Drawing them in every frame would cost a
 * phone that draws without its graphics chip most of its frames. The grey changes in many small steps as the clouds
 * come and go, and the new snow grows a strip of the field at a time.
 */
import type { FieldState } from "../../shared/protocol";
import { drawNewSnow, NewSnow, snowDepths, Surface } from "./newSnow";
import { skyHaze } from "./snowCloud";

/** How many steps the grey of the sky comes in: too many to be seen. */
const HAZE_STEPS = 40;
/** The field is cut into this many strips across, and one of them is drawn anew at most this often, in milliseconds. */
const STRIPS = 12;
const STRIP_EACH = 110;

/** The background with the snow on it, and what it was drawn of. */
export interface SnowLayer {
  picture: HTMLCanvasElement;
  of: object;
  /** The sky with its grey, and in which step of it that is. */
  grey: HTMLCanvasElement | null;
  haze: number;
  snow: NewSnow | null;
  /** How much had fallen when each strip was last drawn (NewSnow.fallen), which one is next, and when the last was. */
  strips: number[];
  next: number;
  at: number;
  depths: Float32Array | null;
}

interface Place {
  scale: number;
  left: number;
  top: number;
}

/**
 * The background of the field with the snow on it, or null where there is none.
 *
 * @param of What is new whenever the dirt or the size of the canvas is. @param size That of the canvas.
 * @param sky Gives the sky alone, @param land the land alone and @param background both together, each as large as the
 * canvas and drawn when it is first asked for: where the sky is grey, what is behind the land is not needed.
 * @param cover How far the clouds that snow have come, 0 under a sky that does not turn grey.
 */
export function snowOver(
  of: object,
  size: { width: number; height: number },
  { sky, land, background }: Record<"sky" | "land" | "background", () => HTMLCanvasElement>,
  layer: SnowLayer | null,
  field: FieldState,
  layout: Place,
  cover: number,
  snow: NewSnow | null,
  surface: Surface,
  now: number
): SnowLayer | null {
  const haze = Math.round(cover * HAZE_STEPS);
  const lies = !!snow && snow.fallen > 0;
  if ((haze === 0 && !lies) || typeof Path2D === "undefined") return null;
  const whole = !layer || layer.of !== of || layer.haze !== haze || layer.snow !== snow;
  const behind = !whole && lies && now - layer.at >= STRIP_EACH && layer.strips[layer.next] < snow.fallen;
  if (!whole && !behind) return layer;
  const picture = layer?.picture ?? document.createElement("canvas");
  if (picture.width !== size.width || picture.height !== size.height)
    [picture.width, picture.height] = [size.width, size.height];
  const context = picture.getContext("2d");
  if (!context) return null;
  const one = whole ? -1 : layer.next;
  // The edges of a strip are on whole pixels of the canvas, so that no seam shows
  const edge = (strip: number) => Math.round(layout.left + (strip / STRIPS) * field.width * layout.scale);
  const [left, right] = one < 0 ? [0, picture.width] : [edge(one), edge(one + 1)];
  const [wide, high] = [right - left, picture.height];
  // How deep the snow is on each column is worked out once for a round of the strips
  const depths = lies ? (one > 0 && layer?.depths) || snowDepths(snow) : null;
  context.save();
  context.beginPath();
  context.rect(left, 0, wide, high);
  context.clip();
  const copy = (from: HTMLCanvasElement) => context.drawImage(from, left, 0, wide, high, left, 0, wide, high);
  let grey = layer?.grey ?? null;
  if (haze === 0) {
    grey = null;
    if (wide > 0) copy(background());
  } else {
    if (!grey || layer?.haze !== haze || grey.width !== size.width || grey.height !== size.height) {
      grey ??= document.createElement("canvas");
      [grey.width, grey.height] = [size.width, size.height];
      const own = grey.getContext("2d");
      if (own) {
        own.drawImage(sky(), 0, 0);
        const [top, tall] = [layout.top, field.height * layout.scale];
        own.fillStyle = skyHaze(own, field.scenery!.sky, haze / HAZE_STEPS, top, tall) ?? "transparent";
        own.fillRect(layout.left, top, field.width * layout.scale, tall);
      }
    }
    if (wide > 0) {
      copy(grey);
      copy(land());
    }
  }
  if (snow && depths) {
    context.setTransform(layout.scale, 0, 0, layout.scale, layout.left, layout.top);
    const column = (x: number) => (x - layout.left) / layout.scale;
    drawNewSnow(context, field, snow.seed, depths, surface, column(left) - 1, column(right) + 1);
  }
  context.restore();
  const fallen = snow?.fallen ?? 0;
  const strips = whole ? Array<number>(STRIPS).fill(fallen) : layer.strips.with(one, fallen);
  const next = whole ? 0 : (one + 1) % STRIPS;
  return { picture, of, grey, haze, snow, strips, next, at: now, depths };
}
