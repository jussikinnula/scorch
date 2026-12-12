import React, { useState } from "react";

import { defaultSettings, RoomSettings } from "../../shared/protocol";
import { WEAPONS } from "../../shared/weapons";
import { VERSION } from "../changelog";
import { playerColor } from "../colors";
import AimBar from "../components/AimBar";
import FireControl from "../components/FireControl";
import FullScreenButton from "../components/FullScreenButton";
import { EffectsIcon, MusicIcon } from "../components/Icons";
import LeaveButton from "../components/LeaveButton";
import LobbySettings from "../components/LobbySettings";
import Shop from "../components/Shop";
import SoundControls from "../components/SoundControls";
import WeaponControl from "../components/WeaponControl";
import SevenSegment from "../preview/SevenSegment";
import TornCorner from "../preview/TornCorner";
import { toHash, UiFrame } from "../routes";
import "../preview/preview.css";

/** The looks that are compared: the one the game has now, and two alternatives. */
type Look = "current" | "b" | "c";

const LOOKS: { id: Look; name: string; about: string }[] = [
  { id: "current", name: "Current", about: "As the game is now." },
  {
    id: "b",
    name: "B · Machined",
    about:
      "Brushed aluminium with soft bevels and screws, keys that sink when pressed, a dot-matrix LCD and round green LEDs. A chosen key is a dark lit window, as now."
  },
  {
    id: "c",
    name: "C · Field kit",
    about:
      "Heavier keys with a sheen across the brushing and worn edges, bolts, a glowing display with scan lines and amber bar LEDs. A chosen key stays metal and is latched down."
  }
];

/** In the trial the sparks come more often than they would in the game, so that they are seen without a long wait. */
const SPARKS_EVERY: [number, number] = [4000, 10000];

const nothing = () => {};

/** Throws sparks from every torn corner on the page at once. */
const sparkNow = () => {
  document.querySelectorAll(".torn__sparks").forEach((canvas) => canvas.dispatchEvent(new Event("ui-spark")));
};

interface PartProps {
  title: string;
  note?: React.ReactNode;
  /** What the part lies on: a plate, as on the pages, or the dark of the field, for what is laid over a game. */
  on?: "plate" | "field";
  children: (look: Look) => React.ReactNode;
}

