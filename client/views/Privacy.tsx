import React from "react";

import { toHash } from "../routes";

/** What the game counts of its players, and what it does not. */
export default function Privacy() {
  return (
    <section className="view privacy">
      <h2>Privacy</h2>
      <h3>Analytics</h3>
      <p>
        To know how many play and how, the game counts the pages that are opened and a few events of a game: a game
        started, a round played, a game finished, the shop used, a phone joined, with whether the game is single player,
        hotseat or online. It is counted with Umami (umami.is), which sets no cookies and stores nothing on your device.
      </p>
      <p>
        With each count Umami sees what any website sees: the kind of browser and device, the country, and the page that
        linked here. Your address on the network is used for the country and not stored. Nothing else is counted: not
        your name, not the code of a game, not what you write. What is counted cannot be tied to you.
      </p>
      <h3>On this device</h3>
      <p>
        The game remembers your name, your tank and your sound settings in the storage of this browser, so that you need
        not give them again. They stay on this device and are not sent anywhere but to the game you join.
      </p>
      <p className="view__back">
        <a className="button" href={toHash({ view: "home" })}>
          Back to the front page
        </a>
      </p>
    </section>
  );
}
