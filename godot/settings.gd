class_name Settings
## The settings of this computer: the sound and the whole screen. They are kept in the folder of the user. The volumes
## are those of the web game (client/sound/mixer.ts).

const FILE := "user://settings.cfg"
## The name of the game until 0.2.3. The engine names the folder of the user by it.
const OLD_NAME := "SCORCH (Godot experiment)"
const VOLUMES := {"quiet": ["Quiet", -6.0], "desktop": ["Desktop", 0.0], "tv": ["TV", 10.0], "loud": ["Loud", 15.0]}

## The flight sounds of the original: none, or a tone that follows how high or how fast a shot is (client/sound/sound.ts).
const FLIGHTS := ["off", "height", "speed"]

## How much the graphics chip is given to do, see depth/depth_field.gd.
const QUALITIES := ["auto", "high", "medium", "low"]

static var values := {"volume": "desktop", "muted": false, "music": true, "effects": true, "flight": "off", "full_screen": false, "depth": true, "trees": true, "quality": "auto"}
## What the choice auto gives now. It is not kept, for a computer may be slow only once.
static var auto := AutoQuality.new()
## Whether this computer can show the field with depth.
static var can_depth := true


## Without keep the settings are as they are at first, and nothing is written: for pictures and tests.
static var keep := true


## What was kept under the old name of the game comes along, once: the settings, the presets, what is done of the tutorial.
static func bring_old(from: String, to: String) -> void:
	if FileAccess.file_exists(from) and not FileAccess.file_exists(to):
		DirAccess.copy_absolute(from, to)


static func restore() -> void:
	if keep:
		var folder := OS.get_user_data_dir()
		bring_old(folder.get_base_dir().path_join(OLD_NAME).path_join(FILE.get_file()), folder.path_join(FILE.get_file()))
	var file := ConfigFile.new()
	if keep and file.load(FILE) == OK:
		if file.has_section("settings"):
			var written := {}
			for each in file.get_section_keys("settings"):
				written[each] = file.get_value("settings", each)
			values.quality = kept_quality(written)
		for each in values:
			if each == "quality":
				continue
			var kept = file.get_value("settings", each, values[each])
			if typeof(kept) == typeof(values[each]) and (each != "volume" or VOLUMES.has(kept)) and (each != "flight" or FLIGHTS.has(kept)):
				values[each] = kept
	if values.muted:
		AudioServer.set_bus_mute(0, true)
	# Asked for on the command line, with --fullscreen
	if DisplayServer.window_get_mode() == DisplayServer.WINDOW_MODE_FULLSCREEN:
		values.full_screen = true
	for bus in ["Music", "Effects"]:
		if AudioServer.get_bus_index(bus) < 0:
			AudioServer.add_bus()
			AudioServer.set_bus_name(AudioServer.bus_count - 1, bus)
	if AudioServer.get_bus_index("Flight") < 0:
		AudioServer.add_bus()
		AudioServer.set_bus_name(AudioServer.bus_count - 1, "Flight")
		# One of the effects, so it is as loud as they are
		AudioServer.set_bus_send(AudioServer.bus_count - 1, "Effects")
		var dull := AudioEffectLowPassFilter.new()
		dull.cutoff_hz = 2400.0
		AudioServer.add_bus_effect(AudioServer.bus_count - 1, dull)
	# The louder volumes are not cut off at the top
	if AudioServer.get_bus_effect_count(0) == 0:
		AudioServer.add_bus_effect(0, AudioEffectHardLimiter.new())
	_apply()


## The graphics that were chosen. Until 0.6.0 they were kept by another name, and high was written there although nobody had
## chosen it.
static func kept_quality(written: Dictionary) -> String:
	var kept = written.get("graphics", written.get("quality", "auto"))
	if not kept is String or not QUALITIES.has(kept) or (kept == "high" and not written.has("graphics")):
		return "auto"
	return kept


## The graphics to draw with now: high, medium or low.
static func level() -> String:
	return auto.level if values.quality == "auto" else values.quality


static func change(setting: String, value: Variant) -> void:
	values[setting] = value
	# When it is chosen again, it begins again
	if setting == "quality":
		auto = AutoQuality.new()
	# Only when it is asked for: the option --sound=0 and the tests are silent whatever else changes
	if setting == "muted":
		AudioServer.set_bus_mute(0, value)
	_apply()
	if not keep:
		return
	var file := ConfigFile.new()
	file.load(FILE)
	for each in values:
		file.set_value("settings", "graphics" if each == "quality" else each, values[each])
	file.save(FILE)


