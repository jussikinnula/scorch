import React from "react";

interface Props {
  /** How hard the wind blows, with a sign for the way: positive blows to the right. */
  wind: number;
  className?: string;
}

/** The wind as the original writes it in the corner of the field. */
export function windText(wind: number) {
  return wind === 0 ? "No Wind" : wind < 0 ? `◀ Wind: ${-wind}` : `Wind: ${wind} ▶`;
}

/** The wind of the round, as in the original: an arrow that points the way it blows, and how hard. */
export default function Wind({ wind, className }: Props) {
  return (
    <p className={className} aria-label="Wind">
      {windText(wind)}
    </p>
  );
}
