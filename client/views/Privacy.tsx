import React from "react";

import { hasPrivacyChoices, showPrivacyChoices } from "../ads/ads";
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
      <h3>Ads</h3>
      <p>
        The ads pay for the server of the game. They come from Google AdSense, and are shown only in the pauses of the
        game: never during a round, and never on a hotseat phone. Google may use cookies and what it knows of your
        browser to choose the ads.
      </p>
      <p>
        In the EU, the UK and Switzerland Google asks first, in a message of its own, what it may do, and sets no
        cookies for the ads until you have chosen. You can change what you chose at any time with Privacy choices on the
        front page{hasPrivacyChoices() ? " or here" : ""}. The counting of the game above is not part of it: it sets no
        cookies, whatever you choose.
      </p>
      {hasPrivacyChoices() && (
        <p>
          <button type="button" className="button" onClick={showPrivacyChoices}>
            Privacy choices
          </button>
        </p>
      )}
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
