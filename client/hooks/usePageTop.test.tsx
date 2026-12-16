import { cleanup, render, screen } from "@testing-library/react";
import React, { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { Route, toHash } from "../routes";
import { usePageTop } from "./usePageTop";

function Page({ route }: { route: Route }) {
  const main = useRef<HTMLElement>(null);
  usePageTop(route, main);
  return <main ref={main}>{route.view}</main>;
}

describe("the top of a page (#349)", () => {
  beforeEach(() => window.history.replaceState(null, "", "/"));
  afterEach(() => {
    cleanup();
    window.history.replaceState(null, "", "/");
  });

  /** The address changes as a link or navigate() changes it: to an entry of the history that has no state yet. */
  const go = (route: Route, replace = false) =>
    window.history[replace ? "replaceState" : "pushState"](null, "", toHash(route));

  it("is where a new page opens, however far down the page before it was scrolled", () => {
    const { rerender } = render(<Page route={{ view: "new" }} />);
    const main = screen.getByRole("main");
    main.scrollTop = 459;
    go({ view: "play", room: "abc" });
    rerender(<Page route={{ view: "play", room: "abc" }} />);
    expect(main.scrollTop).toBe(0);
  });

  it("is where the lobby opens for a guest too, whose address takes the place of that of joining", () => {
    const { rerender } = render(<Page route={{ view: "join", token: "abc" }} />);
    const main = screen.getByRole("main");
    main.scrollTop = 93;
    go({ view: "play", room: "abc" }, true);
    rerender(<Page route={{ view: "play", room: "abc" }} />);
    expect(main.scrollTop).toBe(0);
  });

  it("is not gone to when the browser goes back, nor when the same page is drawn again", () => {
    const { rerender } = render(<Page route={{ view: "online" }} />);
    const main = screen.getByRole("main");
    const seen: unknown = window.history.state;
    main.scrollTop = 50;
    rerender(<Page route={{ view: "online" }} />);
    expect(main.scrollTop).toBe(50);
    go({ view: "new" });
    rerender(<Page route={{ view: "new" }} />);
    main.scrollTop = 120;
    // Back: the browser gives the entry the state it had
    window.history.replaceState(seen, "", toHash({ view: "online" }));
    rerender(<Page route={{ view: "online" }} />);
    expect(main.scrollTop).toBe(120);
  });
});
