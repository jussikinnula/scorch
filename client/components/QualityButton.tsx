import React from "react";

import { nextQualityChoice, QualityChoice, QualityLevel, setQualityChoice, useQuality } from "../quality";
import { QualityIcon } from "./Icons";

/** What each level is called. */
export const QUALITY_NAMES: Record<QualityLevel, string> = {
  performance: "Performance",
  balanced: "Balanced",
  ultra: "Ultra"
};

/** The row of the System menu: the choice, and with Auto the level it draws at now. */
export function qualityRow(choice: QualityChoice, level: QualityLevel) {
  return choice === "auto" ? `Graphics: Auto (${QUALITY_NAMES[level]})` : `Graphics: ${QUALITY_NAMES[choice]}`;
}

/**
 * The switch of the quality of the graphics of this device (issue 413), a row of the System menu: it steps from Auto
 * to Performance, Balanced and Ultra and back. It can be changed in a round; the round goes on as it was.
 */
export default function QualityButton({ className }: { className?: string }) {
  const { choice, quality } = useQuality();
  return (
    <button
      type="button"
      className={`button button--pictured${className ? ` ${className}` : ""}`}
      onClick={() => setQualityChoice(nextQualityChoice(choice))}
    >
      <QualityIcon level={quality.level} />
      {qualityRow(choice, quality.level)}
    </button>
  );
}
