/**
 * Paints pieces of the picture of the ground in a material (materialPicture.ts) beside the page, in a worker, so that
 * the game goes on while a fine picture is painted.
 */
import { LOOKS } from "./materialLooks";
import type { PieceOrder, PiecePainted } from "./materialPicture";
import { materialPixels } from "./materials";

const scope = self as unknown as {
  onmessage: (event: MessageEvent<PieceOrder>) => void;
  postMessage: (message: PiecePainted, transfer: Transferable[]) => void;
};

scope.onmessage = ({ data }) => {
  const look = LOOKS[data.kind][data.number];
  const pixels = materialPixels(
    look,
    data.base,
    data.seed,
    data.fieldWidth,
    data.fieldHeight,
    data.detail,
    data.left,
    data.top,
    data.wide,
    data.high,
    data.strength
  );
  scope.postMessage({ id: data.id, pixels }, [pixels.buffer]);
};
