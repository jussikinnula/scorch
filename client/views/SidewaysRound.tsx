import React, { useEffect, useRef, useState } from "react";

import FullScreenButton from "../components/FullScreenButton";
import LeaveButton from "../components/LeaveButton";
import SayControl from "../components/SayControl";
import SoundControls from "../components/SoundControls";
import { chooseLayout, isTrying, LAYOUTS } from "../sidewaysTrial";
import "./sideways.css";

interface Props {
  /** Which of the layouts of the trial. */
  layout: number;
  solo: boolean;
  inert: boolean;
  /** Whether the player has something to do now: the panel turns to the page of the shot when it begins. */
  acting: boolean;
  status: React.ReactNode;
  turn: React.ReactNode;
  power: React.ReactNode;
  angle: React.ReactNode;
  weapon: React.ReactNode;
  guidance: React.ReactNode;
  contact: React.ReactNode;
  gear: React.ReactNode;
  move: React.ReactNode;
  fire: React.ReactNode;
  field: React.ReactNode;
  /** The System menu, with what is given after the rest of its list. */
  menu: (children?: React.ReactNode) => React.ReactNode;
  onLeave: () => void;
  onSay: (text: string) => boolean;
}

/** Say behind a button, where there is no room to write: it opens over the field. */
function SayButton({ onSay }: { onSay: (text: string) => boolean }) {
  const [open, setOpen] = useState(false);
  const plate = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) plate.current?.querySelector("input")?.focus({ preventScroll: true });
  }, [open]);
  return (
    <>
      <button type="button" className="button button--small" onClick={() => setOpen(true)}>
        Say
      </button>
      {open && (
        <div className="ask sideways__say" onClick={() => setOpen(false)}>
          <div
            ref={plate}
            className="ask__plate"
            role="dialog"
            aria-modal="true"
            aria-label="Say something"
            onClick={(event) => event.stopPropagation()}
          >
            <SayControl
              onSay={(text) => {
                const sent = onSay(text);
                if (sent) setOpen(false);
                return sent;
              }}
            />
          </div>
        </div>
      )}
    </>
  );
}

/** The small keys on the field that change the layout in a round, for a device that has opened the page of the trial. */
export function SidewaysSwitch({ layout }: { layout: number }) {
  if (!isTrying()) return null;
  return (
    <div className="sideways__switch" role="group" aria-label="The layouts of the trial">
      {LAYOUTS.map((one, index) => (
        <button key={one.name} type="button" aria-pressed={index === layout} onClick={() => chooseLayout(index)}>
          {index}
        </button>
      ))}
    </div>
  );
}

/** A round on a phone held sideways in one of the layouts of the trial (issue 325). */
export default function SidewaysRound({ layout, solo, inert, acting, ...part }: Props) {
  const [more, setMore] = useState(false);
  useEffect(() => {
    if (acting) setMore(false);
  }, [acting]);

  const field = <div className="sideways__field">{part.field}</div>;
  const menu = part.menu(
    <>
      <FullScreenButton labelled />
      <LeaveButton onLeave={part.onLeave} />
    </>
  );
  const say = <SayButton onSay={part.onSay} />;
  const className = `controller online sideways sideways--${layout}${solo ? " online--solo" : ""}`;

  if (layout === 1) {
    return (
      <section className={className}>
        {field}
        <div className="bar">
          {part.status}
          {part.turn}
          {!more ? (
            <div className="bar__aim" inert={inert}>
              {part.power}
              {part.angle}
              {part.weapon}
              {part.fire}
            </div>
          ) : (
            <>
              <div className="bar__aim" inert={inert}>
                {part.move}
                {part.guidance}
                <div className="sideways__pair">
                  {part.contact}
                  {part.gear}
                </div>
              </div>
              <div className="sideways__pair">
                {part.menu()}
                <LeaveButton compact onLeave={part.onLeave} />
                <FullScreenButton />
                {!solo && say}
              </div>
            </>
          )}
          <div className="sideways__tabs" role="group" aria-label="Page">
            {["Aim", "More"].map((name, index) => (
              <button
                key={name}
                type="button"
                className={`button button--small${more === (index === 1) ? " button--chosen" : ""}`}
                aria-pressed={more === (index === 1)}
                onClick={() => setMore(index === 1)}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (layout === 2) {
    return (
      <section className={className}>
        <div className="bar sideways__left">
          <div className="bar__aim" inert={inert}>
            {part.angle}
            {part.move}
            {part.guidance}
            {part.gear}
          </div>
          <div className="sideways__pair sideways__last">
            {menu}
            {solo ? <LeaveButton compact onLeave={part.onLeave} /> : say}
          </div>
        </div>
        {field}
        <div className="bar sideways__right">
          {part.status}
          {part.turn}
          <div className="bar__aim" inert={inert}>
            {part.weapon}
            {part.contact}
            {part.power}
            {part.fire}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className={className}>
      {field}
      <div className="bar sideways__column">
        {part.turn}
        {part.status}
        <div className="bar__aim" inert={inert}>
          {part.move}
          {part.guidance}
          <div className="sideways__pair sideways__own">
            {part.contact}
            {part.gear}
          </div>
        </div>
        <div className="sideways__pair sideways__last sideways__tools">
          {menu}
          {solo ? <LeaveButton compact onLeave={part.onLeave} /> : say}
          <span className="sideways__wide">
            {!solo && <LeaveButton compact onLeave={part.onLeave} />}
            <FullScreenButton />
            <SoundControls compact />
          </span>
        </div>
      </div>
      <div className="bar sideways__row">
        <div className="bar__aim" inert={inert}>
          {part.angle}
          {part.power}
          {part.weapon}
          {part.fire}
        </div>
      </div>
    </section>
  );
}
