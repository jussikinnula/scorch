/**
 * Paints the pictures of a projectile beside the page (projectiles.ts): one for each direction it can point in and
 * each step of what moves on it, so that the frames in which it flies do not paint them (issue 508).
 */
import { CASE, Kind, shapeOf } from "../projectileShapes";
import { paintShape, WAYS, wayAngle } from "./projectiles";

/** Which shape to paint, by the key it is kept under, at a size. `weapon` is null for the case of a MIRV. */
export interface ShapeAsked {
  key: string;
  weapon: string | null;
  kind: Kind;
  scale: number;
}
/** A picture that was painted, and what it is of. */
export interface ShapePainted extends ReturnType<typeof paintShape> {
  key: string;
  scale: number;
  index: number;
  phase: number;
  /** Whether it is the last of the pictures of its shape. */
  last: boolean;
}

/** Paints all the pictures of a shape, as the page does where there is no worker, and tells each as it is done. */
export function paintAll({ key, weapon, kind, scale }: ShapeAsked, tell: (painted: ShapePainted) => void) {
  const shape = weapon === null ? CASE : shapeOf(weapon, kind);
  if (!shape) return;
  const phases = shape.phases ?? 1;
  for (let step = 0; step < phases; step++) {
    const phase = step / phases;
    for (let index = 0; index < WAYS; index++) {
      const last = step === phases - 1 && index === WAYS - 1;
      tell({ key, scale, index, phase, last, ...paintShape(shape, wayAngle(index), phase, scale) });
    }
  }
}

const scope = self as unknown as {
  onmessage: (event: MessageEvent<ShapeAsked>) => void;
  postMessage: (message: ShapePainted, transfer: Transferable[]) => void;
};

// Not where the file is only read for its types and paintAll, as in a test
if (typeof document === "undefined" && typeof self !== "undefined")
  scope.onmessage = ({ data }) => paintAll(data, (painted) => scope.postMessage(painted, [painted.values.buffer]));
