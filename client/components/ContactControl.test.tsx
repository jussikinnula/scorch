import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import ContactControl from "./ContactControl";

describe("ContactControl", () => {
  afterEach(cleanup);

  it("arms the Contact Trigger of the next shot and disarms it, and is not there without one", () => {
    const onArm = vi.fn();
    const { rerender } = render(<ContactControl count={25} armed={false} onArm={onArm} />);
    const button = screen.getByRole("button", { name: "Contact × 25" });
    expect(button).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(button);
    expect(onArm).toHaveBeenLastCalledWith(true);
    rerender(<ContactControl count={25} armed onArm={onArm} />);
    fireEvent.click(screen.getByRole("button", { name: "Contact × 25" }));
    expect(onArm).toHaveBeenLastCalledWith(false);
    rerender(<ContactControl count={0} armed={false} onArm={onArm} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
