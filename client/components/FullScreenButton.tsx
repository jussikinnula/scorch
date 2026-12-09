import React, { useEffect, useState } from "react";

import { FullScreenIcon } from "./Icons";

/** Safari on an iPad and older Safaris have the API under the names of WebKit. */
type WebKitDocument = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type WebKitElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

const page = () => document as WebKitDocument;
const isFull = () => Boolean(page().fullscreenElement ?? page().webkitFullscreenElement);

/**
 * Whether the browser can show the page on the whole screen. Safari on an iPhone cannot: there the
 * game gets the whole screen when it is added to the home screen and opened from there.
 */
export function canGoFullScreen() {
  return typeof document !== "undefined" && Boolean(page().fullscreenEnabled ?? page().webkitFullscreenEnabled);
}

/** A switch, as a picture, that shows the game on the whole screen without the bars of the browser, and back. */
export default function FullScreenButton() {
  const [full, setFull] = useState(isFull);

  useEffect(() => {
    const changed = () => setFull(isFull());
    document.addEventListener("fullscreenchange", changed);
    document.addEventListener("webkitfullscreenchange", changed);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
      document.removeEventListener("webkitfullscreenchange", changed);
    };
  }, []);

  if (!canGoFullScreen()) return null;

  const toggle = () => {
    if (isFull()) {
      void (document.exitFullscreen ? document.exitFullscreen() : page().webkitExitFullscreen?.());
    } else {
      const root = document.documentElement as WebKitElement;
      // A browser that refuses (no gesture, a setting) leaves the page as it was
      void Promise.resolve(root.requestFullscreen ? root.requestFullscreen() : root.webkitRequestFullscreen?.()).catch(
        () => undefined
      );
    }
  };

  return (
    <button
      type="button"
      className="button button--small button--icon"
      aria-pressed={full}
      aria-label="Full screen"
      data-tip={full ? "Leave the full screen" : "Full screen"}
      onClick={toggle}
    >
      <FullScreenIcon full={full} />
    </button>
  );
}
