import { cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { NO_ADS } from "../ads/config";
import AdBanner from "./AdBanner";

describe("AdBanner", () => {
  afterEach(cleanup);

  it("is nothing in a build without ads, as in development and in the previews of pull requests", () => {
    const push = vi.fn();
    const { container } = render(<AdBanner config={NO_ADS} push={push} />);
    expect(container).toBeEmptyDOMElement();
    expect(push).not.toHaveBeenCalled();
  });

  it("is nothing before the banners have an ad unit", () => {
    const push = vi.fn();
    const { container } = render(
      <AdBanner config={{ client: "ca-pub-1", slot: "", interstitials: true }} push={push} />
    );
    expect(container).toBeEmptyDOMElement();
    expect(push).not.toHaveBeenCalled();
  });

  it("is a marked unit of AdSense, which is filled once", () => {
    const push = vi.fn();
    const config = { client: "ca-pub-1", slot: "42", interstitials: false };
    const { container, rerender } = render(<AdBanner config={config} push={push} />);
    expect(screen.getByRole("complementary", { name: "Advertisement" })).toBeInTheDocument();
    const unit = container.querySelector("ins.adsbygoogle");
    expect(unit).toHaveAttribute("data-ad-client", "ca-pub-1");
    expect(unit).toHaveAttribute("data-ad-slot", "42");
    rerender(<AdBanner config={config} push={push} />);
    expect(push).toHaveBeenCalledTimes(1);
  });
});
