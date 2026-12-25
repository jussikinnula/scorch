class_name Menu
extends Control
## The pages outside a game: the main menu, the settings of a new single player game and the settings of this computer.
## The words are those of the web game (client/views/homeMenu.ts, Solo.tsx, components/LobbySettings.tsx).

signal started(setup: Dictionary)

const MAX_OPPONENTS := 9

var page := "home"
var hello := {}
## The settings of the room as the rules told them, what each opponent is, the options of the computers, the team of each
## tank, and the tank of the player.
var setup := {}
## The pages of the settings of a game and their rows. A test of the web game (client/solo/nativeRules.test.ts) checks that
## they are all the settings there are, with values that the rules take.
var pages: Array = JSON.parse_string(FileAccess.get_file_as_string("res://game_settings.json"))
var shown := 0
var scroll: ScrollContainer
var problem := ""
var picture := TextureRect.new()
var panel := PanelContainer.new()
var list := VBoxContainer.new()
var name_of_game := Label.new()


func _ready() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	theme = Look.theme()
	var image := Image.new()
	if image.load(Beside.path("front.jpg")) == OK:
		picture.texture = ImageTexture.create_from_image(image)
	picture.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	# Not as bright as what glows
	picture.modulate = Color(0.62, 0.62, 0.68)
	add_child(picture)
	name_of_game.text = "SCORCH"
	name_of_game.add_theme_font_override("font", Look.title_font())
	name_of_game.add_theme_color_override("font_color", Color("ffb347"))
	name_of_game.add_theme_color_override("font_outline_color", Color("1a0c04"))
	name_of_game.add_theme_constant_override("outline_size", 18)
	var column := VBoxContainer.new()
	column.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	column.alignment = BoxContainer.ALIGNMENT_CENTER
	column.add_theme_constant_override("separation", 22)
	name_of_game.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	column.add_child(name_of_game)
	panel.size_flags_horizontal = SIZE_SHRINK_CENTER
	list.add_theme_constant_override("separation", 12)
	list.custom_minimum_size.x = 640
	panel.add_child(list)
	column.add_child(panel)
	add_child(column)


func open(at: String) -> void:
	page = at
	visible = true
	make()


## The rules have told what there is to choose.
func know(told: Dictionary) -> void:
	hello = told
	setup = {"settings": told.settings.duplicate(), "kinds": told.kinds.duplicate(), "computers": told.computers.duplicate(),
		"teams": told.teams.duplicate(), "tank": told.tankNames[0][0]}
	_restore()
	# What could not be chosen before is the first now
	get_viewport().gui_release_focus()
	make()


func make() -> void:
	name_of_game.add_theme_font_size_override("font_size", {"home": 130, "settings": 64, "solo": 34}[page])
	list.custom_minimum_size.x = 860 if page == "solo" else 640
	var down := scroll.scroll_vertical if is_instance_valid(scroll) else 0
	Look.remake(list, {"home": _home, "solo": _solo, "settings": _settings}[page])
	if page == "solo":
		# The list is as long as before only when it has been laid out
		await get_tree().process_frame
		if is_instance_valid(scroll):
			scroll.scroll_vertical = down


func _home() -> void:
	if problem != "":
		var told := Look.label(problem, 18, Color("ff9a8a"))
		told.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		list.add_child(told)
	_entry("Single player", "Play against computer-controlled tanks on this device.", open.bind("solo"), hello.is_empty())
	_entry("Settings", "Sound and screen of this computer.", open.bind("settings"))
	_entry("Quit", "", get_tree().quit)


func _entry(text: String, about: String, does: Callable, disabled := false) -> void:
	var entry := Look.button(text, does)
	entry.name = text
	entry.disabled = disabled
	entry.add_theme_font_size_override("font_size", 26)
	list.add_child(entry)
	if about != "":
		var line := Look.label(about, 17, Look.SOFT)
		line.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		list.add_child(line)


func _settings() -> void:
	list.add_child(Look.label("Settings", 30))
	Settings.rows(list, make)
	list.add_child(Look.button("Back", open.bind("home")))


