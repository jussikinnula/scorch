import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import SayControl from "./SayControl";

describe("the field for a speech bubble", () => {
  afterEach(cleanup);

  const field = (filtered: boolean) => {
    const said: string[] = [];
    render(
      <SayControl
        filtered={filtered}
        onSay={(text) => {
          said.push(text);
          return true;
        }}
      />
    );
    const input = screen.getByRole("textbox", { name: "Say something" });
    const say = (text: string) => {
      fireEvent.change(input, { target: { value: text } });
      fireEvent.click(screen.getByRole("button", { name: "Say" }));
    };
    return { said, input, say };
  };

  it("does not send a text with a word of the filter in a public game, and keeps it to be changed (issue 492)", () => {
    const { said, input, say } = field(true);
    say("You b1tch");
    expect(said).toEqual([]);
    expect(screen.getByRole("alert")).toHaveTextContent("That is not allowed in a public game.");
    // Which word it was is not told
    expect(screen.getByRole("alert")).not.toHaveTextContent(/b1tch|bitch/i);
    expect(input).toHaveValue("You b1tch");

    // The note goes when the text is changed, and what is allowed is said
    fireEvent.change(input, { target: { value: "You beach" } });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Say" }));
    expect(said).toEqual(["You beach"]);
    expect(input).toHaveValue("");
  });

  it("sends anything where the filter is not used: a private game, a hotseat game", () => {
    const { said, say } = field(false);
    say("Oh shit");
    expect(said).toEqual(["Oh shit"]);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
