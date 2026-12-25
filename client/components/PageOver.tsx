import React, { useEffect, useRef } from "react";

import { navigate } from "../routes";

const close = () => navigate({ view: "home" });

/**
 * A page of the main menu, such as Settings or What's new, over the front page: in the window of a computer it is a
 * dialog, which the X, Escape and a click beside it close. The focus returns to the entry of the menu it was opened from.
 */
export default function PageOver({ children }: { children: React.ReactNode }) {
  const over = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement;
    over.current?.focus();
    return () => {
      // The menu can have the focus again only after it is no longer inert
      if (before instanceof HTMLElement && before !== document.body) setTimeout(() => before.focus());
    };
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // In a search, Escape first clears it
      if (event.target instanceof HTMLInputElement && event.target.type === "search" && event.target.value) return;
      event.preventDefault();
      close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div
      ref={over}
      className="page-over"
      role="dialog"
      aria-modal="true"
      aria-labelledby="page-over-title"
      tabIndex={-1}
      onClick={(event) => event.target === event.currentTarget && close()}
    >
      {children}
    </div>
  );
}