func _solo() -> void:
	var tabs := HBoxContainer.new()
	tabs.add_theme_constant_override("separation", 7)
	for i in pages.size():
		var tab := Look.button(pages[i].name, turn_to.bind(i), false)
		tab.name = "page " + pages[i].name
		tab.size_flags_horizontal = SIZE_EXPAND_FILL
		if i == shown:
			tab.add_theme_stylebox_override("normal", theme.get_stylebox("pressed", "Button"))
			tab.add_theme_color_override("font_color", Look.GOLD)
		tabs.add_child(tab)
	list.add_child(tabs)
	scroll = ScrollContainer.new()
	scroll.custom_minimum_size.y = 420
	scroll.follow_focus = true
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	var inside := MarginContainer.new()
	for side in ["left", "right", "top", "bottom"]:
		inside.add_theme_constant_override("margin_" + side, 6)
	inside.size_flags_horizontal = SIZE_EXPAND_FILL
	var rows := VBoxContainer.new()
	rows.add_theme_constant_override("separation", 8)
	inside.add_child(rows)
	scroll.add_child(inside)
	list.add_child(scroll)
	if pages[shown].name == "Game":
		_players(rows)
	for row in pages[shown].rows:
		_row(rows, row)

	var why := uneven()
	if why != "":
		list.add_child(Look.label(why, 17, Color("ff9a8a")))
	var below := HBoxContainer.new()
	below.add_theme_constant_override("separation", 14)
	var start := Look.button("Start single player", _start)
	start.name = "start"
	start.disabled = why != ""
	start.size_flags_horizontal = SIZE_EXPAND_FILL
	start.add_theme_font_size_override("font_size", 24)
	for each in [Look.button("Back", open.bind("home")), Look.button("Defaults", _defaults), start]:
		below.add_child(each)
	list.add_child(below)
	# Enter starts at once with the settings as they are
	if get_viewport().gui_get_focus_owner() == null and not start.disabled:
		start.grab_focus.call_deferred()


## Who plays: the tank of the player, and what each computer is.
func _players(rows: Container) -> void:
	var in_teams: bool = setup.settings.teams != "none"
	var tanks: Array = hello.tankNames
	var tank := tanks.find_custom(func(each): return each[0] == setup.tank)
	rows.add_child(Look.stepper("Your tank", tanks[tank][1], _set_tank.bind(tank - 1), _set_tank.bind(tank + 1)))
	if setup.tank == "bunker":
		rows.add_child(Look.label("A bunker is dug in: it will not be able to move.", 17, Look.SOFT))
	if in_teams:
		rows.add_child(Look.stepper("Your team", Board.TEAMS[int(setup.teams[0])], _set_team.bind(0, 0), _set_team.bind(0, 1),
			setup.teams[0] > 0, setup.teams[0] < 1))
	var opponents := int(setup.settings.maxPlayers) - 1
	rows.add_child(Look.stepper("Computer opponents", str(opponents), _choose.bind("maxPlayers", opponents), _choose.bind("maxPlayers", opponents + 2),
		opponents > 1, opponents < MAX_OPPONENTS))
	var kinds: Array = hello.kindNames
	var chosen: Array = setup.kinds.slice(0, opponents)
	var at := -1
	if chosen.all(func(kind): return kind == chosen[0]):
		at = _kind_at(chosen[0])
	rows.add_child(Look.stepper("All computers", "Mixed" if at < 0 else kinds[at][1], _set_kinds.bind(at - 1), _set_kinds.bind(at + 1), at > 0, at < kinds.size() - 1))
	for i in opponents:
		var now := _kind_at(chosen[i])
		var row := Look.stepper("Computer %d" % (i + 1), kinds[now][1], _set_kind.bind(i, now - 1), _set_kind.bind(i, now + 1), now > 0, now < kinds.size() - 1)
		if in_teams:
			var team := int(setup.teams[i + 1])
			var change := Look.button(Board.TEAMS[team], _set_team.bind(i + 1, 1 - team))
			change.name = "team %d" % (i + 1)
			change.icon = load("res://teams/%s.svg" % Board.TEAMS[team].to_lower())
			change.custom_minimum_size.x = 150
			change.add_theme_constant_override("icon_max_width", 20)
			row.add_child(change)
		rows.add_child(row)


## A row of the table of the settings: its value is one of the choices, or a number between two others.
func _row(rows: Container, row: Dictionary) -> void:
	for other in row.get("only", {}):
		if not row.only[other].has(setup.settings[other]):
			return
	var of: Dictionary = setup.settings if row.has("setting") else setup.computers
	var key: String = row.get("setting", row.get("computers", ""))
	var values := _values(row)
	var now := _value_at(values, of[key])
	var text: String
	if row.has("choices"):
		text = row.choices[now][1]
	else:
		text = row.none if row.has("none") and of[key] == 0 else "%d%s" % [of[key], row.get("unit", "")]
	# With Random Land the rules draw the others for each round, and what they are set to is not used
	var used: bool = not (row.has("unless") and setup.settings[row.unless])
	var set_to := func(at: int) -> void:
		of[key] = values[at]
		make()
	rows.add_child(Look.stepper(row.name, text if used else "Random", func(): set_to.call(now - 1), func(): set_to.call(now + 1), used and now > 0, used and now < values.size() - 1))
	var note: String = row.get("notes", {}).get(str(of[key]), "")
	if note != "":
		rows.add_child(Look.label(note, 17, Look.SOFT))


