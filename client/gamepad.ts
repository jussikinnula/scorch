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
export interface PadPress {
  key: string;
  shiftKey: boolean;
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

interface Control {
  id: string;
  key: string;
  shiftKey: boolean;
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

const press = (id: string, index: number, key: string, repeats: boolean, shiftKey = false): Control => ({
  id,
  key,
  shiftKey,
  repeats,
  amount: button(index)
});
const stick = (id: string, index: number, sign: 1 | -1, key: string, shiftKey: boolean): Control => ({
  id,
  key,
  shiftKey,
  repeats: true,
  stick: true,
  amount: axis(index, sign)
});

/**
 * The controls and their keys. A fires (the space bar), B goes back (Escape), X opens the moving of the tank (F) and Y
 * the inventory (I). The bumpers change the weapon as Tab and Shift+Tab, the triggers change the power fast as Page Up
 * and Page Down, the D-pad and the left stick aim as the arrows, and the right stick finely, as the arrows with Shift.
 * View tells the state of the game (U) and Menu opens the System Menu (F1).
 */
const CONTROLS: readonly Control[] = [
  press("a", BUTTON.a, " ", false),
  press("b", BUTTON.b, "Escape", false),
  press("x", BUTTON.x, "f", false),
  press("y", BUTTON.y, "i", false),
  press("lb", BUTTON.lb, "Tab", true, true),
  press("rb", BUTTON.rb, "Tab", true),
  press("lt", BUTTON.lt, "PageDown", true),
  press("rt", BUTTON.rt, "PageUp", true),
  press("view", BUTTON.view, "u", false),
  press("menu", BUTTON.menu, "F1", false),
  press("up", BUTTON.up, "ArrowUp", true),
  press("down", BUTTON.down, "ArrowDown", true),
  press("left", BUTTON.left, "ArrowLeft", true),
  press("right", BUTTON.right, "ArrowRight", true),
  stick("left-up", AXIS.leftY, -1, "ArrowUp", false),
  stick("left-down", AXIS.leftY, 1, "ArrowDown", false),
  stick("left-left", AXIS.leftX, -1, "ArrowLeft", false),
  stick("left-right", AXIS.leftX, 1, "ArrowRight", false),
  stick("right-up", AXIS.rightY, -1, "ArrowUp", true),
  stick("right-down", AXIS.rightY, 1, "ArrowDown", true),
  stick("right-left", AXIS.rightX, -1, "ArrowLeft", true),
  stick("right-right", AXIS.rightX, 1, "ArrowRight", true)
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
      presses.push({ key: control.key, shiftKey: control.shiftKey, repeat: false });
    } else if (now >= next) {
      held.set(control.id, now + interval(control, amount));
      presses.push({ key: control.key, shiftKey: control.shiftKey, repeat: true });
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
  /** What it does, which may name other buttons. */
  what: string | ((names: Record<PadButton, string>) => string);
}[] = [
  { buttons: ["dpad", "left stick"], what: "Aim and set the power; in a menu, go to the next entry" },
  { buttons: ["right stick"], what: "Aim and set the power finely" },
  { buttons: ["lt", "rt"], what: "Change the power fast" },
  { buttons: ["lb", "rb"], what: "Previous or next weapon; in the shop and the settings, the tabs" },
  { buttons: ["a"], what: "Fire; in a menu, choose" },
  { buttons: ["b"], what: "Back, or close what is open" },
  { buttons: ["x"], what: (names) => `Move the tank with the D-pad, until ${names.b} or ${names.x}` },
  { buttons: ["y"], what: "Inventory" },
  { buttons: ["view"], what: "The state of the game" },
  { buttons: ["menu"], what: "System Menu" }
];
