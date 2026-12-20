import { act, cleanup, render } from "@testing-library/react";
import React, { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useBarWraps } from "./useBarWraps";

// jsdom lays nothing out: each part tells the middle of its row in data-row, and is 20 px high
function laidOut(this: HTMLElement) {
  const row = this.dataset.row;
  if (row === undefined) return { top: 0, height: 0, width: 0 } as DOMRect;
  return { top: Number(row) - 10, height: 20, width: 50 } as DOMRect;
}

function Bar({ rows }: { rows: number[] }) {
  const bar = useRef<HTMLDivElement>(null);
  useBarWraps(bar);
  return (
    <div ref={bar} className="bar" data-testid="bar">
      <div data-row={rows[0]} />
      {/* The controls of the aim are parts of the bar itself */}
      <div className="bar__aim">
        {rows.slice(1).map((row, index) => (
          <div key={index} data-row={row} />
        ))}
      </div>
    </div>
  );
}

describe("useBarWraps (#471)", () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(laidOut);
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      }
    );
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("marks the bar only while its parts are on more than one row, whatever their heights", async () => {
    const { getByTestId, rerender } = render(<Bar rows={[20, 22, 18]} />);
    expect(getByTestId("bar")).not.toHaveAttribute("data-wraps");

    // A part more, which goes on to a second row: the bar is watched for what is on it
    await act(async () => rerender(<Bar rows={[20, 22, 18, 50]} />));
    expect(getByTestId("bar")).toHaveAttribute("data-wraps");

    await act(async () => rerender(<Bar rows={[20, 22, 18]} />));
    expect(getByTestId("bar")).not.toHaveAttribute("data-wraps");
  });
});
