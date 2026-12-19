/**
 * Game controllers (issue 428): an Xbox One or Series or a PlayStation 4 or 5 controller, as the Gamepad API of the
 * browser reports it with its "standard" mapping. The joysticks of the original are not a model for this: a modern
 * controller is turned into the keys of client/keys.ts, so that it does in a round what the keyboard does, and in a
 * menu what the arrows, Enter and Escape do (client/padKeys.ts).
 *
 * What is here is a function of what the controller reports and of the time alone, so that it is tested with fake
 * controllers.
 */

/** What a controller reports at a moment, the part of the Gamepad of the browser that is read. */
export interface PadSnapshot {
  mapping: string;
  buttons: readonly { pressed: boolean; value: number }[];
  axes: readonly number[];
}

/** A key that a control of the controller presses, as a KeyboardEvent would have it. */
export interface PadKey {
  key: string;
  shiftKey: boolean;
}

/** The right stick scrolls a page by this many pixels at each step, up when negative. */
export interface PadScroll {
  scroll: number;
}

/**
 * What a control does when it is pressed: a control does one thing in a round and another in the menus and on the
 * pages, as the left stick moves the tank in a round and the focus in a menu (client/padKeys.ts chooses which).
 */
export interface PadPress {
  /** The key it presses in a round, or null when it does nothing there. */
  round: PadKey | null;
  /** The key it presses in a menu, an open dialog or a page, or the scrolling of the page; null for nothing. */
  menu: PadKey | PadScroll | null;
  /** Whether the control is held and the key comes again, as a held key of a keyboard does. */
  repeat: boolean;
}

/** The buttons of the standard mapping, by their index in it. */
export const BUTTON = {
  a: 0,
  b: 1,
  x: 2,
  y: 3,
  lb: 4,
  rb: 5,
  lt: 6,
  rt: 7,
  view: 8,
  menu: 9,
  up: 12,
  down: 13,
  left: 14,
  right: 15
} as const;

export type PadButton = keyof typeof BUTTON;

/** The axes of the standard mapping: the left stick, then the right one, down and right positive. */
const AXIS = { leftX: 0, leftY: 1, rightX: 2, rightY: 3 } as const;

/** How far a button, a trigger or a stick is pushed before it counts as pressed. A value of our own: the stick of a used controller does not always come back to the middle. */
export const PRESS_THRESHOLD = 0.5;
/** After how long a held control repeats its key, in milliseconds: about as a keyboard does. */
export const REPEAT_DELAY = 300;
/** How often a held button repeats its key after that: 25 times a second, near the repeat of a keyboard. */
export const REPEAT_INTERVAL = 40;
/** How often a stick repeats its key, from just past the threshold to all the way: the further, the faster it aims. */
export const STICK_SLOWEST = 150;
export const STICK_FASTEST = 20;

/** How far the right stick scrolls a page at each step: with its repeat, up to 2000 pixels a second. */
export const SCROLL_STEP = 40;

interface Control {
  id: string;
  round: PadKey | null;
  menu: PadKey | PadScroll | null;
  /** Whether it repeats while held: not the buttons that open something or fire. */
  repeats: boolean;
  /** How far it is pushed, 0 to 1. */
  amount: (pad: PadSnapshot) => number;
  stick?: boolean;
}

const button =
  (index: number) =>
  (pad: PadSnapshot): number => {
    const state = pad.buttons[index];
    if (!state) return 0;
    // A trigger is told as pressed as soon as it moves: how far it is pulled counts
    return state.value > 0 ? state.value : state.pressed ? 1 : 0;
  };
const axis =
  (index: number, sign: 1 | -1) =>
  (pad: PadSnapshot): number =>
    Math.max(0, sign * (pad.axes[index] ?? 0));

const key = (name: string, shiftKey = false): PadKey => ({ key: name, shiftKey });

const press = (id: PadButton, round: PadKey | null, menu: PadKey | PadScroll | null, repeats: boolean): Control => ({
  id,
  round,
  menu,
  repeats,
  amount: button(BUTTON[id])
});
const stick = (
  id: string,
  index: number,
  sign: 1 | -1,
  round: PadKey | null,
  menu: PadKey | PadScroll | null
): Control => ({ id, round, menu, repeats: true, stick: true, amount: axis(index, sign) });

/**
 * The controls and their keys, as they were chosen by playing with a controller. In a round the right stick aims
 * and sets the power, the further pushed the faster, as the arrows; the D-pad does it a step at a time, as the arrows
 * with Shift; the left stick moves the tank with its fuel, as A and D. RT fires (the space bar), LT engages the shield
 * (E), A opens the inventory (I), X uses a battery (B), Y chooses the guidance (G), and the bumpers change the weapon as
 * Tab and Shift+Tab. In the menus and on the pages the left stick and the D-pad go from one control to the next as the
 * arrows, A chooses as the space bar, the bumpers go through the tabs, and the right stick scrolls. B goes back
 * (Escape), View tells the state of the game (U) and Menu opens the System Menu (F1).
 */
