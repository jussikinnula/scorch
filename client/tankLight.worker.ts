/**
 * Shapes and lights the tanks and the wrecks beside the page (tankPaint.ts), so that no frame of the game waits for
 * it: ten tanks that blow up need some thirty pictures, and a slow screen takes a frame or more for each (issue 508).
 */
import { lightTank, Lit } from "./tankPaint";
import { lightWreck, Wreck } from "./wreckPaint";
import type { TankType } from "../shared/protocol";

/** What to shape and light: a tank, or a wreck or only its turret, of a type and the way it faces. */
export type LightOrder =
  | { of: "tank"; type: TankType; flipped: boolean }
  | { of: "wreck"; type: TankType; flipped: boolean; wreck: Wreck; only: boolean };

/** An order with the name it is kept under, and the size: pixels of the canvas for a pixel of the field. */
export interface LightAsked {
  key: string;
  order: LightOrder;
  scale: number;
}
export interface LightMade {
  key: string;
  lit: Lit;
}

/** Shapes and lights what an order asks for, as the page does where there is no worker. */
export const lightOf = (order: LightOrder, scale: number): Lit =>
  order.of === "tank"
    ? lightTank(order.type, order.flipped, scale)
    : lightWreck(order.type, order.flipped, order.wreck, order.only, scale);

const scope = self as unknown as {
  onmessage: (event: MessageEvent<LightAsked>) => void;
  postMessage: (message: LightMade, transfer: Transferable[]) => void;
};

// Not where the file is only read for its types and lightOf, as in a test
if (typeof document === "undefined" && typeof self !== "undefined")
  scope.onmessage = ({ data }) => {
    const lit = lightOf(data.order, data.scale);
    scope.postMessage({ key: data.key, lit }, [lit.values.buffer]);
  };
