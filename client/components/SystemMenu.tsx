import React, { useEffect, useRef, useState } from "react";

import { MenuIcon } from "./Icons";

/** What the menu can be opened at: its list, or one of the questions it asks before it does something. */
export type MenuStep = "menu" | "retreat" | "massKill";

interface Props {
  /** Wipes the traces off the field of this device. Without it there is no such button. */
  onClear?: () => void;
  /** Retreats from the round. Without it there is no such button; `canRetreat` tells whether it can be done now. */
  onRetreat?: () => void;
  canRetreat?: boolean;
  /** Ends the round with a Mass Kill: only the host has it. */
  onMassKill?: () => void;
  /** Only a picture on the button, for the bar of a round. */
  compact?: boolean;
  className?: string;
  /** Set to what opens the menu, for the keys that open it (F1 and R of the original). */
  opener?: React.MutableRefObject<((step: MenuStep) => void) | null>;
}

const QUESTIONS: Record<Exclude<MenuStep, "menu">, { title: string; text: string; yes: string }> = {
  retreat: {
    title: "Retreat from the round?",
    text: "Your tank leaves the round and blows up behind you. Nobody gets points for it, and it costs you nothing.",
    yes: "Retreat"
  },
  massKill: {
    title: "Mass kill?",
    text: "Every tank that is left is destroyed, and they share what the winner of the round would have got. Nobody wins the round.",
    yes: "Kill them all"
  }
};

/**
 * The System Menu of the original, as far as SCORCH has it: Clear Screen, which wipes the traces off the field,
 * retreating from the round, and for the host Mass Kill. What cannot be undone is asked first.
 */
export default function SystemMenu({
  onClear,
  onRetreat,
  canRetreat = false,
  onMassKill,
  compact = false,
  className,
  opener
}: Props) {
  const [step, setStep] = useState<MenuStep | null>(null);
  const safe = useRef<HTMLButtonElement>(null);
  const close = () => setStep(null);

  useEffect(() => {
    if (!opener) return;
    opener.current = (wanted) => {
      if (wanted === "retreat" && !(onRetreat && canRetreat)) return;
      if (wanted === "massKill" && !onMassKill) return;
      setStep(wanted);
    };
    return () => {
      opener.current = null;
    };
  }, [opener, onRetreat, canRetreat, onMassKill]);

  // While the menu is open the keys of the game do nothing, and Escape closes it
  useEffect(() => {
    if (step === null) return;
    safe.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      event.stopPropagation();
      if (event.key === "Escape") setStep(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [step]);

  const act = (action: (() => void) | undefined) => {
    action?.();
    close();
  };
  const question = step !== null && step !== "menu" ? QUESTIONS[step] : null;

  return (
    <>
      {compact ? (
        <button
          type="button"
          className={`button button--icon${className ? ` ${className}` : ""}`}
          aria-label="System menu"
          data-tip="System menu (F1)"
          onClick={() => setStep("menu")}
        >
          <MenuIcon />
        </button>
      ) : (
        <button
          type="button"
          className={`button button--pictured${className ? ` ${className}` : ""}`}
          onClick={() => setStep("menu")}
        >
          <MenuIcon />
          Menu
        </button>
      )}
      {step === "menu" && (
        <div className="ask" onClick={close}>
          <div
            className="ask__plate"
            role="dialog"
            aria-modal="true"
            aria-labelledby="system-menu-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="system-menu-title">System menu</h2>
            <div className="gear__list">
              {onClear && (
                <button type="button" className="button" onClick={() => act(onClear)}>
                  Clear the traces
                </button>
              )}
              {onRetreat && (
                <button type="button" className="button" onClick={() => setStep("retreat")} disabled={!canRetreat}>
                  Retreat from the round
                </button>
              )}
              {onMassKill && (
                <button type="button" className="button" onClick={() => setStep("massKill")}>
                  Mass kill
                </button>
              )}
            </div>
            <div className="ask__answers">
              <button type="button" className="button" ref={safe} onClick={close}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {question && (
        <div className="ask" onClick={close}>
          <div
            className="ask__plate"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="system-menu-question"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="system-menu-question">{question.title}</h2>
            <p>{question.text}</p>
            <div className="ask__answers">
              <button type="button" className="button" ref={safe} onClick={close}>
                Cancel
              </button>
              <button
                type="button"
                className="button button--primary"
                onClick={() => act(step === "retreat" ? onRetreat : onMassKill)}
              >
                {question.yes}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
