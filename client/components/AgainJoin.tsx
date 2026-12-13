import React from "react";

import { RoomState } from "../../shared/protocol";
import { formatCode } from "../code";
import { toUrl } from "../routes";
import QrCode from "./QrCode";

interface Props {
  state: RoomState;
  /** The join code of the room, once the server has told it. */
  token: string | null;
}

/**
 * On the results of a hotseat game, while its players choose to play again: the QR code and the code to join the
 * next game with, so that new players can come in without a trip back to the lobby (issue 264).
 */
export default function AgainJoin({ state, token }: Props) {
  if (state.phase !== "finished" || !state.again || !token) return null;
  if (state.again.full) return <p className="again-join__full">The next game is full.</p>;
  return (
    <div className="again-join">
      <QrCode value={toUrl({ view: "join", token })} label="QR code for joining the next game" />
      <p className="again-join__code">
        New players can join the next game: scan the QR code, or open {new URL(document.baseURI).host} and join with the
        code <strong>{formatCode(token)}</strong>
      </p>
    </div>
  );
}
