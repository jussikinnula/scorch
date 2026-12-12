import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React, { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import CodeInput, { emptyCode } from "./CodeInput";

/** The field as the front page has it: a label for the whole code, and the boxes under it. */
function Field() {
  const [code, setCode] = useState(emptyCode);
  return (
    <>
      <label id="code-label" htmlFor="code">
        Join with a code
      </label>
      <CodeInput id="code" labelId="code-label" value={code} onChange={setCode} />
      <output>{code.join("")}</output>
    </>
  );
}

const boxes = () => within(screen.getByRole("group", { name: "Join with a code" })).getAllByRole("textbox");
const values = () => boxes().map((box) => (box as HTMLInputElement).value);
const type = (char: string) => fireEvent.change(document.activeElement!, { target: { value: char } });
const backspace = () => {
  const box = document.activeElement as HTMLInputElement;
  // A box that has a character loses it the usual way; only an empty box is handled on the key
  if (!fireEvent.keyDown(box, { key: "Backspace" })) return;
  fireEvent.change(box, { target: { value: "" } });
};
const paste = (box: HTMLElement, text: string) => fireEvent.paste(box, { clipboardData: { getData: () => text } });

describe("the boxes of a code", () => {
  afterEach(cleanup);

  it("is one group named by its label, with a name for each box", () => {
    render(<Field />);
    expect(boxes().map((box) => box.getAttribute("aria-label"))).toEqual([
      "Character 1 of 6",
      "Character 2 of 6",
      "Character 3 of 6",
      "Character 4 of 6",
      "Character 5 of 6",
      "Character 6 of 6"
    ]);
    // The label leads to the first box
    expect(screen.getByLabelText("Character 1 of 6")).toHaveAttribute("id", "code");
  });

  it("asks a phone for capitals, with nothing suggested or corrected", () => {
    render(<Field />);
    for (const box of boxes()) {
      expect(box).toHaveAttribute("autocapitalize", "characters");
      expect(box).toHaveAttribute("autocomplete", "off");
      expect(box).toHaveAttribute("autocorrect", "off");
      expect(box).toHaveAttribute("spellcheck", "false");
    }
  });

  it("moves to the next box as a code is typed, in capitals", () => {
    render(<Field />);
    boxes()[0].focus();
    for (const [index, char] of [..."abc2ef"].entries()) {
      expect(document.activeElement).toBe(boxes()[index]);
      type(char);
    }
    expect(values()).toEqual(["A", "B", "C", "2", "E", "F"]);
    expect(screen.getByRole("status")).toHaveTextContent("ABC2EF");
    expect(document.activeElement).toBe(boxes()[5]);
  });

  it("skips a space or a dash typed between the halves", () => {
    render(<Field />);
    boxes()[0].focus();
    for (const char of "abc d") type(char);
    expect(values()).toEqual(["A", "B", "C", "D", "", ""]);
    expect(document.activeElement).toBe(boxes()[4]);
  });

  it("takes what is typed over a character as the new one", () => {
    render(<Field />);
    boxes()[0].focus();
    for (const char of "abc") type(char);
    boxes()[1].focus();
    // The old character is selected and replaced, or the new one lands beside it
    type("XB");
    expect(values()).toEqual(["A", "X", "C", "", "", ""]);
    expect(document.activeElement).toBe(boxes()[2]);
  });

  it("goes back a box with Backspace, emptying the boxes one by one", () => {
    render(<Field />);
    boxes()[0].focus();
    for (const char of "abcdef") type(char);

    backspace();
    expect(values()).toEqual(["A", "B", "C", "D", "E", ""]);
    expect(document.activeElement).toBe(boxes()[5]);

    backspace();
    expect(values()).toEqual(["A", "B", "C", "D", "", ""]);
    expect(document.activeElement).toBe(boxes()[4]);

    for (let i = 0; i < 4; i++) backspace();
    expect(values()).toEqual(["", "", "", "", "", ""]);
    expect(document.activeElement).toBe(boxes()[0]);

    // In the first box there is nowhere to go back to
    backspace();
    expect(document.activeElement).toBe(boxes()[0]);
  });

  it("moves between the boxes with the arrow keys", () => {
    render(<Field />);
    boxes()[2].focus();
    fireEvent.keyDown(boxes()[2], { key: "ArrowLeft" });
    expect(document.activeElement).toBe(boxes()[1]);
    fireEvent.keyDown(boxes()[1], { key: "ArrowRight" });
    fireEvent.keyDown(boxes()[2], { key: "ArrowRight" });
    expect(document.activeElement).toBe(boxes()[3]);
  });

  it.each([
    ["a code", "abcdef"],
    ["a code with a space", "ABC DEF"],
    ["a code with a dash", "abc-def"],
    ["a link to the game", "https://scorch.mobile/#/join/abcdef"],
    ["a link with a device", "https://scorch.mobile/?device=2#/join/abcdef\n"]
  ])("fills all the boxes from %s pasted into any of them", (_, text) => {
    render(<Field />);
    paste(boxes()[3], text);
    expect(values()).toEqual(["A", "B", "C", "D", "E", "F"]);
    expect(document.activeElement).toBe(boxes()[5]);
  });

  it("fills the boxes from where a part of a code is pasted", () => {
    render(<Field />);
    paste(boxes()[0], "abc");
    paste(boxes()[3], "de");
    expect(values()).toEqual(["A", "B", "C", "D", "E", ""]);
    expect(document.activeElement).toBe(boxes()[5]);
  });
});
