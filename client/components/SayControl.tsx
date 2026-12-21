import React, { FormEvent, useEffect, useRef, useState } from "react";

import { MAX_SAY_LENGTH, SAY_INTERVAL } from "../../shared/protocol";
import { hasRefusedWord } from "../../shared/wordFilter";

interface Props {
  /** Says the text. Returns false if it could not be sent. */
  onSay: (text: string) => boolean;
  /** Whether nothing can be said now, e.g. without a connection. What is being written stays. */
  disabled?: boolean;
  /** Whether the host of the online game has muted the player (issue 417): nothing it says is shown. */
  muted?: boolean;
  /**
   * Whether the game is a public online one, where a text with a word of the filter is refused (issue 492). The
   * server refuses it too: it is asked here first, so that the player is told at once and the text stays.
   */
  filtered?: boolean;
}

/** A field for writing a short text, which is shown in a speech bubble above the tank of the player. */
export default function SayControl({ onSay, disabled = false, muted = false, filtered = false }: Props) {
  const [text, setText] = useState("");
  // Whether what was written was refused for a word in it. It stays to be changed, and the note goes when it is.
  const [refused, setRefused] = useState(false);
  // After a bubble the player must wait a moment before the next one
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(() => setWaiting(false), SAY_INTERVAL);
    return () => window.clearTimeout(timer);
  }, [waiting]);

  const say = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim() === "" || waiting || muted) return;
    if (filtered && hasRefusedWord(text)) return setRefused(true);
    if (!onSay(text.trim())) return;
    setText("");
    setWaiting(true);
  };

  return (
    <form className="say" onSubmit={say}>
      <input
        aria-label="Say something"
        placeholder={muted ? "The host has muted you" : "Say something…"}
        disabled={muted}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setRefused(false);
        }}
        maxLength={MAX_SAY_LENGTH}
        autoComplete="off"
        enterKeyHint="send"
        aria-invalid={refused || undefined}
      />
      <button className="button" disabled={disabled || muted || waiting || text.trim() === ""}>
        Say
      </button>
      {refused && (
        <p className="say__refused" role="alert">
          That is not allowed in a public game. Write something else.
        </p>
      )}
    </form>
  );
}

/**
 * Say behind a button, for where there is no room to write: it opens over the round, and closes when the text has been
 * said. At the top of the screen, as the keyboard of a phone takes the rest.
 */
export function SayButton({ onSay, disabled, muted = false, filtered = false }: Props) {
  const [open, setOpen] = useState(false);
  const plate = useRef<HTMLDivElement>(null);

  // While it is open the keys of the game do nothing, and Escape closes it
  useEffect(() => {
    if (!open) return;
    plate.current?.querySelector("input")?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  return (
    <>
      <button
        type="button"
        className="button button--small say__button"
        aria-label={muted ? "The host has muted you" : "Say something to the others"}
        disabled={muted}
        onClick={() => setOpen(true)}
      >
        Say
      </button>
      {open && (
        <div className="ask ask--top" onClick={() => setOpen(false)}>
          <div
            ref={plate}
            className="ask__plate"
            role="dialog"
            aria-modal="true"
            aria-label="Say something to the others"
            onClick={(event) => event.stopPropagation()}
          >
            <SayControl
              disabled={disabled}
              filtered={filtered}
              onSay={(text) => {
                const said = onSay(text);
                if (said) setOpen(false);
                return said;
              }}
            />
          </div>
        </div>
      )}
    </>
  );
}
