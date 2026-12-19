import { useEffect } from "react";

import { PadHeld, PadPress, readPad } from "../gamepad";
import { pressKey } from "../padKeys";

/**
 * Game controllers on every page (issue 428): while one is connected, its controls are read at each picture, and the
 * keys they press go where a key of the keyboard goes (client/padKeys.ts). The browser tells of a controller only once
 * a button of it has been pressed on the page. Nothing is read while none is connected.
 *
 * @param press What is done with a key: given for the tests.
 */
export function useGamepad(press: (key: PadPress) => void = pressKey) {
  useEffect(() => {
    if (typeof navigator.getGamepads !== "function") return;
    const held = new Map<string, PadHeld>();
    let frame: number | null = null;
    const read = () => {
      frame = null;
      const pads = Array.from(navigator.getGamepads() ?? []).filter((pad): pad is Gamepad => pad !== null);
      if (pads.length === 0) return held.clear();
      const now = performance.now();
      for (const pad of pads) {
        const key = `${pad.index}:${pad.id}`;
        if (!held.has(key)) held.set(key, new Map());
        for (const each of readPad(pad, held.get(key)!, now)) press(each);
      }
      frame = requestAnimationFrame(read);
    };
    const start = () => {
      if (frame === null) frame = requestAnimationFrame(read);
    };
    // The mouse or a finger takes over from the controller: the ring of the focus is as it is for them
    const away = () => delete document.documentElement.dataset.pad;
    window.addEventListener("gamepadconnected", start);
    window.addEventListener("pointerdown", away, true);
    start();
    return () => {
      window.removeEventListener("gamepadconnected", start);
      window.removeEventListener("pointerdown", away, true);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [press]);
}