const CONTROLS: readonly Control[] = [
  press("a", key("i"), key(" "), false),
  press("b", key("Escape"), key("Escape"), false),
  press("x", key("b"), null, false),
  press("y", key("g"), null, false),
  press("lb", key("Tab", true), key("Tab", true), true),
  press("rb", key("Tab"), key("Tab"), true),
  press("lt", key("e"), null, false),
  press("rt", key(" "), null, false),
  press("view", key("u"), null, false),
  press("menu", key("F1"), key("F1"), false),
  press("up", key("ArrowUp", true), key("ArrowUp"), true),
  press("down", key("ArrowDown", true), key("ArrowDown"), true),
  press("left", key("ArrowLeft", true), key("ArrowLeft"), true),
  press("right", key("ArrowRight", true), key("ArrowRight"), true),
  stick("left-up", AXIS.leftY, -1, null, key("ArrowUp")),
  stick("left-down", AXIS.leftY, 1, null, key("ArrowDown")),
  stick("left-left", AXIS.leftX, -1, key("a"), key("ArrowLeft")),
  stick("left-right", AXIS.leftX, 1, key("d"), key("ArrowRight")),
  stick("right-up", AXIS.rightY, -1, key("ArrowUp"), { scroll: -SCROLL_STEP }),
  stick("right-down", AXIS.rightY, 1, key("ArrowDown"), { scroll: SCROLL_STEP }),
  stick("right-left", AXIS.rightX, -1, key("ArrowLeft"), null),
  stick("right-right", AXIS.rightX, 1, key("ArrowRight"), null)
];

/** How long a held control waits before its next key: a stick the faster, the further it is pushed. */
function interval(control: Control, amount: number) {
  if (!control.stick) return REPEAT_INTERVAL;
  const far = Math.min(1, Math.max(0, (amount - PRESS_THRESHOLD) / (1 - PRESS_THRESHOLD)));
  return STICK_SLOWEST + (STICK_FASTEST - STICK_SLOWEST) * far;
}

/** The controls of one controller that are held, each with the time of its next key. */
export type PadHeld = Map<string, number>;

/**
 * The keys that a controller presses now: those of the controls pressed since the last look, and those of the held
 * ones whose time to repeat has come. Only the standard mapping is read, in which the buttons are where those of an
 * Xbox or a PlayStation controller are: in another one they could be anything.
 *
 * @param held What was held at the last look of this controller, which is updated.
 * @param now The time, in milliseconds.
 */
export function readPad(pad: PadSnapshot, held: PadHeld, now: number): PadPress[] {
  if (pad.mapping !== "standard") return [];
  const presses: PadPress[] = [];
  for (const control of CONTROLS) {
    const amount = control.amount(pad);
    const next = held.get(control.id);
    if (amount < PRESS_THRESHOLD) {
      held.delete(control.id);
    } else if (next === undefined) {
      held.set(control.id, control.repeats ? now + REPEAT_DELAY : Infinity);
      presses.push({ round: control.round, menu: control.menu, repeat: false });
    } else if (now >= next) {
      held.set(control.id, now + interval(control, amount));
      presses.push({ round: control.round, menu: control.menu, repeat: true });
    }
  }
  return presses;
}

/** The two kinds of controller whose buttons are named: their layout is the same in the standard mapping. */
export type PadKind = "xbox" | "playstation";

/**
 * Which kind a controller is, by the name the browser gives it: the vendor ids of Microsoft (045e) and Sony (054c), or
 * their names. Anything else
 * is named as an Xbox controller, whose names most controllers on a computer follow.
 */
export function padKind(id: string): PadKind {
  // A PlayStation 4 controller is often just a "Wireless Controller", and an Xbox one an "Xbox Wireless Controller"
  if (/xbox|045e/i.test(id)) return "xbox";
  return /054c|playstation|dualshock|dualsense|wireless controller/i.test(id) ? "playstation" : "xbox";
}

/** The names of the buttons on the two kinds. */
export const BUTTON_NAMES: Record<PadKind, Record<PadButton, string>> = {
  xbox: {
    a: "A",
    b: "B",
    x: "X",
    y: "Y",
    lb: "LB",
    rb: "RB",
    lt: "LT",
    rt: "RT",
    view: "View",
    menu: "Menu",
    up: "D-pad up",
    down: "D-pad down",
    left: "D-pad left",
    right: "D-pad right"
  },
  playstation: {
    a: "Cross",
    b: "Circle",
    x: "Square",
    y: "Triangle",
    lb: "L1",
    rb: "R1",
    lt: "L2",
    rt: "R2",
    view: "Create",
    menu: "Options",
    up: "D-pad up",
    down: "D-pad down",
    left: "D-pad left",
    right: "D-pad right"
  }
};

/** What the controls do, for the list of them in the settings: the buttons, or a stick, and what they do. */
export const PAD_HELP: readonly {
  buttons: readonly (PadButton | "dpad" | "left stick" | "right stick")[];
  what: string;
}[] = [
  { buttons: ["right stick"], what: "Aim and set the power, the faster the further it is pushed; in a menu, scroll" },
  { buttons: ["dpad"], what: "Aim and set the power a step at a time; in a menu, go to the next entry" },
  { buttons: ["left stick"], what: "Move the tank with its fuel; in a menu, go to the next entry" },
  { buttons: ["rt"], what: "Fire" },
  { buttons: ["lt"], what: "Engage the shield" },
  { buttons: ["lb", "rb"], what: "Previous or next weapon; in the shop and the settings, the tabs" },
  { buttons: ["a"], what: "Inventory; in a menu, choose" },
  { buttons: ["x"], what: "Use a battery" },
  { buttons: ["y"], what: "Choose the guidance system" },
  { buttons: ["b"], what: "Back, or close what is open" },
  { buttons: ["view"], what: "The state of the game" },
  { buttons: ["menu"], what: "System Menu" }
];
