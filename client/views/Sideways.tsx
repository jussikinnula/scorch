import React from "react";

import { TurnMode } from "../../shared/protocol";
import ViewTop from "../components/ViewTop";
import { navigate } from "../routes";
import { chooseLayout, LAYOUTS, startTrialRound, useChosenLayout, useTrying } from "../sidewaysTrial";
import "./sideways.css";

/**
 * The trial of the layouts of a round on a phone held sideways (issue 325, the page #/sideways). Not linked from anywhere;
 * it goes once a layout is chosen.
 */
export default function Sideways() {
  useTrying();
  const chosen = useChosenLayout();
  const play = (turns: TurnMode) => {
    startTrialRound(turns);
    navigate({ view: "solo" });
  };
  return (
    <section className="view sideways-trial">
      <ViewTop title="Sideways trial" />
      <p>
        Choose a layout, start a round and hold the phone sideways. In the round the small keys 0 to 3 on the field
        change the layout at once. The choice is remembered on this device, also for an online game.
      </p>
      <div className="sideways-trial__choices" role="group" aria-label="Layouts">
        {LAYOUTS.map((layout, index) => (
          <button
            key={layout.name}
            type="button"
            className={`button${chosen === index ? " button--chosen" : ""}`}
            aria-pressed={chosen === index}
            onClick={() => chooseLayout(index)}
          >
            {index} · {layout.name}
            <small>{layout.text}</small>
          </button>
        ))}
      </div>
      <div className="sideways-trial__start">
        <button type="button" className="button button--primary" onClick={() => play("classic")}>
          Play with everything owned
        </button>
        <button type="button" className="button" onClick={() => play("synchronous")}>
          The same, synchronous turns
        </button>
      </div>
      <p>
        <a href="#/online">To an online game</a> (it has Say as well)
      </p>
    </section>
  );
}
