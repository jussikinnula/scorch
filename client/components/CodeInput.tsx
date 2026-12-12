import React, { ClipboardEvent, KeyboardEvent, useRef } from "react";

import { JOIN_CODE_LENGTH } from "../../shared/protocol";
import { codeCharacters } from "../code";

interface Props {
  /** The characters of the boxes, JOIN_CODE_LENGTH of them, "" for a box that is empty. */
  value: string[];
  onChange: (value: string[]) => void;
  /** The id of the first box, for a <label> to point at. */
  id: string;
  /** The id of what names the whole code: the boxes are one field with one name. */
  labelId: string;
  /** The id of the message of a wrong code, when there is one. */
  errorId?: string;
}

/** An empty code, for the value of a CodeInput. */
export const emptyCode = (): string[] => Array<string>(JOIN_CODE_LENGTH).fill("");

/**
 * The code of a room in a box for each character, in two halves as it is shown elsewhere (formatCode).
 * It is used as one field: typing moves to the next box, Backspace in an empty box goes back to the one
 * before, and a pasted code, with a space or a dash or as a link to the game, fills them all.
 */
export default function CodeInput({ value, onChange, id, labelId, errorId }: Props) {
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const focus = (index: number) => {
    const box = boxes.current[Math.max(0, Math.min(JOIN_CODE_LENGTH - 1, index))];
    box?.focus();
    box?.select();
  };

  /** Writes what was typed or pasted from a box on: a whole code, or a link, starts from the first box. */
  const put = (index: number, text: string) => {
    const chars = codeCharacters(text);
    if (chars === "") return;
    const start = chars.length >= JOIN_CODE_LENGTH ? 0 : index;
    const next = [...value];
    [...chars.slice(0, JOIN_CODE_LENGTH - start)].forEach((char, offset) => (next[start + offset] = char));
    onChange(next);
    focus(start + chars.length);
  };

  const change = (index: number, text: string) => {
    // A character typed into a box that has one: the new one is what was typed, whichever side of the old it is
    const old = value[index];
    let typed = text;
    if (old !== "" && typed.length > 1) {
      if (typed.toUpperCase().startsWith(old)) typed = typed.slice(1);
      else if (typed.toUpperCase().endsWith(old)) typed = typed.slice(0, -1);
    }
    if (typed === "") {
      const next = [...value];
      next[index] = "";
      onChange(next);
    } else put(index, typed);
  };

  const keyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace" && value[index] === "" && index > 0) {
      event.preventDefault();
      const next = [...value];
      next[index - 1] = "";
      onChange(next);
      focus(index - 1);
    } else if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      focus(index - 1);
    } else if (event.key === "ArrowRight" && index < JOIN_CODE_LENGTH - 1) {
      event.preventDefault();
      focus(index + 1);
    }
  };

  const paste = (index: number, event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    put(index, event.clipboardData.getData("text"));
  };

  return (
    <div className="code-input" role="group" aria-labelledby={labelId} aria-describedby={errorId}>
      {value.map((char, index) => (
        <input
          key={index}
          ref={(box) => {
            boxes.current[index] = box;
          }}
          id={index === 0 ? id : undefined}
          className={index === JOIN_CODE_LENGTH / 2 ? "code-input__box code-input__box--half" : "code-input__box"}
          aria-label={`Character ${index + 1} of ${JOIN_CODE_LENGTH}`}
          aria-invalid={errorId ? true : undefined}
          value={char}
          onChange={(event) => change(index, event.target.value)}
          onKeyDown={(event) => keyDown(index, event)}
          onPaste={(event) => paste(index, event)}
          // Typing over a box replaces what is in it
          onFocus={(event) => event.target.select()}
          // The phones: capitals, and no words suggested or corrected
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
        />
      ))}
    </div>
  );
}
