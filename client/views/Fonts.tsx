import React, { useEffect, useLayoutEffect, useRef, useState } from "react";

import { defaultSettings, RoomSettings } from "../../shared/protocol";
import { playerColor } from "../colors";
import AimBar from "../components/AimBar";
import AimControl from "../components/AimControl";
import FireControl from "../components/FireControl";
import LobbySettings from "../components/LobbySettings";
import Shop from "../components/Shop";
import WeaponControl from "../components/WeaponControl";
import {
  choiceToId,
  CURRENT_FONT,
  DEFAULT_CHOICE,
  DIGIT_FONTS,
  FONT_CANDIDATES,
  FontChoice,
  fontFaces,
  fontFamily,
  parseChoice
} from "../fontCandidates";
import { toHash } from "../routes";
import "./fonts.css";

/** The address of each font file of the candidates, by its name without the ending. */
const FONT_URLS: Record<string, string> = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>("../assets/fonts/candidates/*.woff2", { eager: true, query: "?url", import: "default" })
  ).map(([path, url]) => [path.replace(/^.*\/|\.woff2$/g, ""), url])
);

/** The longest name a player can have, in letters that are wide in most fonts. */
const LONG_NAME = "Suoermanaatti MW";

/** What the player of the samples has in the shop and in the round. */
const COUNTS: Record<string, number> = { "baby-missile": 99, missile: 10, "heavy-sandhog": 4, "funky-bomb": 2 };

/**
 * Lays a font over the whole page, as the game would have it: the font of the root, from which everything
 * inherits. Taken away again when the page is left.
 */
function useFont(choice: FontChoice | null) {
  const id = choice && choiceToId(choice);
  useLayoutEffect(() => {
    if (!choice) return;
    const faces = document.createElement("style");
    faces.textContent = fontFaces(choice, FONT_URLS);
    document.head.append(faces);
    const root = document.documentElement;
    root.style.fontFamily = fontFamily(choice);
    // Without smoothing where the browser can do that: Safari and Chrome on a Mac
    root.style.setProperty("-webkit-font-smoothing", choice.crisp ? "none" : "auto");
    root.style.setProperty("font-smooth", choice.crisp ? "never" : "auto");
    root.dataset.font = id ?? "";
    return () => {
      faces.remove();
      root.style.removeProperty("font-family");
      root.style.removeProperty("-webkit-font-smoothing");
      root.style.removeProperty("font-smooth");
      delete root.dataset.font;
    };
    // The id tells all of the choice
  }, [id]);
}

