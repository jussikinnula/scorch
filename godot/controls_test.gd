extends SceneTree
## Compares controls.gd with what the keys and a controller do in the web game (client/fixtures/controls.json). Run with:
## godot --headless --path godot --script controls_test.gd

const ControlsScript := preload("res://controls.gd")
const HelpScript := preload("res://help.gd")
## The numbers of the buttons and the axes in the browser, for those of the engine.
const BUTTONS := {JOY_BUTTON_A: 0, JOY_BUTTON_B: 1, JOY_BUTTON_X: 2, JOY_BUTTON_Y: 3, JOY_BUTTON_LEFT_SHOULDER: 4,
	JOY_BUTTON_RIGHT_SHOULDER: 5, JOY_BUTTON_BACK: 8, JOY_BUTTON_START: 9, JOY_BUTTON_DPAD_UP: 12, JOY_BUTTON_DPAD_DOWN: 13,
	JOY_BUTTON_DPAD_LEFT: 14, JOY_BUTTON_DPAD_RIGHT: 15}
const TRIGGERS := {JOY_AXIS_TRIGGER_LEFT: 6, JOY_AXIS_TRIGGER_RIGHT: 7}
const AXES := {JOY_AXIS_LEFT_X: 0, JOY_AXIS_LEFT_Y: 1, JOY_AXIS_RIGHT_X: 2, JOY_AXIS_RIGHT_Y: 3}


func _init() -> void:
	var path := ProjectSettings.globalize_path("res://").path_join("../client/fixtures/controls.json")
	var examples = JSON.parse_string(FileAccess.get_file_as_string(path))
	if examples == null:
		printerr("The examples were not read from ", path)
		quit(1)
		return
	var checked := 0
	var failed := 0
	for each in examples.keys:
		checked += 1
		# Numbers are compared as numbers: those of the file are not whole ones to the engine
		var does := JSON.stringify(JSON.parse_string(JSON.stringify(ControlsScript.action(each.key, each.shift, each.moving))))
		if does != JSON.stringify({} if each.action == null else each.action):
			failed += 1
			printerr("%s: %s and not %s" % [each, does, each.action])
	var held := {}
	for look in examples.pad:
		checked += 1
		var presses: Array = ControlsScript.read_pad(_amount.bind(look), held, look.at)
		var told := " ".join(presses.map(func(press): return "%s%s%s" % ["+" if press.shift else "", press.key, "~" if press.repeat else ""]))
		if told != look.presses:
			failed += 1
			printerr("At %d ms: '%s' and not '%s'" % [look.at, told, look.presses])
	# The page of the keys tells of every key that does something, and of no other
	var told_of: Array = []
	for each in HelpScript.KEYS:
		told_of.append_array(each[1])
	for each in examples.keys:
		if not each.shift and not each.moving:
			checked += 1
			if told_of.has(each.key) != (each.action != null):
				failed += 1
				printerr("The help is wrong of the key ", each.key)
	checked += 1
	if HelpScript.PAD.size() != examples.help.size():
		failed += 1
		printerr("The help has not the same controls as that of the web game")
	for i in mini(HelpScript.PAD.size(), examples.help.size()):
		var web: Dictionary = examples.help[i]
		var ours: Array = HelpScript.PAD[i]
		checked += 1
		var same: bool = ours[0] == web.buttons and web.what.get_slice("; ", 0).to_lower() == ours[1].to_lower()
		# What it does in a menu is the same too, but for the right stick, which does nothing there
		same = same and (ours[0] == ["right stick"] or web.what.to_lower() == (ours[1] + ("" if ours[2] == "" else "; " + ours[2])).to_lower())
		for kind in HelpScript.NAMES:
			same = same and ours[0].filter(func(button): return not HelpScript.STICKS.has(button)).map(func(button): return HelpScript.NAMES[kind][button]) == web[kind]
		if not same:
			failed += 1
			printerr("The help is wrong of ", web)
	print("%d controls checked, %d failed" % [checked, failed])
	quit(1 if failed > 0 or checked == 0 else 0)


func _amount(control: Array, look: Dictionary) -> float:
	match control[0]:
		"button":
			return look.buttons.get(str(BUTTONS[control[1]]), 0.0)
		"trigger":
			return look.buttons.get(str(TRIGGERS[control[1]]), 0.0)
	return maxf(0.0, look.axes[AXES[control[1]]] * control[5])
