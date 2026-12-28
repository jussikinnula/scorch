class_name Help
extends HBoxContainer
## What the keys, the mouse and a game controller do, beside each other: opened from the settings, also in a round.
## controls_test.gd fails when a key of controls.gd is missing from here, or when what a button of a controller does in a
## round is told in other words than in the web game (PAD_HELP in client/gamepad.ts).

## What is shown, the keys of controls.gd that it tells of, and what they do.
const KEYS := [
	["← →", ["ArrowLeft", "ArrowRight"], "Turn the turret"],
	["↑ ↓", ["ArrowUp", "ArrowDown"], "Power by 5, with Shift by 1"],
	["Page Up, Page Down", ["PageUp", "PageDown"], "Power by 50"],
	["Space, Enter", [" ", "Enter"], "Fire"],
	["Tab", ["Tab"], "Next weapon, with Shift previous"],
	["A, D", ["a", "d"], "Move the tank with its fuel"],
	["F", ["f"], "← and → move the tank, or not"],
	["G", ["g"], "Choose the guidance system"],
	["-", ["-"], "Arm or disarm the Contact Trigger"],
	["I, T", ["i", "t"], "Inventory"],
	["B", ["b"], "Use a battery"],
	["P", ["p"], "Deploy or pack the parachutes"],
	["S", ["s"], "Choose a shield"],
	["E", ["e"], "Engage the shield"],
	["R", ["r"], "Retreat from the round"],
	["U", ["u"], "The state of the game"],
	["K", ["k"], "Kibitz"],
	["F1, Esc, Pause", ["F1"], "System menu"],
	["M", [], "Sound on or off"],
	["F2", [], "The field with depth or flat"]
]
const MOUSE := [["Click", "Point the turret, or choose the target"], ["Wheel", "Power by 5, with Shift by 1"]]
## The controls by their names in the web game. The right stick does not scroll the menus here.
const PAD := [
	[["right stick"], "Aim and set the power, the faster the further it is pushed", ""],
	[["dpad"], "Aim and set the power a step at a time", "in a menu, go to the next entry"],
	[["left stick"], "Move the tank with its fuel", "in a menu, go to the next entry"],
	[["rt"], "Fire", ""],
	[["lt"], "Engage the shield", ""],
	[["lb", "rb"], "Previous or next weapon", "in the shop and the settings, the tabs"],
	[["a"], "Inventory", "in a menu, choose"],
	[["x"], "Use a battery", ""],
	[["y"], "Choose the guidance system", ""],
	[["b"], "Back, or close what is open", ""],
	[["view"], "The state of the game", ""],
	[["menu"], "System menu", ""]
]
const STICKS := {"dpad": "D-pad", "left stick": "Left stick", "right stick": "Right stick"}
const NAMES := {
	"xbox": {"a": "A", "b": "B", "x": "X", "y": "Y", "lb": "LB", "rb": "RB", "lt": "LT", "rt": "RT", "view": "View", "menu": "Menu"},
	"playstation": {"a": "Cross", "b": "Circle", "x": "Square", "y": "Triangle", "lb": "L1", "rb": "R1", "lt": "L2", "rt": "R2",
		"view": "Create", "menu": "Options"}
}


func _init() -> void:
	name = "help"
	add_theme_constant_override("separation", 40)


func _enter_tree() -> void:
	Input.joy_connection_changed.connect(_fill)
	_fill()


func _exit_tree() -> void:
	Input.joy_connection_changed.disconnect(_fill)


## The names are those of the controller that was connected last, and of an Xbox one until one is.
func _fill(_device := 0, _connected := false) -> void:
	for each in get_children():
		remove_child(each)
		each.queue_free()
	var keys := _column("Keyboard", 180, 290)
	for each in KEYS:
		if each[0] != "F2" or Settings.can_depth:
			_line(keys, each[0], each[2])
	var pads := Input.get_connected_joypads()
	var kind := "" if pads.is_empty() else kind_of(Input.get_joy_name(pads[-1]))
	var pad := _column("Game controller" + {"": "", "xbox": ": Xbox", "playstation": ": PlayStation"}[kind], 130, 370)
	for each in PAD:
		_line(pad, ", ".join(each[0].map(func(button): return STICKS.get(button, NAMES["xbox" if kind == "" else kind].get(button)))),
			each[1] + ("" if each[2] == "" else "; " + each[2]))
	var mouse := _column("Mouse", 130, 370, pad.get_parent())
	for each in MOUSE:
		_line(mouse, each[0], each[1])


## A PlayStation 4 controller is often just a "Wireless Controller", and an Xbox one an "Xbox Wireless Controller".
static func kind_of(called: String) -> String:
	var told := called.to_lower()
	if told.contains("xbox"):
		return "xbox"
	for each in ["playstation", "dualshock", "dualsense", "wireless controller", "ps3", "ps4", "ps5"]:
		if told.contains(each):
			return "playstation"
	return "xbox"


func _column(title: String, first: float, second: float, under: Node = null) -> GridContainer:
	if under == null:
		under = VBoxContainer.new()
		under.add_theme_constant_override("separation", 6)
		add_child(under)
	under.add_child(Look.label(title, 20, Look.BLUE))
	var rows := GridContainer.new()
	rows.columns = 2
	rows.add_theme_constant_override("h_separation", 12)
	rows.add_theme_constant_override("v_separation", 1)
	rows.set_meta("widths", [first, second])
	under.add_child(rows)
	return rows


func _line(rows: GridContainer, what: String, does: String) -> void:
	for i in 2:
		var told := Look.label([what, does][i], 16, [Look.GOLD, Look.TEXT][i])
		told.custom_minimum_size.x = rows.get_meta("widths")[i]
		told.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		told.size_flags_vertical = SIZE_SHRINK_BEGIN
		rows.add_child(told)
