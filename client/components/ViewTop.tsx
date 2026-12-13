import React from "react";

import { toHash } from "../routes";

interface Props {
  /** The name of the page. */
  title: React.ReactNode;
  /** What else is at the top of the page, before the way back. */
  children?: React.ReactNode;
  /** Whether there is the way back: not on a page cast to a TV, where nobody can press it. */
  back?: boolean;
}

/**
 * The top of a page: its name, and the way back to the front page in the top right corner. Each way to play has it
 * in the same place, so that it is found where it was the last time.
 */
export default function ViewTop({ title, children, back = true }: Props) {
  return (
    <div className="lobby__top">
      <h2>{title}</h2>
      <span className="lobby__actions">
        {children}
        {back && (
          <a className="button view__back" href={toHash({ view: "home" })}>
            Back to the front page
          </a>
        )}
      </span>
    </div>
  );
}
