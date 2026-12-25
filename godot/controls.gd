class_name Controls
## What the keys and a game controller do in a round: client/keys.ts and client/gamepad.ts of the web game.
## controls_test.gd compares them with examples that the web game writes.

const PRESS := 0.5
const REPEAT_DELAY := 300.0
const REPEAT_INTERVAL := 40.0
const STICK_SLOWEST := 150.0
const STICK_FASTEST := 20.0
const NAMES := {KEY_LEFT: "ArrowLeft", KEY_RIGHT: "ArrowRight", KEY_UP: "ArrowUp", KEY_DOWN: "ArrowDown", KEY_PAGEUP: "PageUp",
	KEY_PAGEDOWN: "PageDown", KEY_SPACE: " ", KEY_ENTER: "Enter", KEY_KP_ENTER: "Enter", KEY_TAB: "Tab", KEY_BACKTAB: "Tab",
	KEY_ESCAPE: "Escape", KEY_F1: "F1", KEY_MINUS: "-", KEY_KP_SUBTRACT: "-"}
## The controls of a controller, in the order of the web game: what each is, whether it goes on while it is held, and the
## key it presses in a round, with Shift or not. An axis has the way it is pushed after it.
const PAD := [
	["button", JOY_BUTTON_A, false, "i", false], ["button", JOY_BUTTON_B, false, "Escape", false],
	["button", JOY_BUTTON_X, false, "b", false], ["button", JOY_BUTTON_Y, false, "g", false],
	["button", JOY_BUTTON_LEFT_SHOULDER, true, "Tab", true], ["button", JOY_BUTTON_RIGHT_SHOULDER, true, "Tab", false],
	["trigger", JOY_AXIS_TRIGGER_LEFT, false, "e", false], ["trigger", JOY_AXIS_TRIGGER_RIGHT, false, " ", false],
	["button", JOY_BUTTON_BACK, false, "u", false], ["button", JOY_BUTTON_START, false, "F1", false],
	["button", JOY_BUTTON_DPAD_UP, true, "ArrowUp", true], ["button", JOY_BUTTON_DPAD_DOWN, true, "ArrowDown", true],
	["button", JOY_BUTTON_DPAD_LEFT, true, "ArrowLeft", true], ["button", JOY_BUTTON_DPAD_RIGHT, true, "ArrowRight", true],
	["stick", JOY_AXIS_LEFT_X, true, "a", false, -1], ["stick", JOY_AXIS_LEFT_X, true, "d", false, 1],
	["stick", JOY_AXIS_RIGHT_Y, true, "ArrowUp", false, -1], ["stick", JOY_AXIS_RIGHT_Y, true, "ArrowDown", false, 1],
	["stick", JOY_AXIS_RIGHT_X, true, "ArrowLeft", false, -1], ["stick", JOY_AXIS_RIGHT_X, true, "ArrowRight", false, 1]
]


## What a key of the keyboard is called in the web game.
static func key_name(event: InputEventKey) -> String:
	return NAMES.get(event.keycode, OS.get_keycode_string(event.keycode).to_lower())


## What a key does in a round, or nothing. While the tank is being moved the arrows to the sides move it.
static func action(key: String, shift: bool, moving: bool) -> Dictionary:
	var step := 1 if shift else 5
	match key:
		"ArrowLeft":
			return {"do": "move", "direction": -1} if moving else {"do": "turn", "by": 1}
		"ArrowRight":
			return {"do": "move", "direction": 1} if moving else {"do": "turn", "by": -1}
		"ArrowUp":
			return {"do": "power", "by": step}
		"ArrowDown":
			return {"do": "power", "by": -step}
		"PageUp":
			return {"do": "power", "by": 50}
		"PageDown":
			return {"do": "power", "by": -50}
		" ", "Enter":
			return {"do": "fire"}
		"Tab":
			return {"do": "weapon", "by": -1 if shift else 1}
		"a":
			return {"do": "move", "direction": -1}
		"d":
			return {"do": "move", "direction": 1}
		"f":
			return {"do": "moving", "on": not moving}
		"Escape":
			return {"do": "moving", "on": false} if moving else {}
		"b":
			return {"do": "battery"}
		"g":
			return {"do": "guidance"}
		"-":
			return {"do": "contact"}
		"p":
			return {"do": "parachutes"}
		"s":
			return {"do": "shield", "engage": false}
		"e":
			return {"do": "shield", "engage": true}
		"u":
			return {"do": "status"}
		"r":
			return {"do": "retreat"}
		"k":
			return {"do": "kibitz"}
		"F1":
			return {"do": "menu"}
		"t", "i":
			return {"do": "inventory"}
	return {}


## The keys that a controller presses now: those of what was pressed since the last look, and of what is held when its
## time to go on has come. held is what was held then, and is updated. The time is in milliseconds.
static func read_pad(amount: Callable, held: Dictionary, now: float) -> Array[Dictionary]:
	var presses: Array[Dictionary] = []
	for i in PAD.size():
		var control: Array = PAD[i]
		var pushed: float = amount.call(control)
		if pushed < PRESS:
			held.erase(i)
		elif not held.has(i):
			held[i] = now + REPEAT_DELAY if control[2] else INF
			presses.append({"key": control[3], "shift": control[4], "repeat": false})
		elif now >= held[i]:
			var far := clampf((pushed - PRESS) / (1.0 - PRESS), 0.0, 1.0)
			held[i] = now + (lerpf(STICK_SLOWEST, STICK_FASTEST, far) if control[0] == "stick" else REPEAT_INTERVAL)
			presses.append({"key": control[3], "shift": control[4], "repeat": true})
	return presses


## How far a control of a controller is pushed, from 0 to 1.
static func pushed(device: int, control: Array) -> float:
	if control[0] == "button":
		return 1.0 if Input.is_joy_button_pressed(device, control[1]) else 0.0
	return maxf(0.0, Input.get_joy_axis(device, control[1]) * (control[5] if control[0] == "stick" else 1))
