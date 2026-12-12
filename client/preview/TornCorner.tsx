import React, { useEffect, useId, useRef } from "react";

import { startSparks } from "./sparks";

/** The torn edge of the plate, from its right side to its bottom, in a square of a hundred with the corner at 100,100. */
const EDGE = "M100 24 L91 32 L86 27 L77 42 L68 40 L62 54 L52 56 L48 68 L38 70 L36 84 L27 100";

interface Props {
  /** Which corner of the plate is torn. */
  corner?: "bottom-right" | "bottom-left" | "top-right";
  /** Whether sparks come from the wires now and then. */
  sparks?: boolean;
  /** The shortest and the longest wait between two bursts of sparks, in milliseconds. */
  every?: [number, number];
}

/**
 * A corner of a plate where the metal is torn off: the circuit board and two cut wires under it, the teeth of the
 * tear bent back, and now and then sparks from the end of a wire. It is laid over the corner of a plate that is
 * placed relative (the class `torn`), and takes no clicks.
 */
export default function TornCorner({ corner = "bottom-right", sparks = true, every = [5000, 14000] }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const id = useId();
  useEffect(() => {
    if (!sparks || !canvas.current) return;
    const running = startSparks(canvas.current, { x: 0.63, y: 0.635, every });
    // A click on the plate beside it throws sparks at once: the trial has a button that does so
    const node = canvas.current;
    const now = () => running.burst();
    node.addEventListener("ui-spark", now);
    return () => {
      node.removeEventListener("ui-spark", now);
      running.stop();
    };
  }, [sparks, every[0], every[1]]);

  return (
    <span className={`torn torn--${corner}`} aria-hidden="true">
      <svg viewBox="0 0 100 100">
        <defs>
          <linearGradient id={`${id}board`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#174a2c" />
            <stop offset="1" stopColor="#0a2415" />
          </linearGradient>
          <linearGradient id={`${id}under`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" style={{ stopColor: "var(--torn-under-light)" }} />
            <stop offset="0.5" style={{ stopColor: "var(--torn-under)" }} />
            <stop offset="1" style={{ stopColor: "var(--torn-under-dark)" }} />
          </linearGradient>
          <clipPath id={`${id}hole`}>
            <path d={`${EDGE} L100 100 Z`} />
          </clipPath>
        </defs>
        {/* What is under the plate */}
        <path d={`${EDGE} L100 100 Z`} fill="#050706" />
        <g clipPath={`url(#${id}hole)`}>
          <rect x="40" y="34" width="60" height="66" fill={`url(#${id}board)`} />
          <g fill="none" stroke="#3fae6a" strokeWidth="1.5" strokeLinejoin="round">
            <path d="M46 100 V84 L57 73 H74" />
            <path d="M52 100 V88 L60 80 H70" />
            <path d="M100 48 H90 L82 56 V64" />
            <path d="M100 54 H93 L88 59 V72" />
            <path d="M64 100 V92 H80" />
          </g>
          <g fill="#d9b24a">
            <circle cx="74" cy="73" r="2.4" />
            <circle cx="70" cy="80" r="2.4" />
            <circle cx="82" cy="64" r="2.4" />
            <circle cx="88" cy="72" r="2.4" />
          </g>
          {/* A chip, with its legs */}
          <g>
            <path d="M78 82 h3 M78 86 h3 M78 90 h3 M94 82 h3 M94 86 h3 M94 90 h3" stroke="#c9ccd2" strokeWidth="1.4" />
            <rect x="80" y="79" width="15" height="14" fill="#14161a" stroke="#2c2f36" strokeWidth="0.6" />
            <circle cx="83" cy="82" r="1" fill="#3a3d45" />
          </g>
          {/* Two wires, cut: their copper shows at the ends */}
          <g fill="none" strokeLinecap="round">
            <path
              d="M100 66 C90 62 84 72 72 62"
              stroke="#000"
              strokeOpacity="0.5"
              strokeWidth="5"
              transform="translate(1 1.5)"
            />
            <path d="M100 66 C90 62 84 72 72 62" stroke="#c5301c" strokeWidth="3.4" />
            <path d="M100 65 C90 61 84 71 73 61.5" stroke="#f08a70" strokeOpacity="0.7" strokeWidth="0.8" />
            <path d="M72 62 L68.5 59.5" stroke="#f0c27a" strokeWidth="1.5" />
            <path
              d="M60 100 C58 90 70 92 64 76"
              stroke="#000"
              strokeOpacity="0.5"
              strokeWidth="5"
              transform="translate(1 1.5)"
            />
            <path d="M60 100 C58 90 70 92 64 76" stroke="#e8b23a" strokeWidth="3.4" />
            <path d="M59 100 C57 90 69 92 63.2 76.5" stroke="#fff0b8" strokeOpacity="0.7" strokeWidth="0.8" />
            <path d="M64 76 L62.5 72" stroke="#f0c27a" strokeWidth="1.5" />
          </g>
          {/* The plate throws its shadow into the hole */}
          <path d={EDGE} fill="none" stroke="#000" strokeOpacity="0.4" strokeWidth="13" strokeLinejoin="round" />
          <path d={EDGE} fill="none" stroke="#000" strokeOpacity="0.55" strokeWidth="6" strokeLinejoin="round" />
        </g>
        {/* Cracks that run on into the plate */}
        <g fill="none" strokeLinecap="round">
          <path
            d="M52 56 L44 49 L42 41"
            stroke="#fff"
            strokeOpacity="0.5"
            strokeWidth="0.8"
            transform="translate(-0.7 -0.7)"
          />
          <path d="M52 56 L44 49 L42 41" stroke="#33363d" strokeWidth="0.9" />
          <path
            d="M86 27 L83 18"
            stroke="#fff"
            strokeOpacity="0.5"
            strokeWidth="0.8"
            transform="translate(-0.7 -0.5)"
          />
          <path d="M86 27 L83 18" stroke="#33363d" strokeWidth="0.9" />
        </g>
        {/* Two teeth of the tear, bent back over the plate: their underside is darker, and they throw a shadow */}
        <path d="M77 42 L68 40 L62 54 L55 37 L66 28 Z" fill="#000" opacity="0.35" transform="translate(-1.5 2.5)" />
        <path d="M77 42 L68 40 L62 54 L55 37 L66 28 Z" fill={`url(#${id}under)`} stroke="#22252b" strokeWidth="0.7" />
        <path d="M55 37 L66 28" stroke="var(--torn-edge)" strokeWidth="0.9" strokeLinecap="round" />
        <path d="M48 68 L38 70 L36 84 L27 76 L33 63 Z" fill="#000" opacity="0.35" transform="translate(-1.5 2.5)" />
        <path d="M48 68 L38 70 L36 84 L27 76 L33 63 Z" fill={`url(#${id}under)`} stroke="#22252b" strokeWidth="0.7" />
        <path d="M27 76 L33 63" stroke="var(--torn-edge)" strokeWidth="0.9" strokeLinecap="round" />
        {/* The edge of the cut: bare metal catches the light */}
        <path d={EDGE} fill="none" stroke="#22252b" strokeWidth="1.3" strokeLinejoin="round" />
        <path
          d={EDGE}
          fill="none"
          stroke="var(--torn-edge)"
          strokeOpacity="0.85"
          strokeWidth="0.8"
          transform="translate(-1 -1)"
        />
      </svg>
      {sparks && <canvas ref={canvas} className="torn__sparks" />}
    </span>
  );
}
