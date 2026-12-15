// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import VersionLabel from "./VersionLabel";

describe("VersionLabel", () => {
  afterEach(cleanup);

  it("is the version, and in a preview the version with the start of its commit", () => {
    const { container, rerender } = render(<VersionLabel version="0.64.3" commit="" />);
    expect(container).toHaveTextContent(/^v0\.64\.3$/);
    rerender(<VersionLabel version="0.64.3" commit="6583f0" />);
    expect(container).toHaveTextContent(/^v0\.64\.3-6583f0$/);
  });

  it("has the commit in a part of its own, which a phone leaves out so that the version is not cut (#324)", () => {
    const { container } = render(<VersionLabel version="0.64.3" commit="6583f0" />);
    container.querySelector(".connection__commit")!.remove();
    expect(container).toHaveTextContent(/^v0\.64\.3$/);
  });
});
