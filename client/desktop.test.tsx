import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { canCast } from "./cast";
import DesktopUpdate from "./components/DesktopUpdate";
import { DesktopBridge, UpdateState, URGENT_CHECK_INTERVAL } from "./desktop";
import Home from "./views/Home";
import { pageUrl, privacyUrl, siteHost, toUrl } from "./routes";

/** The bridge of the application, as desktop/preload.cjs makes it. */
function bridge(state: UpdateState = { status: "idle" }) {
  let listener: (state: UpdateState) => void = () => {};
  const desktop = {
    updateState: vi.fn(async () => state),
    onUpdate: vi.fn((next: (state: UpdateState) => void) => {
      listener = next;
      return () => {};
    }),
    checkForUpdate: vi.fn(),
    restart: vi.fn(),
    exit: vi.fn()
  } satisfies DesktopBridge;
  window.scorchDesktop = desktop;
  return { desktop, tell: (next: UpdateState) => act(async () => listener(next)) };
}

const show = async (needed: boolean, offered: boolean) => {
  const shown = render(<DesktopUpdate needed={needed} offered={offered} />);
  await act(async () => {});
  return shown;
};

describe("the game as an application", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete window.scorchDesktop;
  });

  it("leads others to the site, not to its own page", () => {
    expect(toUrl({ view: "join", token: "xyz" })).toBe(`${window.location.origin}/#/join/xyz`);
    bridge();
    expect(toUrl({ view: "join", token: "xyz" })).toBe("https://scorch.mobile/play/#/join/xyz");
    expect(siteHost()).toBe("scorch.mobile");
    expect(privacyUrl()).toBe("https://scorch.mobile/privacy/");
    expect(pageUrl("history")).toBe("https://scorch.mobile/history/");
  });

  it("cannot cast, although it has the API", () => {
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("PresentationRequest", class {});
    expect(canCast()).toBe(true);
    bridge();
    expect(canCast()).toBe(false);
  });

  it("is closed from the last entry of the main menu, which a browser does not have", () => {
    const home = <Home api={{ connected: true, mismatch: null, send: () => true, subscribe: () => () => {} }} />;
    const { unmount } = render(home);
    expect(screen.queryByRole("button", { name: "Exit game" })).toBeNull();
    unmount();
    const { desktop } = bridge();
    const { container } = render(home);
    const exit = screen.getByRole("button", { name: "Exit game" });
    expect([...container.querySelectorAll("[data-menu-entry]")].at(-1)).toBe(exit);
    expect(desktop.exit).not.toHaveBeenCalled();
    fireEvent.click(exit);
    expect(desktop.exit).toHaveBeenCalledOnce();
  });

  it("tells that an update is needed, how it goes, and restarts when asked", async () => {
    const { desktop, tell } = bridge();
    await show(true, false);
    expect(screen.getByRole("alert")).toHaveTextContent("can no longer play online");
    expect(screen.getByRole("alert")).not.toHaveTextContent("Reload");
    // The package comes out after the server, so it is looked for until it is there
    expect(desktop.checkForUpdate).toHaveBeenCalledTimes(1);
    act(() => void vi.advanceTimersByTime(URGENT_CHECK_INTERVAL));
    expect(desktop.checkForUpdate).toHaveBeenCalledTimes(2);

    await tell({ status: "downloading", percent: 41.7 });
    expect(screen.getByRole("alert")).toHaveTextContent("41 %");
    await tell({ status: "failed" });
    expect(screen.getByRole("link")).toHaveAttribute("href", "https://scorch.mobile/download/");
    await tell({ status: "ready", version: "1.2.0" });
    fireEvent.click(screen.getByRole("button", { name: "Restart to update" }));
    expect(desktop.restart).toHaveBeenCalledOnce();
  });

  it("offers an update that is not needed only on the front page, once it is ready", async () => {
    const { desktop, tell } = bridge({ status: "downloading", percent: 10 });
    const { rerender } = await show(false, true);
    expect(screen.queryByRole("status")).toBeNull();
    await tell({ status: "ready", version: "1.2.0" });
    expect(screen.getByRole("status")).toHaveTextContent("Version 1.2.0 is ready.");
    rerender(<DesktopUpdate needed={false} offered={false} />);
    expect(screen.queryByRole("status")).toBeNull();
    expect(desktop.checkForUpdate).not.toHaveBeenCalled();
  });
});
