import React, { FormEvent, useRef, useState } from "react";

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
import { useMenuKeys } from "../hooks/useMenuKeys";
import { HOME_LAYOUTS, homeLayout, HomeLayout, homeMenu, MenuEntry } from "./homeMenu";

interface Props {
  api: Api;
}

/** One entry of the menu: a link to a page, or a button where something is done first. */
function Entry({ entry, layout }: { entry: MenuEntry; layout: HomeLayout }) {
  // On the plate (layout "plate") the entries are rows of the plate, not buttons on it
  const kind = layout === "plate" ? "home__row" : `button${entry.primary ? " button--primary" : ""}`;
  const look = `${kind} home__entry${entry.primary ? " home__entry--primary" : ""}`;
  // In the big choices on top (layout "ways") the text of a way to play is under its button, as it always was
  const inside = layout !== "ways" || !entry.primary;
  // The name of an entry is its label: its line and Soon are told as its description, so that it is found by its name
  const textId = inside && entry.text ? `home-${entry.key}-text` : undefined;
  const soonId = entry.soon ? `home-${entry.key}-soon` : undefined;
  const named = {
    "aria-label": entry.label,
    "aria-describedby": [textId, soonId].filter(Boolean).join(" ") || undefined,
    "data-menu-entry": true
  };
  const content = (
    <>
      <span className="home__label">{entry.label}</span>
      {textId && (
        <span id={textId} className="home__text">
          {entry.text}
        </span>
      )}
      {soonId && (
        <span id={soonId} className="home__soon">
          Soon
        </span>
      )}
    </>
  );
  if (entry.href && !entry.soon)
    return (
      <a className={look} href={entry.href} {...named}>
        {content}
      </a>
    );
  return (
    <button type="button" className={look} onClick={entry.onClick} disabled={entry.soon || entry.disabled} {...named}>
      {content}
    </button>
  );
}

/**
 * The front page: the name of the game, and under it its menu, one entry under another (issue 427): the ways to play,
 * Learn to play, the weapons, the settings of this device and what is new. A keyboard or the remote of a TV goes
 * through it with the arrows.
 */
export default function Home({ api }: Props) {
  // The games this device can return to, e.g. after its page was closed by accident
  const [player] = useState(loadLastPlayer);
  const [host] = useState(loadLastHost);
  // A hotseat game is set up first: its room and QR code are made when it is opened to the players
  const create = () => navigate({ view: "hotseat" });
  const [layout] = useState(() => homeLayout(window.location.search));
  const { play, more } = homeMenu({ connected: api.connected, create });
  const menu = useRef<HTMLElement>(null);
  useMenuKeys(menu);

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
        <nav ref={menu} className={`home__menu home__menu--${layout}`} aria-label="Menu">
          {layout === "ways" ? (
            <div className="home__ways">
              {play.map((entry) => (
                <div key={entry.key} className="home__way">
                  <Entry entry={entry} layout={layout} />
                  <p>{entry.text}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="home__group home__group--play">
              {play.map((entry) => (
                <Entry key={entry.key} entry={entry} layout={layout} />
              ))}
            </div>
          )}
          <div className="home__group home__group--more">
            {more.map((entry) => (
              <Entry key={entry.key} entry={entry} layout={layout} />
            ))}
          </div>
        </nav>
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
          <a href={toHash({ view: "changelog" })}>Version {VERSION}</a>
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
        {/* Only while the layouts of the menu are tried (issue 427): goes before the merge */}
        <p className="home__trial">
          Menu layout:{" "}
          {HOME_LAYOUTS.map(({ key, name }) => (
            <a key={key} href={`?menu=${key}#/`} aria-current={key === layout ? "true" : undefined}>
              {name}
            </a>
          ))}
        </p>
        {/* The emblems of the two teams, as pictures only: at the edges of a wide page, at its foot on a phone */}
        <div className="home__emblems" aria-hidden="true">
          <FineEmblem team={0} className="home__emblem" />
          <FineEmblem team={1} className="home__emblem" />
        </div>
      </section>
    </>
  );
}