/** One part of the interface in each look, side by side. */
function Part({ title, note, on = "plate", children }: PartProps) {
  return (
    <section className="ui__part">
      <h3>{title}</h3>
      {note && <p className="ui__note">{note}</p>}
      <div className="ui__looks">
        {LOOKS.map((look) => (
          <div key={look.id} className={`ui__look ui-${look.id}`}>
            <h4>{look.name}</h4>
            <div className={on === "plate" ? "view ui__cell" : "ui__cell ui__cell--field"}>{children(look.id)}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** A sample with what it shows written under it. */
function Sample({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <figure className="ui__sample">
      {children}
      <figcaption>{label}</figcaption>
    </figure>
  );
}

interface StatesProps {
  /** The classes of the variant, e.g. "button--primary". */
  kind?: string;
  /** Whether the button is one that can be chosen: a switch or one of several choices. */
  choice?: boolean;
  children: React.ReactNode;
}

/**
 * A button in each of its states. Pointing, the focus of the keyboard and pressing cannot be held still on a page,
 * so the classes ui-hover, ui-focus and ui-pressed show them: the styles of the trial give them the same look as
 * the real states.
 */
function ButtonStates({ kind = "", choice = false, children }: StatesProps) {
  const sample = (label: string, state: string, props: React.ButtonHTMLAttributes<HTMLButtonElement> = {}) => (
    <Sample label={label}>
      <button type="button" className={["button", kind, state].filter(Boolean).join(" ")} {...props}>
        {children}
      </button>
    </Sample>
  );
  return (
    <div className="ui__samples">
      {sample("Normal", "", choice ? { "aria-pressed": false } : {})}
      {sample("Hover", "ui-hover", choice ? { "aria-pressed": false } : {})}
      {sample("Focus", "ui-focus", choice ? { "aria-pressed": false } : {})}
      {sample("Pressed", "ui-pressed", choice ? { "aria-pressed": false } : {})}
      {choice && sample("Chosen", "button--chosen", { "aria-pressed": true })}
      {choice && sample("Chosen, focus", "button--chosen ui-focus", { "aria-pressed": true })}
      {sample("Disabled", "", { disabled: true })}
    </div>
  );
}

/** A number of a readout: as text in the current look, and in seven segments in the alternatives. */
function Digits({ look, value, label }: { look: Look; value: string; label?: string }) {
  return look === "current" ? <>{value}</> : <SevenSegment value={value} label={label} />;
}

/** A status lamp of the alternatives: unlit, lit, or pulsing when something waits for the player. */
function Led({ state }: { state: "off" | "on" | "waiting" }) {
  return <span className={`ui-led ui-led--${state}`} aria-hidden="true" />;
}

/** The bar of an online round, put together of its real parts, with nothing behind its buttons. */
function BarSample() {
  const [aim, setAim] = useState({ angle: 62, power: 640 });
  const [weapon, setWeapon] = useState(WEAPONS[0].id);
  return (
    <section className="controller online">
      <div className="bar">
        <div className="bar__status">
          <h2 className="bar__name" style={{ color: playerColor(0) }}>
            Spot
          </h2>
          <p className="bar__max">Max: 1000</p>
        </div>
        <div className="bar__aim">
          <AimBar
            angle={aim.angle}
            power={aim.power}
            maxPower={1000}
            onChange={(change) => setAim({ ...aim, ...change })}
          />
          <WeaponControl selected={weapon} counts={{ missile: 12, "baby-nuke": 3, mirv: 1 }} onSelect={setWeapon} />
          <FireControl reloadedAt={0} reloadTime={0} onFire={nothing} />
        </div>
        <p className="bar__turn bar__turn--mine" role="status" aria-label="Turn">
          Your turn · 0:24
        </p>
        <div className="bar__tools">
          <LeaveButton compact onLeave={nothing} />
          <FullScreenButton />
          <SoundControls compact />
        </div>
      </div>
      <div className="online__field ui__sky" />
    </section>
  );
}

/** A tab of the settings of a new game and the shop, put together of their real parts. */
function Panels({ torn }: { torn: boolean }) {
  const [settings, setSettings] = useState<RoomSettings>(defaultSettings);
  const [money, setMoney] = useState(125000);
  return (
    <>
      <section className="view lobby">
        <h2>New online game</h2>
        <form className="home__online" onSubmit={(event) => event.preventDefault()}>
          <div className="setup__choices">
            <label htmlFor="ui-name">Your name</label>
            <input id="ui-name" defaultValue="Spot" />
          </div>
          <div className="screen__controls">
            <LobbySettings
              settings={settings}
              players={1}
              current={() => settings}
              change={(changed) => setSettings((now) => ({ ...now, ...changed }))}
            />
          </div>
          <div className="setup__start">
            <p className="note">The settings cannot be changed after the game has been created.</p>
            <button className="button button--primary">Start an online game</button>
          </div>
        </form>
        {torn && <TornCorner every={SPARKS_EVERY} />}
      </section>
      <section className="view controller">
        <p className="controller__status" role="status">
          The shop is open before round 2.
        </p>
        <Shop
          money={money}
          counts={{ missile: 12, "baby-nuke": 3, parachute: 8 }}
          ready={false}
          time={45}
          armsLevel={settings.armsLevel}
          onBuy={() => setMoney((now) => Math.max(0, now - 5000))}
          onSell={() => setMoney((now) => now + 2500)}
          onReady={nothing}
        />
      </section>
    </>
  );
}

interface Props {
  /** One panel alone in one look, for the frames that are as wide as a phone. */
  frame?: UiFrame;
}

/**
 * The trial of the look of the user interface (issue 220): every part as it is now, in its states, beside two
 * alternatives, and three real panels put together of them. Nothing here changes the game: the alternatives are
 * styles under the classes ui-b and ui-c, which only this page has. Not linked from anywhere: it is for choosing.
 */
export default function UiPreview({ frame }: Props) {
  const [torn, setTorn] = useState(true);
  const [life, setLife] = useState(true);
  const [panelLook, setPanelLook] = useState<Look>("b");

  if (frame) {
    return (
      <section className={`ui ui--frame ui--life ui-${frame.slice("bar-".length)}`}>
        <BarSample />
      </section>
    );
  }

  return (
    <section className={`ui${life ? " ui--life" : ""}`}>
      <h2>The look of the interface</h2>
      <p className="ui__note">
        Every part of the interface as it is now, beside two alternatives (issue 220). The alternatives are only on this
        page: the game is as it was. Each part can be chosen by itself: say for example “buttons B, readouts C, LEDs B,
        torn corners yes”.
      </p>
      <ul className="ui__about">
        {LOOKS.map((look) => (
          <li key={look.id}>
            <strong>{look.name}</strong> {look.about}
          </li>
        ))}
      </ul>
      <div className="ui__switches" role="group" aria-label="What is shown">
        <button
          type="button"
          className={`button button--small${life ? " button--chosen" : ""}`}
          aria-pressed={life}
          onClick={() => setLife(!life)}
        >
          Life: flicker, pulses and sparks
        </button>
        <button
          type="button"
          className={`button button--small${torn ? " button--chosen" : ""}`}
          aria-pressed={torn}
          onClick={() => setTorn(!torn)}
        >
          Torn corners
        </button>
        <button type="button" className="button button--small" onClick={sparkNow} disabled={!torn || !life}>
          Spark now
        </button>
      </div>

      <Part
        title="Plates"
        note="The pages, the ask boxes and the result of a round are plates with something in each corner. Small plates (the bar, a notice) have nothing in their corners."
      >
        {(look) => (
          <>
            <h2>A plate</h2>
            <p>
              The text of a page, with <a href="#/ui">a link</a> in it.
            </p>
            <ul className="standings ui__rows">
              <li>A row of a list</li>
              <li>Another row, with a groove between</li>
              <li>The last row</li>
            </ul>
            <div className="online__rest">
              A small plate on it ({look === "current" ? "as now" : "the alternative"})
            </div>
          </>
        )}
      </Part>

      <Part
        title="Buttons"
        note="Pressed is the real :active state held still. The current look has no hover state of its own, and its focus ring is the one the browser draws."
      >
        {() => (
          <>
            <h5>.button</h5>
            <ButtonStates>Join</ButtonStates>
            <h5>.button--primary: brass, for what starts things</h5>
            <ButtonStates kind="button--primary">Start the game</ButtonStates>
            <h5>.button--small, as a choice</h5>
            <ButtonStates kind="button--small" choice>
              Concrete
            </ButtonStates>
            <h5>.button--small.button--pictured: a switch with its picture</h5>
            <ButtonStates kind="button--small button--pictured" choice>
              <MusicIcon off={false} />
              Music
            </ButtonStates>
            <h5>.button--small.button--icon: only a picture</h5>
            <ButtonStates kind="button--small button--icon" choice>
              <EffectsIcon off={false} />
            </ButtonStates>
            <h5>.button.fire</h5>
            <div className="ui__samples">
              <Sample label="Normal">
                <button type="button" className="button fire">
                  <span className="fire__label">Fire</span>
                </button>
              </Sample>
              <Sample label="Waiting">
                <button type="button" className="button fire" disabled>
                  <span className="fire__label">Wait for your turn</span>
                </button>
              </Sample>
            </div>
          </>
        )}
      </Part>

      <Part
        title="Readouts and fields"
        note="In the alternatives the numbers a player reads at a glance (money, angle, power, timers) are also shown in seven segments, with the unlit segments faintly behind. Text stays in the font of the game, on a display."
      >
        {(look) => (
          <>
            <h5>input and select</h5>
            <div className="ui__samples">
              <Sample label="Field">
                <input defaultValue="Spot" aria-label="A field" size={10} />
              </Sample>
              <Sample label="Focus">
                <input className="ui-focus" defaultValue="Spot" aria-label="A field with the focus" size={10} />
              </Sample>
              <Sample label="Empty">
                <input placeholder="Code" aria-label="An empty field" size={10} />
              </Sample>
              <Sample label="Disabled">
                <input defaultValue="Spot" aria-label="A disabled field" size={10} disabled />
              </Sample>
              <Sample label="Select">
                <select aria-label="A menu" defaultValue="random">
                  <option value="random">Random</option>
                  <option value="stars">Stars</option>
                </select>
              </Sample>
              <Sample label=".weapon__select">
                <select className="weapon__select" aria-label="A menu of the game" defaultValue="shooter">
                  <option value="shooter">Shooter</option>
                  <option value="cyborg">Cyborg</option>
                </select>
              </Sample>
            </div>
            <h5>.stepper output, .aim__value, .bar__value</h5>
            <div className="ui__samples">
              <Sample label="Stepper">
                <span className="stepper">
                  <output>10</output>
                </span>
              </Sample>
              <Sample label="Cash">
                <span className="stepper">
                  <output>$1,000,000</output>
                </span>
              </Sample>
              <Sample label=".aim__value">
                <output className="aim__value">62</output>
              </Sample>
              <Sample label=".bar__value">
                <span className="bar__value">
                  <small>Power</small>
                  <output>640</output>
                </span>
              </Sample>
              <Sample label=".bar__value">
                <span className="bar__value">
                  <small>Angle</small>
                  <output>62° →</output>
                </span>
              </Sample>
            </div>
            <h5>.shop__money, with the time left</h5>
            <p className="shop__money">
              $125,000<span>45</span>
            </p>
            {look !== "current" && (
              <>
                <h5>Seven segments</h5>
                <div className="ui__samples">
                  <Sample label="Money">
                    <span className="bar__value ui-seven">
                      <small>$</small>
                      <Digits look={look} value="1,000,000" label="$1,000,000" />
                    </span>
                  </Sample>
                  <Sample label="Power">
                    <span className="bar__value ui-seven">
                      <small>Power</small>
                      <Digits look={look} value=" 640" label="640" />
                    </span>
                  </Sample>
                  <Sample label="Angle">
                    <span className="bar__value ui-seven">
                      <small>Angle</small>
                      <span className="ui-seven__row">
                        <Digits look={look} value="62" />° →
                      </span>
                    </span>
                  </Sample>
                  <Sample label="Timer">
                    <span className="bar__value ui-seven">
                      <small>Time</small>
                      <Digits look={look} value="0:24" />
                    </span>
                  </Sample>
                  <Sample label="Wind">
                    <span className="bar__value ui-seven">
                      <small>Wind</small>
                      <Digits look={look} value="-12" />
                    </span>
                  </Sample>
                </div>
              </>
            )}
            <h5>.settings-summary</h5>
            <ul className="settings-summary">
              <li>10 rounds</li>
              <li>$25,000</li>
              <li>Concrete walls</li>
            </ul>
          </>
        )}
      </Part>

      <Part
        title="Tabs"
        note="Now the chosen tab is told by a lighter face and an amber strip. In the alternatives a lamp beside the name is lit, so the choice does not rest on colour alone."
      >
        {() => (
          <>
            <h5>.settings__tab</h5>
            <div className="settings__tabs">
              <button type="button" className="settings__tab settings__tab--chosen">
                Game
              </button>
              <button type="button" className="settings__tab">
                Economics
              </button>
              <button type="button" className="settings__tab ui-hover">
                Hover
              </button>
              <button type="button" className="settings__tab ui-focus">
                Focus
              </button>
            </div>
            <div className="shop__pages">The page of the chosen tab</div>
            <h5>.shop__tab</h5>
            <div className="shop">
              <div className="shop__tabs">
                <button type="button" className="shop__tab shop__tab--chosen">
                  Weapons
                </button>
                <button type="button" className="shop__tab">
                  Miscellaneous
                </button>
              </div>
              <div className="shop__pages">The page of the chosen tab</div>
            </div>
          </>
        )}
      </Part>

      <Part title="Steppers and choices">
        {() => (
          <>
            <div className="stepper">
              <span>Rounds</span>
              <button type="button" className="button button--small" aria-label="Fewer">
                −
              </button>
              <output>10</output>
              <button type="button" className="button button--small" aria-label="More">
                +
              </button>
            </div>
            <div className="stepper">
              <span>At its least</span>
              <button type="button" className="button button--small" aria-label="Fewer" disabled>
                −
              </button>
              <output>1</output>
              <button type="button" className="button button--small" aria-label="More">
                +
              </button>
            </div>
            <div className="stepper stepper--wrap" role="group" aria-label="Walls">
              <span>Walls</span>
              {["None", "Concrete", "Padded", "Rubber"].map((wall) => (
                <button
                  key={wall}
                  type="button"
                  className={`button button--small${wall === "Concrete" ? " button--chosen" : ""}`}
                  aria-pressed={wall === "Concrete"}
                >
                  {wall}
                </button>
              ))}
            </div>
            <div className="stepper" role="group" aria-label="Changing wind">
              <span>Changing wind</span>
              <button type="button" className="button button--small button--chosen" aria-pressed="true">
                Off
              </button>
              <button type="button" className="button button--small" aria-pressed="false">
                On
              </button>
            </div>
          </>
        )}
      </Part>

      <Part
        title="Lamps"
        note="The lamp of the connection, the lamp of the turn, and in the alternatives a status LED that pulses when something waits for the player. Now the connection is told by green or red alone; in the alternatives a lost connection is an unlit lamp with a red ring."
      >
        {(look) => (
          <>
            <div className="ui__samples">
              <Sample label="Connected">
                <span className="connection">
                  <span>{VERSION}</span>
                  <span className="connection__light connection__light--on" />
                </span>
              </Sample>
              <Sample label="No connection">
                <span className="connection">
                  <span>{VERSION}</span>
                  <span className="connection__light" />
                </span>
              </Sample>
              {look !== "current" && (
                <>
                  <Sample label="LED unlit">
                    <Led state="off" />
                  </Sample>
                  <Sample label="LED lit">
                    <Led state="on" />
                  </Sample>
                  <Sample label="LED waiting">
                    <Led state="waiting" />
                  </Sample>
                </>
              )}
            </div>
            <p className="controller__turn">Rex is aiming</p>
            <p className="controller__turn controller__turn--mine">Your turn · 0:24</p>
            <div className="ui__samples">
              <Sample label="Waits for the player">
                <button type="button" className="button button--primary ui-waiting">
                  {look !== "current" && <Led state="waiting" />}
                  Ready
                </button>
              </Sample>
              <Sample label="Done">
                <button type="button" className="button button--primary" disabled>
                  {look !== "current" && <Led state="off" />}
                  Waiting for the others…
                </button>
              </Sample>
            </div>
          </>
        )}
      </Part>

      <Part
        title="Banners and notices over the field"
        on="field"
        note="What is laid over a game: whose turn it is, a notice, the result of a round, an answer to a key, a destroyed tank, and the note of a server that is being updated."
      >
        {(look) => (
          <>
            <p className="game__turn" role="status">
              {look !== "current" && <Led state="waiting" />}
              Spot’s turn{" "}
              <span>
                <Digits look={look} value="0:24" />
              </span>
            </p>
            <p className="game__notice">Rex put up a Force Shield with Auto Defense.</p>
            <div className="game__result">
              Spot wins<span>Round 3 of 10</span>
            </div>
            <p className="online__notice">The traces were wiped.</p>
            <p className="online__eliminated">Your tank was destroyed. Fast-forwarding the rest of the round.</p>
            <p className="app__mismatch">The server is being updated. The game continues by itself in a moment.</p>
          </>
        )}
      </Part>

      <Part title="An ask box" on="field">
        {() => (
          <div className="ask__plate">
            <h2>Leave the game?</h2>
            <p>Your tank stays on the field without you, and you cannot come back to it.</p>
            <div className="ask__answers">
              <button type="button" className="button button--primary">
                Stay
              </button>
              <button type="button" className="button">
                Leave
              </button>
            </div>
          </div>
        )}
      </Part>

      <Part
        title="Torn corners"
        note="A corner where the plate is torn off, with the circuit and two cut wires under it, and sparks now and then. It is a part of its own: it goes with any of the looks. Here the sparks come every 4 to 10 seconds; in the game they would be rarer, and only on some plates."
      >
        {(look) => (
          <div className="ui__torn">
            <h2>A plate</h2>
            <p>The corner is torn in the bottom right. Nothing under it can be pressed, and it covers no text.</p>
            <p>{look === "current" ? "The plate of now." : "The plate of the alternative."}</p>
            {torn && <TornCorner every={SPARKS_EVERY} />}
          </div>
        )}
      </Part>

      <section className="ui__part">
        <h3>Real panels</h3>
        <p className="ui__note">
          The settings of a new game and the shop, put together of the real parts of the game. They work: the tabs
          change, the steppers step. Choose the look they are shown in.
        </p>
        <div className="ui__switches" role="group" aria-label="The look of the panels">
          {LOOKS.map((look) => (
            <button
              key={look.id}
              type="button"
              className={`button button--small${panelLook === look.id ? " button--chosen" : ""}`}
              aria-pressed={panelLook === look.id}
              onClick={() => setPanelLook(look.id)}
            >
              {look.name}
            </button>
          ))}
        </div>
        <div className={`ui__panels ui-${panelLook}`}>
          <Panels torn={torn} />
        </div>
      </section>

      <section className="ui__part">
        <h3>The bar of a round, as wide as a phone</h3>
        <p className="ui__note">
          Each frame is the page itself, 390 pixels wide, so that the bar is laid out as on a phone. The buttons work.
        </p>
        <div className="ui__frames">
          {LOOKS.map((look) => (
            <figure key={look.id} className="ui__frame">
              <figcaption>{look.name}</figcaption>
              <iframe
                title={`The bar of a round: ${look.name}`}
                src={toHash({ view: "ui", frame: `bar-${look.id}` })}
                width={390}
                height={300}
                loading="lazy"
              />
            </figure>
          ))}
        </div>
      </section>
    </section>
  );
}
