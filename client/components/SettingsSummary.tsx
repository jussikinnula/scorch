import React from "react";

import {
  DEFAULT_BORDERS,
  DEFAULT_BUMPINESS,
  DEFAULT_SCANNED_MOUNTAINS,
  DEFAULT_GRAVITY,
  DEFAULT_SLOPE,
  RoomSettings
} from "../../shared/protocol";
import { formatMoney } from "../money";

/** The settings of a game in a few words each, for someone who is choosing a game or is about to play one. */
export function describeSettings(settings: RoomSettings): string[] {
  return [
    settings.turns === "classic" ? "Classic turns" : settings.turns === "live" ? "Live" : "Synchronous",
    ...(settings.turns === "classic" && settings.playOrder !== "random" ? [`play order: ${settings.playOrder}`] : []),
    `${settings.rounds} ${settings.rounds === 1 ? "round" : "rounds"}`,
    `up to ${settings.maxPlayers} players`,
    ...(settings.fieldSize !== "large" ? [`${settings.fieldSize} field`] : []),
    settings.maxWind === 0 ? "no wind" : `wind up to ${settings.maxWind}${settings.changingWind ? ", changing" : ""}`,
    `walls: ${settings.walls}`,
    ...(settings.scale !== "normal" ? [`${settings.scale} explosions`] : []),
    ...(settings.tunnelling ? [] : ["no tunneling"]),
    ...(settings.viscosity > 0 ? [`air viscosity ${settings.viscosity}`] : []),
    ...(settings.gravity !== DEFAULT_GRAVITY ? [`gravity ${settings.gravity}`] : []),
    ...(settings.borders !== DEFAULT_BORDERS ? [`borders extend ${settings.borders}`] : []),
    `${settings.scoring} scoring`,
    ...(settings.teams !== "none" ? [`${settings.teams} teams`] : []),
    `${formatMoney(settings.cash)} at start`,
    `${settings.interest} % interest`,
    `arms level ${settings.armsLevel}`,
    ...(settings.freeMarket ? ["free market"] : []),
    ...(settings.suspendDirt > 0 ? [`dirt hangs ${settings.suspendDirt} % of the time`] : []),
    ...(settings.traces ? ["every shot leaves a trace"] : []),
    ...(settings.sky !== "random" ? [`${settings.sky} sky`] : []),
    ...(settings.hostile ? [] : ["harmless skies"]),
    ...(settings.randomLand
      ? ["random land"]
      : [
          ...(settings.bumpiness !== DEFAULT_BUMPINESS ? [`bumpiness ${settings.bumpiness}`] : []),
          ...(settings.slope !== DEFAULT_SLOPE ? [`slope ${settings.slope}`] : []),
          ...(settings.flattenPeaks ? ["flattened peaks"] : [])
        ]),
    ...(settings.scannedMountains !== DEFAULT_SCANNED_MOUNTAINS
      ? [`scanned mountains ${settings.scannedMountains} % of the time`]
      : []),
    ...(settings.bombIcon !== "big" ? [`${settings.bombIcon} shots`] : []),
    ...(settings.uselessItems ? ["useless items sold"] : []),
    ...(settings.extraDirt ? ["extra dirt"] : [])
    // Talking Tanks is not told: a room that people join has no tanks that talk by themselves
  ];
}

interface Props {
  settings: RoomSettings;
}

/** The settings of a game as a list to read: those of an online game, which cannot be changed. */
export default function SettingsSummary({ settings }: Props) {
  return (
    <ul className="settings-summary" aria-label="Settings">
      {describeSettings(settings).map((text) => (
        <li key={text}>{text}</li>
      ))}
    </ul>
  );
}