static func _values(row: Dictionary) -> Array:
	return row.choices.map(func(choice): return choice[0]) if row.has("choices") else range(row.from, row.to + 1, row.step)


## Where a value is among the others, or -1. Those told as JSON are all floats.
static func _value_at(values: Array, value: Variant) -> int:
	for i in values.size():
		if values[i] is float or values[i] is int:
			if (value is float or value is int) and is_equal_approx(values[i], value):
				return i
		elif typeof(values[i]) == typeof(value) and values[i] == value:
			return i
	return -1


func turn_to(to: int) -> void:
	shown = posmod(to, pages.size())
	if is_instance_valid(scroll):
		scroll.scroll_vertical = 0
	get_viewport().gui_release_focus()
	await make()
	Look.focus(scroll)


## Why the teams cannot play against each other, or nothing: they have as many players, or one of them has one more.
func uneven() -> String:
	if setup.settings.teams == "none":
		return ""
	var sizes := [0, 0]
	for i in int(setup.settings.maxPlayers):
		sizes[int(setup.teams[i])] += 1
	return "" if absi(sizes[0] - sizes[1]) <= 1 else "The teams must be even: Team %s has %d and Team %s has %d." % [Board.TEAMS[0], sizes[0], Board.TEAMS[1], sizes[1]]


func _start() -> void:
	if uneven() != "":
		return
	Settings.keep_game(setup)
	started.emit(setup)


func _defaults() -> void:
	Settings.keep_game({})
	know(hello)


## The last game is set up in the same way again. What is not among the choices any more is as at first.
func _restore() -> void:
	var last := Settings.last_game()
	if last.is_empty():
		return
	for row in pages.reduce(func(all, each): return all + each.rows, []):
		var key: String = row.get("setting", row.get("computers", ""))
		var part := "settings" if row.has("setting") else "computers"
		var value = last.get(part, {}).get(key)
		if _value_at(_values(row), value) >= 0:
			setup[part][key] = value
	var players = last.get("settings", {}).get("maxPlayers")
	if typeof(players) in [TYPE_INT, TYPE_FLOAT] and players >= 2 and players <= MAX_OPPONENTS + 1:
		setup.settings.maxPlayers = int(players)
	if hello.tankNames.any(func(each): return each[0] == last.get("tank")):
		setup.tank = last.tank
	for i in setup.kinds.size():
		if i < last.get("kinds", []).size() and _kind_at(last.kinds[i]) >= 0:
			setup.kinds[i] = last.kinds[i]
	for i in setup.teams.size():
		if i < last.get("teams", []).size() and _value_at([0, 1], last.teams[i]) >= 0:
			setup.teams[i] = int(last.teams[i])


func _kind_at(kind: Variant) -> int:
	return hello.kindNames.find_custom(func(each): return each[0] == kind)


func _choose(setting: String, value: int) -> void:
	setup.settings[setting] = value
	make()


func _set_kinds(at: int) -> void:
	setup.kinds = setup.kinds.map(func(_kind): return hello.kindNames[at][0])
	make()


func _set_kind(of: int, at: int) -> void:
	setup.kinds[of] = hello.kindNames[at][0]
	make()


func _set_team(of: int, team: int) -> void:
	setup.teams[of] = team
	make()


func _set_tank(at: int) -> void:
	setup.tank = hello.tankNames[posmod(at, hello.tankNames.size())][0]
	make()


## The pages are turned as those of the shop.
func _input(event: InputEvent) -> void:
	if not visible or page != "solo":
		return
	var by := 0
	if event is InputEventKey and event.pressed and not event.echo and event.keycode in [KEY_TAB, KEY_BACKTAB]:
		by = -1 if event.shift_pressed else 1
	elif event is InputEventJoypadButton and event.pressed:
		by = {JOY_BUTTON_LEFT_SHOULDER: -1, JOY_BUTTON_RIGHT_SHOULDER: 1}.get(event.button_index, 0)
	if by != 0:
		get_viewport().set_input_as_handled()
		turn_to(shown + by)


func _unhandled_input(event: InputEvent) -> void:
	if visible and page != "home" and event.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		open("home")
