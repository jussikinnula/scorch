import { RefObject, useEffect, useRef } from "react";

import type { LitField } from "./LitField";

/**
 * What draws a field with light on a canvas of its own (issue 529), once it has come: only a page that asks for it
 * downloads it. Null until then, where the device can not do it, and after its graphics chip has let it go.
 */
export function useLitField(canvas: RefObject<HTMLCanvasElement | null>, asked: boolean) {
  const lit = useRef<LitField | null>(null);
  useEffect(() => {
    const on = canvas.current;
    if (!asked || !on) return;
    let gone = false;
    const drop = () => {
      lit.current = null;
      on.hidden = true;
    };
    on.addEventListener("webglcontextlost", drop);
    import("./LitField").then(
      ({ LitField }) => {
        if (!gone) lit.current = LitField.make(on);
      },
      () => {} // Without it the canvas goes on alone
    );
    return () => {
      gone = true;
      on.removeEventListener("webglcontextlost", drop);
      lit.current?.close();
      drop();
    };
  }, [asked, canvas]);
  return lit;
}
