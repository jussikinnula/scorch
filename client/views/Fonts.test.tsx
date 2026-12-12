import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { choiceToId, DEFAULT_CHOICE, FONT_CANDIDATES, fontFaces, fontFamily, parseChoice } from "../fontCandidates";
import Fonts from "./Fonts";

describe("the comparison of fonts", () => {
  afterEach(cleanup);

  it("offers every candidate beside the font of the game, and frames for the samples on a wide window", () => {
    render(<Fonts />);
    const fonts = within(screen.getByRole("group", { name: "Font" }));
    expect(fonts.getAllByRole("button").map((button) => button.textContent)).toEqual(
      FONT_CANDIDATES.map((font) => font.name)
    );
    expect(fonts.getByRole("button", { name: "IBM VGA 8x16" })).toBeInTheDocument();
    // Without a wide window the samples are on the page itself, in the chosen font
    expect(document.documentElement.dataset.font).toBe("oxanium");
    fireEvent.click(fonts.getByRole("button", { name: "Rajdhani" }));
    fireEvent.click(within(screen.getByRole("group", { name: "Weight" })).getByRole("button", { name: /Medium/ }));
    fireEvent.click(within(screen.getByRole("group", { name: "Figures" })).getByRole("button", { name: /Share/ }));
    fireEvent.click(within(screen.getByRole("group", { name: "Smoothing" })).getByRole("button", { name: "Off" }));
    expect(document.documentElement.dataset.font).toBe("rajdhani_medium_share_crisp");
    expect(document.documentElement.style.fontFamily).toContain("Candidate figures");
    expect(screen.getByRole("link", { name: "Open the samples alone" })).toHaveAttribute(
      "href",
      expect.stringContaining("#/fonts/rajdhani_medium_share_crisp")
    );
  });

  it("shows real pieces of the game as a sample, and takes its font away when it is left", () => {
    const { unmount } = render(<Fonts sample="titillium-web_medium" />);
    expect(screen.queryByRole("group", { name: "Font" })).toBeNull();
    expect(document.documentElement.dataset.font).toBe("titillium-web_medium");
    // The front page, the settings, the shop, the bar of a round and a banner
    expect(screen.getByRole("button", { name: "Start a hotseat game" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Economics" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Buy Funky Bomb" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "More power" }).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Fire" })).toBeEnabled();
    expect(screen.getByText("Connection lost. Reconnecting…")).toBeInTheDocument();
    unmount();
    expect(document.documentElement.dataset.font).toBeUndefined();
    expect(document.documentElement.style.fontFamily).toBe("");
  });

  it("writes a choice in an address and reads it back", () => {
    const choice = { font: "saira-semi-condensed", medium: true, digits: "jetbrains", crisp: true };
    expect(choiceToId(choice)).toBe("saira-semi-condensed_medium_jetbrains_crisp");
    expect(parseChoice(choiceToId(choice))).toEqual(choice);
    expect(parseChoice("unknown_medium")).toEqual({ ...DEFAULT_CHOICE, medium: false });
    // The font of the game has one weight
    expect(parseChoice("ibm-vga_medium").medium).toBe(false);
  });

  it("keeps IBM VGA behind a candidate, and gives the figures alone to their own font", () => {
    const choice = { font: "rajdhani", medium: true, digits: "share", crisp: false };
    expect(fontFamily(choice)).toBe(
      '"Candidate figures", "Candidate text", "IBM VGA", ui-monospace, "Courier New", monospace'
    );
    expect(fontFamily({ ...choice, font: "ibm-vga", digits: null })).toBe(
      '"IBM VGA", ui-monospace, "Courier New", monospace'
    );
    const faces = fontFaces(choice, { "rajdhani-500": "/m", "rajdhani-700": "/b", "share-tech-mono-400": "/s" });
    // The medium files stand for the regular weight
    expect(faces).toContain('url("/m") format("woff2"); font-weight: 400');
    expect(faces).toContain('url("/s") format("woff2"); font-weight: 400; font-display: swap; unicode-range: U+30-39');
  });

  it("has the files of every candidate", () => {
    const files = Object.keys(import.meta.glob("../assets/fonts/candidates/*.woff2")).map((path) =>
      path.replace(/^.*\/|\.woff2$/g, "")
    );
    for (const font of FONT_CANDIDATES) {
      if (font.medium === undefined) continue;
      for (const weight of [400, font.medium, 700]) expect(files).toContain(`${font.id}-${weight}`);
    }
  });
});
