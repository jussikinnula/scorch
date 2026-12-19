import { PadPress } from "./gamepad";

/**
 * What a key of a game controller does on the page (issue 428). It goes first where a key of the keyboard goes, to the
 * element that has the focus, so that in a round it does what the key does (client/keys.ts), and an open list or menu
 * takes it as it takes the keyboard. What nothing takes, as nothing on a page does with the arrows, is done here as a
 * keyboard does it for itself: the arrows go from one control to the next, A presses the one that has the focus, as
 * the space bar does, and B goes back.
 */
export function pressKey(press: PadPress, doc: Document = document) {
  // The ring of the focus shows while a controller is used, as it does for the keyboard
  doc.documentElement.dataset.pad = "";
  const active = doc.activeElement;
  const target = active instanceof HTMLElement && active !== doc.documentElement ? active : doc.body;
  const view = doc.defaultView ?? window;
  const event = new view.KeyboardEvent("keydown", {
    key: press.key,
    shiftKey: press.shiftKey,
    repeat: press.repeat,
    bubbles: true,
    cancelable: true
  });
  target.dispatchEvent(event);
  if (event.defaultPrevented) return;
  const scope = scopeOf(doc);
  switch (press.key) {
    case "ArrowUp":
    case "ArrowDown":
    case "ArrowLeft":
    case "ArrowRight": {
      const direction = DIRECTIONS[press.key];
      if (direction.x !== 0 && changeValue(target, direction.x)) return;
      return move(doc, scope, target, direction);
    }
    case " ":
      if (press.repeat) return;
      if (target instanceof HTMLSelectElement) return void changeValue(target, 1, true);
      if (target !== doc.body && scope.contains(target) && target.matches(PRESSABLE)) target.click();
      return;
    case "Tab":
      return nextTab(doc, scope, target, press.shiftKey ? -1 : 1);
    case "Escape": {
      // A page with the way back goes back, where nothing is open over it
      if (press.repeat || scope !== doc.body) return;
      doc.querySelector<HTMLElement>(".view__back")?.click();
      return;
    }
  }
}

/** Where the focus can go: the dialog that is open over the page, or the page. */
function scopeOf(doc: Document): HTMLElement {
  const dialogs = doc.querySelectorAll<HTMLElement>('[aria-modal="true"]');
  return dialogs.length > 0 ? dialogs[dialogs.length - 1] : doc.body;
}

const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const PRESSABLE =
  'button, a[href], input[type="checkbox"], input[type="radio"], summary, [role="button"], [role="tab"]';

/** The controls in a scope that can have the focus, with where they are on the screen: not those that are not shown. */
function focusables(scope: HTMLElement) {
  return Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE))
    .filter((element) => element.getAttribute("aria-disabled") !== "true" && !element.closest("[hidden], [inert]"))
    .map((element) => ({ element, rect: element.getBoundingClientRect() }))
    .filter(({ rect }) => rect.width > 0 || rect.height > 0);
}

export interface Direction {
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
}

const DIRECTIONS: Record<string, Direction> = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 }
};

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Which of the boxes is the next one from a box in a direction, or -1 when there is none, as the remote of a TV goes:
 * the next row that way (or the next column), and in it the box nearest the line of the box, the first of the row when
 * they all are on it. So the D-pad goes down a column and along a row, from a tab down into what is under it, and from a
 * row as wide as the page down to the first button of the row under it. To the left and the right only what is not
 * far off to a side counts: from the end of a row, the button at the top of the page is not to its right.
 */
export function nextBox(from: Box, boxes: readonly Box[], direction: Direction): number {
  // The edges of a box along the way of the arrow, or across it
  const span = (box: Box, across: boolean) =>
    (direction.x !== 0) !== across ? [box.left, box.left + box.width] : [box.top, box.top + box.height];
  const forward = direction.x + direction.y > 0;
  const [fromStart, fromEnd] = span(from, false);
  const [fromSide, fromSideEnd] = span(from, true);
  const candidates = boxes.flatMap((box, index) => {
    if (box === from) return [];
    const [start, end] = span(box, false);
    const [side, sideEnd] = span(box, true);
    // How far it is that way, from the edge of the box to its own near edge: a little overlap is allowed
    const along = forward ? start - fromEnd : fromStart - end;
    const aside = Math.max(0, side - fromSideEnd, fromSide - sideEnd);
    if (along < -1 || (direction.x !== 0 && aside > Math.max(0, along))) return [];
    return [{ index, along: Math.max(0, along), size: end - start, aside, off: Math.abs(side - fromSide) }];
  });
  if (candidates.length === 0) return -1;
  const nearest = candidates.reduce((best, each) => (each.along < best.along ? each : best));
  // The next row: those that begin before the middle of the nearest one
  const row = candidates.filter((each) => each.along < nearest.along + Math.max(1, nearest.size / 2));
  return row.reduce((best, each) => (each.aside + each.off / 1000 < best.aside + best.off / 1000 ? each : best)).index;
}

function focus(element: HTMLElement) {
  element.focus({ focusVisible: true } as FocusOptions);
  element.scrollIntoView?.({ block: "nearest", inline: "nearest" });
}

/** The arrows go to the next control on the screen that way, and from nothing to the first control. */
function move(doc: Document, scope: HTMLElement, from: HTMLElement, direction: Direction) {
  const all = focusables(scope);
  if (all.length === 0) return;
  const at = all.findIndex(({ element }) => element === from);
  if (from === doc.body || at < 0) return focus(all[0].element);
  const next = nextBox(
    all[at].rect,
    all.map(({ rect }) => rect),
    direction
  );
  if (next >= 0) focus(all[next].element);
}

/** The left and right arrows change a slider or a choice from a list that has the focus, as on a keyboard. */
function changeValue(target: HTMLElement, by: number, round = false): boolean {
  if (target instanceof HTMLInputElement && target.type === "range") {
    if (by > 0) target.stepUp();
    else target.stepDown();
  } else if (target instanceof HTMLSelectElement && target.options.length > 0) {
    const count = target.options.length;
    const next = round ? (target.selectedIndex + by + count) % count : target.selectedIndex + by;
    if (next < 0 || next >= count) return true;
    target.selectedIndex = next;
  } else {
    return false;
  }
  // As a change of the user, which React hears
  target.dispatchEvent(new Event("input", { bubbles: true }));
  target.dispatchEvent(new Event("change", { bubbles: true }));
  return true;
}

/**
 * The bumpers go through the tabs of what is open, as of the shop or of the settings, and where there are none, from
 * one control to the next in their order, as Tab does.
 */
function nextTab(doc: Document, scope: HTMLElement, from: HTMLElement, by: 1 | -1) {
  const list = scope.querySelector<HTMLElement>('[role="tablist"]');
  if (list) {
    const tabs = Array.from(list.querySelectorAll<HTMLElement>('[role="tab"]')).filter(
      (tab) => !(tab as HTMLButtonElement).disabled
    );
    const at = tabs.findIndex((tab) => tab.getAttribute("aria-selected") === "true");
    const next = tabs[at + by];
    if (next) {
      next.click();
      focus(next);
    }
    return;
  }
  const all = focusables(scope);
  if (all.length === 0) return;
  const at = from === doc.body ? -1 : all.findIndex(({ element }) => element === from);
  const next = at < 0 ? (by > 0 ? 0 : all.length - 1) : at + by;
  if (next >= 0 && next < all.length) focus(all[next].element);
}
