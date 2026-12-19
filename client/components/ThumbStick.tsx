import React, { useEffect, useRef, useState } from "react";

import { StickFeel, StickMotion } from "../thumbStick";

interface Props {
  feel: StickFeel;
  /** Told the whole steps the stick makes: how many degrees the turret turns (left is more) or how much the power changes. */
  onStep: (steps: { angle?: number; power?: number }) => void;
}

/**
 * The thumb stick at the lower left of the field of a phone held sideways (#378). It is laid over the field only on such
 * a phone (index.css), and only while the player aims. A screen reader and a keyboard are not sent to it: the buttons of
 * the panel do the same.
 */
export default function ThumbStick({ feel, onStep }: Props) {
  const base = useRef<HTMLDivElement>(null);
  const motion = useRef(new StickMotion(feel));
  const step = useRef(onStep);
  step.current = onStep;
  /** The thumb that holds the stick: a second finger on it does nothing. */
  const pointer = useRef<number | null>(null);
  const frame = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [held, setHeld] = useState(false);

  const stop = () => {
    if (frame.current !== null) window.cancelAnimationFrame(frame.current);
    frame.current = null;
    pointer.current = null;
    motion.current.release();
    setKnob({ x: 0, y: 0 });
    setHeld(false);
  };
  useEffect(() => {
    motion.current = new StickMotion(feel);
  }, [feel]);
  // Taken off the field while held: the turn is over, or the stick was turned off
  useEffect(() => stop, []);

  const run = (last: number) => {
    frame.current = window.requestAnimationFrame((now) => {
      // A frame that comes late, as after a hidden tab, is not a long push. The first can be stamped before the press
      const steps = motion.current.tick(Math.max(0, Math.min(100, now - last)));
      if (steps.angle || steps.power) step.current(steps);
      run(now);
    });
  };

  const follow = (event: React.PointerEvent) => {
    const box = base.current!.getBoundingClientRect();
    const reach = box.width / 2;
    let x = (event.clientX - box.left - reach) / reach;
    let y = (event.clientY - box.top - reach) / reach;
    const length = Math.hypot(x, y);
    if (length > 1) [x, y] = [x / length, y / length];
    setKnob({ x, y });
    const steps = motion.current.move(x, y);
    if (steps.angle || steps.power) step.current(steps);
  };

  return (
    <div
      ref={base}
      className={`stick${held ? " stick--held" : ""}`}
      aria-hidden="true"
      onPointerDown={(event) => {
        // Nothing under it on the field is tapped, and the page neither scrolls nor zooms
        event.preventDefault();
        event.stopPropagation();
        if (pointer.current !== null) return;
        pointer.current = event.pointerId;
        setHeld(true);
        follow(event);
        run(performance.now());
        // The thumb is followed when it slides off the ring too. A pointer that has gone already cannot be captured
        try {
          event.currentTarget.setPointerCapture?.(event.pointerId);
        } catch {
          // It is let go of at once, then
        }
      }}
      onPointerMove={(event) => {
        if (event.pointerId === pointer.current) follow(event);
      }}
      onPointerUp={(event) => {
        if (event.pointerId === pointer.current) stop();
      }}
      onPointerCancel={(event) => {
        if (event.pointerId === pointer.current) stop();
      }}
      onClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div className="stick__knob" style={{ "--x": knob.x, "--y": knob.y } as React.CSSProperties} />
    </div>
  );
}
