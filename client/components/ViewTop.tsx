import React from "react";

import { toHash } from "../routes";
import { CloseIcon } from "./Icons";

interface Props {
  /** The name of the page. */
  title: React.ReactNode;
  /** What else is at the top of the page, before the way back. */
  children?: React.ReactNode;
  /** Whether there is the way back: not on a page cast to a TV, where nobody can press it. */
  back?: boolean;
  /** Whether the page is one of the main menu, such as What's new: its way back is an X, as it opens over the menu. */
  close?: boolean | (() => void);
}

/**
 * The top of a page: its name, and the way back to the front page in the top right corner. Each way to play has it
 * in the same place, so that it is found where it was the last time.
 */
export default function ViewTop({ title, children, back = true, close = false }: Props) {
  return (
    <div className={`lobby__top${close ? " lobby__top--close" : ""}`}>
      <h2 id={close === true ? "page-over-title" : undefined}>{title}</h2>
      <span className="lobby__actions">
        {children}
        {back && !close && (
          <a className="button view__back" href={toHash({ view: "home" })}>
            Main menu
          </a>
        )}
        {typeof close === "function" && (
          <button type="button" className="button view__back view__close" onClick={close} aria-label="Close">
            <CloseIcon />
          </button>
        )}
        {close === true && (
          <a className="button view__back view__close" href={toHash({ view: "home" })} aria-label="Close">
            <CloseIcon />
          </a>
        )}
      </span>
    </div>
  );
}
