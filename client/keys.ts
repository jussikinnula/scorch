/**
 * The keys of a round, as in the original (docs/ORIGINAL.md, "Keys in a round"): the arrows aim, the
 * space bar and Enter fire, Tab changes the weapon, B uses a battery, G chooses the guidance system, the
 * minus key arms the Contact Trigger and disarms it, P sets the parachutes deployed or passive, S chooses the type of the shield and E engages it, I and T open the
 * inventory (T is the Tank Control Panel of the original, which the inventory stands for), U tells the state of
 * the game, R retreats, K answers as the original does, F1 opens the System Menu, and F the moving of the
 * tank, whose arrows then move it until Escape or F.
 */
export type KeyAction =
  | { do: "turn"; by: number }
  | { do: "power"; by: number }
  | { do: "fire" }
  | { do: "weapon"; by: 1 | -1 }
  | { do: "move"; direction: -1 | 1 }
  | { do: "moving"; on: boolean }
  | { do: "battery" }
  | { do: "guidance" }
  | { do: "contact" }
  | { do: "parachutes" }
  | { do: "shield"; engage: boolean }
  | { do: "status" }
  | { do: "retreat" }
  | { do: "kibitz" }
  | { do: "menu" }
  | { do: "inventory" };

/** How much an arrow changes the power: less with Shift, which is for fine aiming in the original. */
export const POWER_KEY_STEP = 5;
export const POWER_KEY_FINE = 1;
/** How much Page Up and Page Down change the power: they change it fast in the original. */
export const POWER_PAGE_STEP = 50;

/**
 * What a key does in a round, or null when it does nothing.
 *
 * @param moving Whether the tank is being moved: then the left and right arrows move it.
 */
export function gameKey(event: { key: string; shiftKey: boolean }, moving: boolean): KeyAction | null {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  const step = event.shiftKey ? POWER_KEY_FINE : POWER_KEY_STEP;
  switch (key) {
    case "ArrowLeft":
      return moving ? { do: "move", direction: -1 } : { do: "turn", by: 1 };
    case "ArrowRight":
      return moving ? { do: "move", direction: 1 } : { do: "turn", by: -1 };
    case "ArrowUp":
      return { do: "power", by: step };
    case "ArrowDown":
      return { do: "power", by: -step };
    case "PageUp":
      return { do: "power", by: POWER_PAGE_STEP };
    case "PageDown":
      return { do: "power", by: -POWER_PAGE_STEP };
    case " ":
    case "Enter":
      return { do: "fire" };
    case "Tab":
      return { do: "weapon", by: event.shiftKey ? -1 : 1 };
    // The original moves the tank with the arrows of its Moving Control Panel; A and D move it at any time
    case "a":
      return { do: "move", direction: -1 };
    case "d":
      return { do: "move", direction: 1 };
    case "f":
      return { do: "moving", on: !moving };
    case "Escape":
      return moving ? { do: "moving", on: false } : null;
    case "b":
      return { do: "battery" };
    case "g":
      return { do: "guidance" };
    case "-":
      return { do: "contact" };
    case "p":
      return { do: "parachutes" };
    case "s":
      return { do: "shield", engage: false };
    case "e":
      return { do: "shield", engage: true };
    case "u":
      return { do: "status" };
    case "r":
      return { do: "retreat" };
    case "k":
      return { do: "kibitz" };
    case "F1":
      return { do: "menu" };
    case "t":
    case "i":
      return { do: "inventory" };
    default:
      return null;
  }
}
