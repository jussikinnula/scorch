import { cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import Privacy from "./Privacy";

describe("the privacy page", () => {
  afterEach(cleanup);

  it("tells about the counting, the ads and the device, without the consent message when there are no ads", () => {
    render(<Privacy />);
    expect(screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)).toEqual([
      "Analytics",
      "Ads",
      "On this device"
    ]);
    // A build without ads has no consent message of Google to open again
    expect(screen.queryByRole("button", { name: "Privacy choices" })).toBeNull();
  });
});