## The same when nothing is kept: only until the program ends.
static var last := {}
static var others := {}


## How the last game was set up, or nothing.
static func last_game() -> Dictionary:
	if not keep:
		return last
	var file := ConfigFile.new()
	var kept = file.get_value("game", "last", {}) if file.load(FILE) == OK else {}
	return kept if kept is Dictionary else {}


static func keep_game(setup: Dictionary) -> void:
	last = setup.duplicate(true)
	if not keep:
		return
	var file := ConfigFile.new()
	file.load(FILE)
	file.set_value("game", "last", setup)
	file.save(FILE)


## What the online games keep: the name of the player, how the last game was set up, and the seat in the last one with the
## key it is returned to with.
static func kept(what: String, otherwise: Variant) -> Variant:
	var file := ConfigFile.new()
	var found = others.get(what, otherwise)
	if keep and file.load(FILE) == OK:
		found = file.get_value("online", what, otherwise)
	return found if typeof(found) == typeof(otherwise) else otherwise


static func keep_this(what: String, value: Variant) -> void:
	others[what] = value
	if not keep:
		return
	var file := ConfigFile.new()
	file.load(FILE)
	file.set_value("online", what, value)
	file.save(FILE)


static func _apply() -> void:
	AudioServer.set_bus_volume_db(0, VOLUMES[values.volume][1])
	AudioServer.set_bus_mute(AudioServer.get_bus_index("Music"), not values.music)
	AudioServer.set_bus_mute(AudioServer.get_bus_index("Effects"), not values.effects)
	var full := DisplayServer.window_get_mode() == DisplayServer.WINDOW_MODE_FULLSCREEN
	if keep and full != values.full_screen:
		DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_FULLSCREEN if values.full_screen else DisplayServer.WINDOW_MODE_WINDOWED)


## The rows of the settings, on the page of the settings and in the System menu of a round.
static func rows(list: Container, again: Callable, help: Callable) -> void:
	var set_to := func(setting: String, value: Variant) -> void:
		change(setting, value)
		again.call()
	# Two beside each other, or the System menu would not fit on the screen
	for pair in [[["full_screen", "Full screen"]], [["depth", "Field with depth"], ["trees", "Trees"]], [["music", "Music"], ["effects", "Effects"]]]:
		var beside := HBoxContainer.new()
		beside.add_theme_constant_override("separation", 10)
		for each in pair:
			if each[0] == "depth" and not can_depth:
				continue
			var on: bool = values[each[0]]
			var switch := Look.button("%s %s" % [each[1], "on" if on else "off"], set_to.bind(each[0], not on))
			switch.name = each[0]
			switch.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			beside.add_child(switch)
		if pair[0][0] == "full_screen":
			var graphics := Look.button("Graphics: " + (values.quality if values.quality != "auto" else "auto (%s)" % level()), set_to.bind("quality", QUALITIES[(QUALITIES.find(values.quality) + 1) % QUALITIES.size()]))
			graphics.name = "quality"
			graphics.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			beside.add_child(graphics)
		list.add_child(beside)
	var flight: String = values.flight
	var tone := Look.button("Flight sounds off" if flight == "off" else "Flight sounds: " + flight,
		set_to.bind("flight", FLIGHTS[(FLIGHTS.find(flight) + 1) % FLIGHTS.size()]))
	tone.name = "flight"
	var keys := Look.button("Keys and controller", help)
	keys.name = "keys"
	var last_two := HBoxContainer.new()
	last_two.add_theme_constant_override("separation", 10)
	for each in [tone, keys]:
		each.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		last_two.add_child(each)
	list.add_child(last_two)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	var text := Look.label("Volume")
	text.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(text)
	# The key M is the same as Off, and any volume turns the sound on again
	var silent := AudioServer.is_bus_mute(0)
	for volume in ["off"] + VOLUMES.keys():
		var choice := Look.button("Off" if volume == "off" else VOLUMES[volume][0], func():
			change("muted", volume == "off")
			set_to.call("volume", values.volume if volume == "off" else volume))
		choice.name = "volume " + volume
		if volume == ("off" if silent else values.volume):
			choice.add_theme_color_override("font_color", Look.GOLD)
			choice.add_theme_color_override("font_focus_color", Look.GOLD)
			choice.add_theme_stylebox_override("normal", Look.theme().get_stylebox("pressed", "Button"))
		row.add_child(choice)
	Look.along(row)
	list.add_child(row)
