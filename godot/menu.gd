class_name Menu
extends Control
## The pages outside a game: the main menu, the settings of a new single player game and the settings of this computer.
## The words are those of the web game (client/views/homeMenu.ts, Solo.tsx, components/LobbySettings.tsx).

signal started(setup: Dictionary)

## The steps of the web game (CASH_STEPS and WIND_STEP).
const CASH := [0, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000]
const WIND_STEP := 50
const MAX_WIND := 500
const MAX_OPPONENTS := 9

var page := "home"
var hello := {}
## The settings of the room as the rules told them, what each opponent is, and the tank of the player.
var setup := {}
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
	setup = {"settings": told.settings.duplicate(), "kinds": told.kinds.duplicate(), "tank": told.tankNames[0][0]}
	# What could not be chosen before is the first now
	get_viewport().gui_release_focus()
	make()


func make() -> void:
	name_of_game.add_theme_font_size_override("font_size", 130 if page == "home" else 64)
	Look.remake(list, {"home": _home, "solo": _solo, "settings": _settings}[page])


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
	var settings: Dictionary = setup.settings
	list.add_child(Look.label("Single player", 30))
	var opponents := int(settings.maxPlayers) - 1
	list.add_child(Look.stepper("Computer opponents", str(opponents), _choose.bind("maxPlayers", opponents), _choose.bind("maxPlayers", opponents + 2),
		opponents > 1, opponents < MAX_OPPONENTS))
	var kinds: Array = hello.kindNames
	var chosen: Array = setup.kinds.slice(0, opponents)
	var at := -1
	if chosen.all(func(kind): return kind == chosen[0]):
		at = kinds.find_custom(func(kind): return kind[0] == chosen[0])
	list.add_child(Look.stepper("All computers", "Mixed" if at < 0 else kinds[at][1], _set_kinds.bind(at - 1), _set_kinds.bind(at + 1), at > 0, at < kinds.size() - 1))
	var rounds := int(settings.rounds)
	list.add_child(Look.stepper("Rounds", str(rounds), _choose.bind("rounds", rounds - 1), _choose.bind("rounds", rounds + 1), rounds > 1, rounds < 1000))
	var cash := CASH.find(int(settings.cash))
	list.add_child(Look.stepper("Cash at start", Look.dollars(int(settings.cash)), _choose.bind("cash", CASH[maxi(0, cash - 1)]),
		_choose.bind("cash", CASH[mini(cash + 1, CASH.size() - 1)]), cash > 0, cash < CASH.size() - 1))
	var wind := int(settings.maxWind)
	list.add_child(Look.stepper("Wind at most", "None" if wind == 0 else str(wind), _choose.bind("maxWind", wind - WIND_STEP),
		_choose.bind("maxWind", wind + WIND_STEP), wind > 0, wind < MAX_WIND))
	var tanks: Array = hello.tankNames
	var tank := tanks.find_custom(func(each): return each[0] == setup.tank)
	list.add_child(Look.stepper("Your tank", tanks[tank][1], _set_tank.bind(tank - 1), _set_tank.bind(tank + 1)))
	if setup.tank == "bunker":
		list.add_child(Look.label("A bunker is dug in: it will not be able to move.", 17, Look.SOFT))
	var start := Look.button("Start single player", func(): started.emit(setup))
	start.name = "start"
	start.add_theme_font_size_override("font_size", 24)
	list.add_child(start)
	list.add_child(Look.button("Back", open.bind("home")))
	# Enter starts at once with the settings as they are
	if get_viewport().gui_get_focus_owner() == null:
		start.grab_focus.call_deferred()


func _choose(setting: String, value: int) -> void:
	setup.settings[setting] = value
	make()


func _set_kinds(at: int) -> void:
	setup.kinds = setup.kinds.map(func(_kind): return hello.kindNames[at][0])
	make()


func _set_tank(at: int) -> void:
	setup.tank = hello.tankNames[posmod(at, hello.tankNames.size())][0]
	make()


func _unhandled_input(event: InputEvent) -> void:
	if visible and page != "home" and event.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		open("home")
