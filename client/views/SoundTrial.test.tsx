import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { effects } from "../sound/sound";
import { VARIANTS } from "../sound/variants";
import SoundTrial from "./SoundTrial";

describe("SoundTrial", () => {
  afterEach(() => {
    effects.trial = null;
  });

  it("offers the variants of each sound, the sound of now first, and plays the one chosen (issue 236)", () => {
    const { unmount } = render(<SoundTrial />);
    for (const [group, name] of [
      ["explosion", "The explosion"],
      ["nuke", "The Baby Nuke and the Nuke"],
      ["funky", "The Funky Bomb"]
    ] as const) {
      const radios = screen.getByRole("radiogroup", { name: `${name}: the variant` }).querySelectorAll("[role=radio]");
      expect(radios).toHaveLength(VARIANTS[group].length);
      expect(radios[0].textContent).toMatch(/^0 · Now/);
      expect(radios[0].getAttribute("aria-checked")).toBe("true");
    }
    expect(effects.trial).toBeNull();
    // Nothing to compare with while the sound of now is chosen
    expect(screen.queryByRole("group", { name: "The Baby Nuke and the Nuke: now, then the variant" })).toBeNull();

    fireEvent.click(screen.getByRole("radio", { name: /^D · Braam/ }));
    expect(screen.getByRole("radio", { name: /^D · Braam/ }).getAttribute("aria-checked")).toBe("true");
    expect(effects.trial?.nukeBang).toBe(VARIANTS.nuke.find(({ id }) => id === "braam")!.sound.nukeBang);
    expect(effects.trial?.explode).toBeUndefined();
    expect(screen.getByRole("group", { name: "The Baby Nuke and the Nuke: now, then the variant" })).toBeTruthy();
    unmount();
  });
});
