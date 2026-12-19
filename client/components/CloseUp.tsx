import React, { useEffect, useRef, useState } from "react";

import { FieldPoint, FieldState } from "../../shared/protocol";
import { TANK_HEIGHT } from "../../shared/sim/field";
import Field, { Action, CloseUp as CloseUpView, FieldPart, placeShots } from "./Field";
import { CloseUpStyle } from "./closeUpTrial";

/**
 * How large a pixel of the field is in the close-up, in pixels of the page: a tank of 28 pixels of the field is 40
 * wide, as issue 379 asks (35 to 45). Our own value. On the field of a phone held upright it is 9.
 */
export const CLOSE_UP_SCALE = 10 / 7;

/** The close-up is shown only where it has at least this much height, in pixels of the page. Our own value. */
export const CLOSE_UP_LEAST = 100;

/** How long the close-up stays where a shot was last seen before it goes back, in milliseconds. Our own value. */
export const SHOT_HOLD = 1500;

/** How quickly the close-up glides to a new place, in milliseconds: the time it takes to go about two thirds of the way. */
const GLIDE = 90;

/** What the close-up shows now. */
export type Subject = "finger" | "shot" | "tank" | "none";

/**
 * What the close-up shows and where: the place under a finger on the field, else a shot in the air (and where it was
 * last seen, for a while after), if the close-up follows shots, else the own tank. While a shot flies a close-up that
 * goes away shows nothing.
 */
export function subjectOf(
  style: Pick<CloseUpStyle, "flight">,
  finger: FieldPoint | null,
  shot: FieldPoint | null,
  tank: FieldPoint | null
): { subject: Subject; at: FieldPoint | null } {
  if (finger) return { subject: "finger", at: finger };
  if (shot && style.flight === "follow") return { subject: "shot", at: shot };
  if (shot && style.flight === "away") return { subject: "none", at: null };
  return tank ? { subject: "tank", at: tank } : { subject: "none", at: null };
}

/**
 * The shot a close-up follows: the first of those in the air, and when none is, where the last one was seen, for
 * SHOT_HOLD, so that where it lands is seen. Not if it left the field: then there is nothing to see there.
 */
export function shotFollowed(
  last: { at: FieldPoint; seen: number } | null,
  flying: readonly FieldPoint[],
  now: number,
  field: { width: number; height: number }
): { at: FieldPoint; seen: number } | null {
  if (flying.length > 0) return { at: { x: flying[0].x, y: flying[0].y }, seen: now };
  if (!last || now - last.seen > SHOT_HOLD) return null;
  const { x, y } = last.at;
  return x >= 0 && x <= field.width && y >= 0 && y <= field.height ? last : null;
}

/** The point of a tank that the close-up has in the middle: the top of its box, where its barrel turns. */
const tankPoint = (tank: { x: number; y: number }) => ({ x: tank.x, y: tank.y - TANK_HEIGHT });

interface Props {
  field: FieldState;
  players: React.ComponentProps<typeof Field>["players"];
  action?: Action;
  turn?: number | null;
  walls?: React.ComponentProps<typeof Field>["walls"];
  teams?: boolean;
  mark?: FieldPoint | null;
  /** The tank of the player, which the close-up shows when nothing else. */
  self: number | null;
  /** The place of the field under a finger, kept up to date by the field. */
  finger: React.RefObject<FieldPoint | null>;
  /** Kept up to date with the part of the field that the close-up shows. */
  seen: React.RefObject<FieldPart | null>;
  style: CloseUpStyle;
}

/**
 * The close-up of a tall phone held upright (issues 379 and 380): the own tank larger, drawn as the field draws it,
 * in the room that the controls leave under the field. Shown only where there is room for it (CLOSE_UP_LEAST).
 */
export default function CloseUp({
  field,
  players,
  action,
  turn,
  walls,
  teams,
  mark,
  self,
  finger,
  seen,
  style
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [roomy, setRoomy] = useState(false);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => setRoomy(element.clientHeight >= CLOSE_UP_LEAST && element.clientWidth > 0);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // What is followed is read in each frame, from the latest of these
  const latest = useRef({ field, action, self, style, turn });
  latest.current = { field, action, self, style, turn };
  // Where the close-up is, what it shows, when it was last asked, and since when it shows that
  const camera = useRef<{ at: FieldPoint; subject: Subject; time: number; since: number } | null>(null);
  const lastShot = useRef<{ at: FieldPoint; seen: number } | null>(null);
  const [shown, setShown] = useState<Subject>("tank");

  const view = useRef<CloseUpView>({
    scale: CLOSE_UP_SCALE,
    seen: (part) => (seen.current = part),
    at: () => {
      const { field, action, self, style, turn } = latest.current;
      const now = performance.now();
      const flying = action ? placeShots(action, now) : [];
      lastShot.current = shotFollowed(lastShot.current, flying, now, field);
      const own = field.tanks.find((tank) => tank.id === self) ?? field.tanks.find((tank) => tank.id === turn);
      const target = subjectOf(style, finger.current, lastShot.current?.at ?? null, own ? tankPoint(own) : null);
      if (target.subject !== camera.current?.subject) setShown(target.subject);
      if (!target.at) return camera.current?.at ?? null;
      const was = camera.current;
      const since = !was || was.subject !== target.subject ? now : was.since;
      // A finger and a shot are followed as they move; to one of them from another, and back to the tank, it glides
      let at = target.at;
      if (was && now - since < GLIDE * 5) {
        const share = 1 - Math.exp(-Math.max(0, now - was.time) / GLIDE);
        at = { x: was.at.x + (target.at.x - was.at.x) * share, y: was.at.y + (target.at.y - was.at.y) * share };
      }
      camera.current = { at, subject: target.subject, time: now, since };
      return at;
    }
  });
  view.current.line = style.line && self !== null ? self : undefined;

  return (
    <div ref={box} className={`close-up${shown === "none" ? " close-up--away" : ""}`}>
      {roomy ? (
        <Field
          boxed
          field={field}
          players={players}
          action={action}
          walls={walls}
          teams={teams}
          mark={mark}
          closeUp={view.current}
        />
      ) : (
        <Unseen seen={seen} />
      )}
    </div>
  );
}

/** Where the close-up has no room, nothing is framed on the field. */
function Unseen({ seen }: { seen: React.RefObject<FieldPart | null> }) {
  useEffect(() => {
    seen.current = null;
  }, [seen]);
  return null;
}
