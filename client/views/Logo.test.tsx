import { cleanup, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { LOGO_VARIANTS } from "../components/LogoArt";
import Logo from "./Logo";

describe("the trial of the logo", () => {
  afterEach(cleanup);

  it("shows each variant large, as in the header and as an icon of two sizes", () => {
    render(<Logo />);
    expect(LOGO_VARIANTS.map((variant) => variant.id)).toEqual(["A", "B", "C", "D", "E", "F"]);
    for (const variant of LOGO_VARIANTS) {
      const article = screen.getByRole("article", { name: `Variant ${variant.id}` });
      expect(within(article).getByRole("heading", { name: `${variant.id}: ${variant.name}` })).toBeInTheDocument();
      expect(within(article).getByText(variant.description)).toBeInTheDocument();
      // The logo of today is the text of the pages and their icon; the others are drawn four times
      const drawn = within(article).queryAllByRole("img", { name: "Scorch" });
      expect(drawn).toHaveLength(variant.id === "A" ? 2 : 4);
    }
  });

  it("keeps the name as text in each drawing, for a reader of the screen", () => {
    render(<Logo />);
    const article = screen.getByRole("article", { name: "Variant D" });
    const [word, , mark] = within(article).getAllByRole("img", { name: "Scorch" });
    expect(word.querySelector("text")).toHaveTextContent("SCORCH");
    expect(mark.querySelector("text")).toHaveTextContent("S");
  });
});
