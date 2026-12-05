import { cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import Shop from "./Shop";

describe("Shop", () => {
  afterEach(cleanup);

  it("breaks what an item costs and how many the player owns only between the two", () => {
    render(
      <Shop
        money={490000}
        counts={{ fuel: 100 }}
        ready={false}
        time={null}
        armsLevel={4}
        onBuy={() => {}}
        onSell={() => {}}
        onReady={() => {}}
      />
    );
    const line = screen.getByText(/for \$10,000 · own 100/).textContent!;
    // Only the space before the dot breaks: a narrow row puts "own 100" on a line of its own, not under the buttons
    expect(line.split(" ")).toEqual(["100 for $10,000", "· own 100"]);
  });
});
