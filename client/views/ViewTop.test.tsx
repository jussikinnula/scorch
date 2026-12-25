import { cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import Changelog from "./Changelog";
import Solo from "./Solo";

describe("the way back to the front page", () => {
  afterEach(cleanup);

  // HotseatSetup, Online and the waiting Screen need a server; they use the same top (components/ViewTop.tsx)
  it.each([
    ["single player", "Main menu", () => <Solo />],
    // A page of the main menu opens over it: its way back is an X
    ["what's new", "Close", () => <Changelog />]
  ])("is in the top row of %s, beside its name, not at the end of the page", (_, name, page) => {
    render(page());
    const back = screen.getByRole("link", { name });
    expect(back).toHaveAttribute("href", "#/");
    const top = back.closest(".lobby__top");
    expect(top).not.toBeNull();
    expect(top!.querySelector("h2")).not.toBeNull();
    expect(screen.getAllByRole("link", { name })).toHaveLength(1);
  });
});
