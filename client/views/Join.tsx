import React, { FormEvent, useEffect, useRef, useState } from "react";

import { ErrorCode, MAX_NAME_LENGTH } from "../../shared/protocol";
import { Api, useApiMessages } from "../hooks/useApiConnection";
import { track } from "../analytics";
import { formatCode } from "../code";
import { navigate, toHash } from "../routes";
import TankPicker from "../components/TankPicker";
import { loadLastPlayer, loadName, loadTank, saveName, savePlayerKey, saveTank } from "../session";

interface Props {
  api: Api;
  token: string;
}

const ERRORS: Partial<Record<ErrorCode, string>> = {
  "bad-token": "There is no game with this code. Check the code, or scan the QR code again.",
  "too-many-codes": "Too many codes that were not of a game. Try again in a few minutes.",
  "room-full": "The game is full.",
  "wrong-phase": "The game has already started. You can watch it, and join when it is over.",
  "bad-name": "That name cannot be used. Try another one."
};

/**
 * Joining a hotseat game: the player gives a name, and the phone becomes a controller.
 *
 * A device that is already a player of the game is not asked anything: it returns to the player it
 * is, with the name and everything else as the server has them.
 */
export default function Join({ api, token }: Props) {
  const [name, setName] = useState(loadName);
  const [tank, setTank] = useState(loadTank);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Whether the game cannot be joined now: it is full, or it has started (also after the time to play again)
  const [closed, setClosed] = useState(false);
  // Whether the server is being asked if this device already is a player of the game
  const [known] = useState(loadLastPlayer);
  const [checking, setChecking] = useState(known !== null);
  const asked = useRef(false);

  useEffect(() => {
    if (!api.connected || !known || asked.current) return;
    asked.current = api.send({ type: "rejoin", token, playerKey: known.key });
  }, [api, known, token]);

  useApiMessages(api, (message) => {
    if (message.type === "joined") {
      savePlayerKey(message.room, message.playerKey);
      // A device that returned was not asked for a name
      if (joining) {
        saveName(name.trim());
        saveTank(tank);
        track({ name: "phone-joined" });
      }
      // The address of the controller replaces this one, so that going back does not join again
      navigate({ view: "controller", room: message.room }, true);
    } else if (message.type === "error" && message.re === "rejoin") {
      // Not a player of this game: the device can join as a new one. A code that is not valid is told at once.
      setChecking(false);
      if (message.code === "bad-token" || message.code === "too-many-codes") setError(ERRORS[message.code]!);
    } else if (message.type === "error" && message.re === "join") {
      setJoining(false);
      setError(ERRORS[message.code] ?? "Joining did not work. Try again.");
      setClosed(message.code === "room-full" || message.code === "wrong-phase");
    }
  });

  const join = (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setJoining(api.send({ type: "join", token, name: name.trim(), tank }));
  };

  if (checking) {
    return (
      <section className="view">
        <p className="note" role="status">
          Connecting to the server…
        </p>
      </section>
    );
  }

  return (
    <section className="view join">
      <h2>Join the game {formatCode(token)}</h2>
      <form onSubmit={join}>
        <label htmlFor="name">Your name</label>
        <input
          id="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="nickname"
          autoCapitalize="words"
          autoFocus
        />
        <TankPicker value={tank} onChange={setTank} />
        <button className="button button--primary" disabled={!api.connected || joining || name.trim() === ""}>
          Join
        </button>
      </form>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {/* The same code lets a device only watch, e.g. a TV joined to a game its players started on their phones,
          also once the game has started (issue 419) */}
      <p className="note join__watch">
        Only watching, e.g. on a TV? <a href={toHash({ view: "watch", token })}>Watch the game</a>
      </p>
      {/* A game that cannot be joined now is no use waiting on: the way out is at hand */}
      {closed && (
        <p>
          <a href="#/">Back to the front page</a>
        </p>
      )}
      {!api.connected && (
        <p className="note" role="status">
          Connecting to the server…
        </p>
      )}
    </section>
  );
}
