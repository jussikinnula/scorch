import React from "react";

import DeviceSettings from "../components/DeviceSettings";
import PadHelp from "../components/PadHelp";
import TornCorner from "../components/TornCorner";
import ViewTop from "../components/ViewTop";

/**
 * The settings of this device, from the front page (issue 427): the same rows as in the System menu of a game, over
 * the same stored values. What belongs to a game (Clear the traces, Retreat, Mass kill) stays in the game.
 */
export default function Settings() {
  return (
    <section className="view settings-page" aria-label="Settings">
      <TornCorner />
      <ViewTop title="Settings" close />
      <div className="settings-page__body">
        <p>Kept on this device. They are also in the System menu of a game, and can be changed there during a round.</p>
        <div className="gear__list system__list settings-page__list">
          <DeviceSettings />
        </div>
        <PadHelp />
      </div>
    </section>
  );
}
