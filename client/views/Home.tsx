import React, { FormEvent, useState } from "react";

import { JOIN_CODE_LENGTH, parseJoinCode } from "../../shared/protocol";
import { Api } from "../hooks/useApiConnection";
import { navigate, privacyUrl, toHash } from "../routes";
import AdBanner from "../components/AdBanner";
import LogoArt from "../components/LogoArt";
import { hasPrivacyChoices, showPrivacyChoices } from "../ads/ads";
import { loadLastHost, loadLastPlayer } from "../session";
import { VERSION } from "../changelog";
import { FineEmblem } from "../components/TeamMark";
import FrontPicture from "../components/FrontPicture";
import CodeInput, { emptyCode } from "../components/CodeInput";
import { MISSIONS } from "../tutorial/missions";
import { loadDone } from "../tutorial/progress";

interface Props {
  api: Api;
}

/** The front page: the name of the game and the two ways to play it. */
export default function Home({ api }: Props) {
  // The games this device can return to, e.g. after its page was closed by accident
  const [player] = useState(loadLastPlayer);
  const [host] = useState(loadLastHost);
  // How far this device has come in the tutorial: it is offered to everyone, and goes on where it was left
  const [tutorialDone] = useState(() => MISSIONS.filter((mission) => loadDone().includes(mission.id)).length);
  // A hotseat game is set up first: its room and QR code are made when it is opened to the players
  const create = () => navigate({ view: "hotseat" });

  // A code from a screen or from another player, typed or read aloud
  const [code, setCode] = useState(emptyCode);
  const [badCode, setBadCode] = useState(false);
  const [choicesBlocked, setChoicesBlocked] = useState(false);
  const complete = code.every((char) => char !== "");
  const joinWithCode = (event: FormEvent) => {
    event.preventDefault();
    if (!complete) return;
    const parsed = parseJoinCode(code.join(""));
    setBadCode(parsed === null);
    if (parsed) navigate({ view: "join", token: parsed });
  };

  return (
    <>
      {/* The picture behind the page, which lives (issue 219) */}
      <FrontPicture />
      <section className="view home">
        <p className="home__title">
          <LogoArt />
        </p>
        {(player || host) && (
          <p className="home__return">
            {player && (
              <a className="button" href={toHash({ view: "controller", room: player.room })}>
                Return to your game
              </a>
            )}
            {host && (
              <a className="button" href={toHash({ view: "screen", room: host.room })}>
                Return to the game on this screen
              </a>
            )}
          </p>
        )}
        <p className="home__tutorial">
          <a className="button" href={toHash({ view: "tutorial" })}>
            {tutorialDone === 0
              ? "New here? Play the tutorial"
              : tutorialDone < MISSIONS.length
                ? `Continue the tutorial (${tutorialDone}/${MISSIONS.length})`
                : "Tutorial"}
          </a>
        </p>
        <div className="home__ways">
          <div className="home__way">
            <a className="button button--primary" href={toHash({ view: "solo" })}>
              Single player
            </a>
            <p>Play against computer-controlled tanks on this device.</p>
          </div>
          <div className="home__way">
            <button className="button button--primary" onClick={create} disabled={!api.connected}>
              Start a hotseat game
            </button>
            <p>One big screen for everyone, with phones as the controllers.</p>
          </div>
          <div className="home__way">
            <a className="button button--primary" href={toHash({ view: "online" })}>
              Play online
            </a>
            <p>Everyone on a device of their own.</p>
          </div>
        </div>
        <form className="home__code" onSubmit={joinWithCode}>
          <label id="code-label" htmlFor="code">
            Join with a code
          </label>
          <div>
            <CodeInput
              id="code"
              labelId="code-label"
              errorId={badCode ? "code-error" : undefined}
              value={code}
              onChange={(next) => {
                setCode(next);
                setBadCode(false);
              }}
            />
            <button className="button" disabled={!complete}>
              Join
            </button>
          </div>
          {badCode && (
            <p id="code-error" className="error" role="alert">
              A code has {JOIN_CODE_LENGTH} letters and digits, e.g. ABC DEF.
            </p>
          )}
        </form>
        <AdBanner />
        {!api.connected && (
          <p className="note" role="status">
            Connecting to the server… If it has been asleep, waking it up can take a minute.
          </p>
        )}
        <p className="home__version">
          <a href={toHash({ view: "changelog" })}>Version {VERSION} · What&apos;s new</a>
          {" · "}
          <a href={privacyUrl()}>Privacy</a>
          {hasPrivacyChoices() && (
            <>
              {" · "}
              {/* The consent message of the ads, to change what was chosen in it */}
              <button
                type="button"
                className="link"
                onClick={() => {
                  setChoicesBlocked(false);
                  void showPrivacyChoices().then((opened) => setChoicesBlocked(!opened));
                }}
              >
                Privacy choices
              </button>
            </>
          )}
        </p>
        {choicesBlocked && (
          <p className="note" role="status">
            The privacy choices could not be opened: the message where they are chosen is not shown on this page, or
            this browser blocks the script of the ads that brings it. Nothing has been stored for ads without a choice.
          </p>
        )}
        {/* The emblems of the two teams, as pictures only: at the edges of a wide page, at its foot on a phone */}
        <div className="home__emblems" aria-hidden="true">
          <FineEmblem team={0} className="home__emblem" />
          <FineEmblem team={1} className="home__emblem" />
        </div>
      </section>
    </>
  );
}