/** Whether the window is wide enough for a frame as wide as a phone beside one as wide as a desktop. */
function useWide() {
  const query = "(min-width: 900px)";
  const [wide, setWide] = useState(() => typeof window.matchMedia === "function" && window.matchMedia(query).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(query);
    const update = () => setWide(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return wide;
}

/** The bar of a round as on a phone or a desktop of an online game, with the real controls in it. */
function RoundBar({ mine }: { mine: boolean }) {
  const [aim, setAim] = useState({ angle: 135, power: 1000 });
  const [weapon, setWeapon] = useState("heavy-sandhog");
  return (
    <div className="bar">
      <div className="bar__status">
        <h2 className="bar__name" style={{ color: playerColor(mine ? 0 : 3) }}>
          {mine ? LONG_NAME : "Spot"}
        </h2>
        <p className="bar__max">Max: {mine ? 1000 : 870}</p>
      </div>
      <div className="bar__aim">
        <AimBar
          angle={aim.angle}
          power={mine ? aim.power : 385}
          maxPower={1000}
          onChange={(change) => setAim((now) => ({ ...now, ...change }))}
        />
        <WeaponControl selected={mine ? weapon : "baby-missile"} counts={COUNTS} onSelect={setWeapon} />
        <FireControl reloadedAt={0} reloadTime={0} waiting={mine ? undefined : "Wait"} onFire={() => {}} />
      </div>
      <p className={`bar__turn${mine ? " bar__turn--mine" : ""}`} role="status" aria-label="Turn">
        {mine ? "Your turn · 25" : `${LONG_NAME} is aiming`}
      </p>
    </div>
  );
}

/**
 * Real pieces of the game, one under another, in whatever font the page has: the front page's ways to play, a
 * tab of the settings, the shop, the bar of a round, the number readouts, the banners and the small notes.
 */
export function FontSheet() {
  const [settings, setSettings] = useState<RoomSettings>(defaultSettings);
  const wanted = useRef(settings);
  const change = (changed: Partial<RoomSettings>) => {
    wanted.current = { ...wanted.current, ...changed };
    setSettings(wanted.current);
  };
  const [counts, setCounts] = useState(COUNTS);
  const [aim, setAim] = useState({ angle: 62, power: 745 });
  const buy = (id: string, by: number) => setCounts((now) => ({ ...now, [id]: Math.max(0, (now[id] ?? 0) + by) }));

  return (
    <div className="fonts__sheet">
      <h3 className="fonts__label">The front page</h3>
      <section className="view home fonts__piece">
        <p className="home__title">Scorch</p>
        <div className="home__ways">
          <div className="home__way">
            <button className="button button--primary">Single player</button>
            <p>Play against computer-controlled tanks on this device.</p>
          </div>
          <div className="home__way">
            <button className="button button--primary">Start a hotseat game</button>
            <p>One big screen for everyone, with phones as the controllers.</p>
          </div>
          <div className="home__way">
            <button className="button button--primary">Play online</button>
            <p>Everyone on a device of their own.</p>
          </div>
        </div>
        <p className="home__version">
          <a href={toHash({ view: "fonts" })}>Version 0.69.2 · What&apos;s new</a>
          {" · "}
          <a href={toHash({ view: "fonts" })}>Privacy</a>
        </p>
      </section>

      <h3 className="fonts__label">The settings of a new game</h3>
      <section className="view lobby fonts__piece">
        <h2>New online game</h2>
        <div className="home__online">
          <div className="setup__choices">
            <label htmlFor="fonts-name">Your name</label>
            <input id="fonts-name" defaultValue={LONG_NAME} />
          </div>
          <div className="screen__controls">
            <LobbySettings
              settings={settings}
              players={1}
              current={() => wanted.current}
              change={change}
              game={
                // The menus of the computer players, as in single player
                <div className="solo__kinds" role="group" aria-label="Computer opponents">
                  {["Poolshark", "Cyborg"].map((kind, index) => (
                    <label key={kind} className="solo__kind">
                      <span>Computer {index + 1}</span>
                      <select className="weapon__select" defaultValue={kind}>
                        {["Moron", "Shooter", "Poolshark", "Tosser", "Chooser", "Spoiler", "Cyborg", "Unknown"].map(
                          (name) => (
                            <option key={name}>{name}</option>
                          )
                        )}
                      </select>
                    </label>
                  ))}
                </div>
              }
            />
          </div>
          <div className="setup__start">
            <p className="note">
              The settings cannot be changed after the game has been created: the others choose it by them.
            </p>
            <button className="button button--primary">Start an online game</button>
          </div>
        </div>
      </section>

      <h3 className="fonts__label">The shop</h3>
      <section className="view controller fonts__piece">
        <p className="controller__status" role="status">
          The shop is open before round 4.
        </p>
        <Shop
          money={1234567}
          counts={counts}
          ready={false}
          time={48}
          armsLevel={4}
          roundsLeft={7}
          interest={0.05}
          earned={12345}
          onBuy={(id) => buy(id, 1)}
          onSell={(id) => buy(id, -1)}
          onReady={() => {}}
        />
      </section>

      <h3 className="fonts__label">The bar of a round: your turn, and another&apos;s</h3>
      <section className="controller online fonts__round">
        <RoundBar mine />
        <div className="online__field fonts__field">
          <p className="online__notice" role="status">
            Tracers are off
          </p>
        </div>
      </section>
      <section className="controller online fonts__round">
        <RoundBar mine={false} />
      </section>

      <h3 className="fonts__label">The number readouts of a hotseat phone</h3>
      <section className="view controller controller--playing fonts__piece">
        <div className="controller__top">
          <h2 className="controller__name">
            <span className="players__color" style={{ background: playerColor(0) }} />
            {LONG_NAME}
          </h2>
          <p className="controller__wind" aria-label="Wind">
            Wind: 18 ▶
          </p>
        </div>
        <p className="controller__turn controller__turn--mine" role="status">
          Your turn · 25
        </p>
        <p className="controller__energy" aria-label="Energy">
          <span style={{ width: "87%", background: "#2f8f5b" }} />
          87
        </p>
        <AimControl
          angle={aim.angle}
          power={aim.power}
          maxPower={870}
          color={playerColor(0)}
          onChange={(changed) => setAim((now) => ({ ...now, ...changed }))}
        />
        <p className="fonts__figures" aria-label="Figures">
          <span>$1,111,111</span>
          <span>$8,888,888</span>
          <span>0:11</span>
          <span>0:48</span>
          <span>1000</span>
          <span>7777</span>
        </p>
        <p className="note">
          Each pair above is as wide as the other when the figures are tabular: then a number does not jump as it
          changes.
        </p>
      </section>

      <h3 className="fonts__label">The banners</h3>
      <div className="fonts__stage">
        <p className="game__turn" role="status">
          {LONG_NAME}
          <span>25</span>
        </p>
      </div>
      <div className="fonts__stage">
        <p className="game__notice" role="status">
          Connection lost. Reconnecting…
        </p>
      </div>
      <p className="app__mismatch" role="alert">
        The game has been updated. Reload the page to continue. <button className="button button--small">Reload</button>
      </p>

      <h3 className="fonts__label">Small notes, letters and symbols</h3>
      <section className="view fonts__piece">
        <p className="note">Connecting to the server… If it has been asleep, waking it up can take a minute.</p>
        <p className="note">This game is private and can be joined with its invitation link.</p>
        <p className="note">ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789</p>
        <p className="note">Ääkkönen Öljy Ångström é ü ñ ß × · – … ° − ← → ▲ ▼ ◀ ▶ ∞ $ % / : ; ! ?</p>
        <p className="note">Il1 O0 S5 B8 rn m: the letters and figures that are easy to take for each other.</p>
      </section>
    </div>
  );
}

interface Props {
  /** The font and the rest of a sample, as in the address (choiceToId). Without it the page is the comparison. */
  sample?: string;
}

/**
 * The comparison of fonts for the texts of the game (issue 218). The font is chosen at the top, and real pieces
 * of the game are shown in it: in a frame as wide as a phone beside one as wide as a desktop, so that each has
 * the layout of its width. On a phone the pieces are on the page itself. Not linked from anywhere: it is for
 * choosing the font.
 */
export default function Fonts({ sample }: Props) {
  const [choice, setChoice] = useState<FontChoice>(DEFAULT_CHOICE);
  const wide = useWide();
  const alone = sample !== undefined;
  // In a frame the font is that of the address. On a narrow page the pieces are on the page, in the chosen font
  useFont(alone ? parseChoice(sample) : wide ? null : choice);
  if (alone) return <FontSheet />;

  const font = FONT_CANDIDATES.find((each) => each.id === choice.font) ?? FONT_CANDIDATES[0];
  const id = choiceToId(choice);
  const address = `${window.location.pathname}${window.location.search}${toHash({ view: "fonts", sample: id })}`;
  const set = (changed: Partial<FontChoice>) => setChoice((now) => ({ ...now, ...changed }));

  return (
    <section className="view fonts">
      <h2>Fonts</h2>
      <p className="note">
        Candidates for the texts of the game, beside IBM VGA 8x16, which it has now. Nothing in the game has changed:
        the font is laid over the samples below only.
      </p>
      <div className="fonts__controls">
        <div className="stepper stepper--wrap" role="group" aria-label="Font">
          <span>Font</span>
          {FONT_CANDIDATES.map((each) => (
            <button
              key={each.id}
              type="button"
              className={`button button--small${each.id === choice.font ? " button--chosen" : ""}`}
              aria-pressed={each.id === choice.font}
              onClick={() => set({ font: each.id, medium: choice.medium && each.medium !== undefined })}
            >
              {each.name}
            </button>
          ))}
        </div>
        <div className="stepper" role="group" aria-label="Weight">
          <span>Weight</span>
          {[false, true].map((medium) => (
            <button
              key={String(medium)}
              type="button"
              className={`button button--small${choice.medium === medium ? " button--chosen" : ""}`}
              aria-pressed={choice.medium === medium}
              disabled={medium && font.medium === undefined}
              onClick={() => set({ medium })}
            >
              {medium ? `Medium${font.medium ? ` (${font.medium})` : ""}` : "Regular"}
            </button>
          ))}
        </div>
        <div className="stepper stepper--wrap" role="group" aria-label="Figures">
          <span>Figures</span>
          <button
            type="button"
            className={`button button--small${choice.digits === null ? " button--chosen" : ""}`}
            aria-pressed={choice.digits === null}
            onClick={() => set({ digits: null })}
          >
            Of the font
          </button>
          {DIGIT_FONTS.map((digits) => (
            <button
              key={digits.id}
              type="button"
              className={`button button--small${choice.digits === digits.id ? " button--chosen" : ""}`}
              aria-pressed={choice.digits === digits.id}
              onClick={() => set({ digits: digits.id })}
            >
              {digits.name}
            </button>
          ))}
        </div>
        <div className="stepper" role="group" aria-label="Smoothing">
          <span>Smoothing</span>
          {[false, true].map((crisp) => (
            <button
              key={String(crisp)}
              type="button"
              className={`button button--small${choice.crisp === crisp ? " button--chosen" : ""}`}
              aria-pressed={choice.crisp === crisp}
              onClick={() => set({ crisp })}
            >
              {crisp ? "Off" : "On"}
            </button>
          ))}
        </div>
      </div>
      <dl className="fonts__facts">
        <dt>{font.name}</dt>
        <dd>{font.kind}.</dd>
        <dt>Width</dt>
        <dd>
          {font.id === CURRENT_FONT ? "The measure of the others" : `${Math.round(font.width * 100)} % of IBM VGA`}
        </dd>
        <dt>Figures</dt>
        <dd>{font.figures}</dd>
        <dt>Files</dt>
        <dd>{font.size} kB</dd>
        <dt>At 12–15 px</dt>
        <dd>{font.small}</dd>
      </dl>
      <p className="note">
        Smoothing can be turned off only by Safari and Chrome on a Mac: elsewhere the switch changes nothing. The game
        smooths its text now.{" "}
        <a href={address} target="_blank" rel="noreferrer">
          Open the samples alone
        </a>
        , e.g. on a real phone.
      </p>
      {wide ? (
        <div className="fonts__frames">
          <figure className="fonts__frame fonts__frame--phone">
            <figcaption>A phone, 390 px</figcaption>
            <iframe title="The samples as wide as a phone" src={address} />
          </figure>
          <figure className="fonts__frame fonts__frame--desktop">
            <figcaption>A desktop, 1280 px</figcaption>
            <iframe title="The samples as wide as a desktop" src={address} />
          </figure>
        </div>
      ) : (
        <FontSheet />
      )}
    </section>
  );
}
