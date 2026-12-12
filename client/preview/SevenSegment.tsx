import React from "react";

/** The seven segments of a digit, in a cell 10 wide and 18 high: a at the top, then clockwise to f, and g in the middle. */
const SEGMENTS: Record<string, string> = {
  a: "1.6,1 2.6,0 7.4,0 8.4,1 7.4,2 2.6,2",
  b: "9,1.6 10,2.6 10,7.4 9,8.4 8,7.4 8,2.6",
  c: "9,9.6 10,10.6 10,15.4 9,16.4 8,15.4 8,10.6",
  d: "1.6,17 2.6,16 7.4,16 8.4,17 7.4,18 2.6,18",
  e: "1,9.6 2,10.6 2,15.4 1,16.4 0,15.4 0,10.6",
  f: "1,1.6 2,2.6 2,7.4 1,8.4 0,7.4 0,2.6",
  g: "1.6,9 2.6,8 7.4,8 8.4,9 7.4,10 2.6,10"
};

/** Which segments are lit for each character a readout shows. */
const LIT: Record<string, string> = {
  "0": "abcdef",
  "1": "bc",
  "2": "abged",
  "3": "abgcd",
  "4": "fgbc",
  "5": "afgcd",
  "6": "afgedc",
  "7": "abc",
  "8": "abcdefg",
  "9": "abfgcd",
  "-": "g",
  " ": ""
};

/** How far the next character is from a digit, and from a mark between digits (a comma, a point, a colon). */
const DIGIT = 13;
const MARK = 5;

interface Props {
  /** What the readout shows: digits, a minus, spaces, and the marks , . and : between them. */
  value: string;
  /** What a screen reader says instead of the picture. The default is the value. */
  label?: string;
}

/**
 * A number as a seven-segment display shows it: the lit segments, and the unlit ones of each digit faintly behind
 * them, as on a real display. It is a drawing, as high as a line of text, in the colour of the text.
 */
export default function SevenSegment({ value, label = value }: Props) {
  let x = 0;
  const cells = [...value].map((char, index) => {
    const at = x;
    if (char in LIT) {
      x += DIGIT;
      return (
        <g key={index} transform={`translate(${at} 0)`}>
          {Object.entries(SEGMENTS).map(([name, points]) => (
            <polygon key={name} points={points} opacity={LIT[char].includes(name) ? 1 : 0.13} />
          ))}
        </g>
      );
    }
    x += MARK;
    // A mark sits in the gap after a digit: a point low, a comma with a tail, a colon as two points
    return (
      <g key={index} transform={`translate(${at - 2} 0)`}>
        {char === ":" && <rect x="0.5" y="4.5" width="2" height="2" />}
        {char === ":" && <rect x="0.5" y="11.5" width="2" height="2" />}
        {(char === "." || char === ",") && <rect x="0.5" y="16" width="2" height="2" />}
        {char === "," && <polygon points="0.5,18 2.5,18 1,21 0,21" />}
      </g>
    );
  });
  const width = Math.max(x - 3, 1);
  return (
    <svg
      className="seven"
      viewBox={`-2 -2 ${width + 4} 24`}
      style={{ width: `${((width + 4) / 24) * 1.5}em` }}
      role="img"
      aria-label={label}
      fill="currentColor"
    >
      {/* Leaning a little, as the digits of such displays do */}
      <g transform="skewX(-6) translate(2 0)">{cells}</g>
    </svg>
  );
}
