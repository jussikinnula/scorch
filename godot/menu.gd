class_name Menu
extends Control
## The pages outside a game: the main menu, the settings of a new single player game and the settings of this computer.
## The words are those of the web game (client/views/homeMenu.ts, Solo.tsx, HotseatSetup.tsx, Online.tsx, NewGame.tsx,
## Play.tsx, Reference.tsx, Changelog.tsx and components/LobbySettings.tsx and SetupPresets.tsx).

signal started(setup: Dictionary)
## In the online games: a message for the server, and what is done with the seat: "return" to it, or "leave" it.
signal asked(message: Dictionary)
signal seated(does: String)
## The rules of the game are to be started again.
signal mending
## A mission of the tutorial is to be played, and the changes of the versions are asked for.
signal learning(id: String)
signal reading
## The player mutes another, or no longer does.
signal muting(id: int)

const MAX_OPPONENTS := 9
const MAX_PRESETS := 20
const MAX_PRESET_NAME := 30
## The pages that set up a game, each with a setup of its own, and by what name the last one is kept.
const SETUPS := {"solo": "", "new": "last", "hotseat": "hotseat"}

var page := "home"
var hello := {}
## The settings of the room as the rules told them, what each opponent is, the options of the computers, the team of each
## tank, and the tank of the player.
var setup: Dictionary:
	get:
		return setups[page if SETUPS.has(page) else "solo"]
	set(to):
		setups["solo"] = to
## That of single player and those of a new online game and a hotseat game, which have no computers. Each knows the name
## of the preset it was taken from, or nothing.
var setups := {"solo": {}, "new": {}, "hotseat": {}}
## What is asked about the presets: "save" or "rename" with the name that is written, or "delete", or nothing.
var asking := {}
var preset_problem := ""
## What the page of the online games shows: the public games, whether the server is there, and the seat to return to.
var games = null
var connected := false
var seat := {}
## The hotseat game this computer was the screen of, to be returned to.
var host_seat := {}
## The mission whose page is open.
var mission := ""
## The changes of the versions, the newest first, or nothing before the rules have told them.
var releases := []
var news: RichTextLabel
var player_name := ""
var code := ""
var games_box: VBoxContainer
var telling: Label
var told := ""
## Why the last game ended, which stays on the page while the connection comes and goes.
var ended := ""
## A game has been asked for from the server, and there is no answer yet: a second click would make another.
var creating := false:
	set(on):
		creating = on
		var start := _named_button("start") if SETUPS.has(page) and page != "solo" else null
		if start != null:
			start.disabled = on or not connected
## The room of the lobby, the player in it, its code, and how long it is still open, in seconds.
var room := {}
var self_id := 0
var room_code := ""
var starts_in := 0
var clock: Label
## The pages of the settings of a game and their rows. A test of the web game (client/solo/nativeRules.test.ts) checks that
## they are all the settings there are, with values that the rules take.
var pages: Array = JSON.parse_string(FileAccess.get_file_as_string("res://game_settings.json"))
## The page of the settings that is open, on each page that sets up a game.
var tabs := {}
var shown: int:
	get:
		return tabs.get(page, 0)
	set(to):
		tabs[page] = to
var scroll: ScrollContainer
var problem := ""
## Why the menu stands still for a while, or nothing.
var waits := ""
## The rules do not run, and are not started again by themselves.
var broken := false
var picture := TextureRect.new()
## The battle behind the menu. It is never seen itself: its pictures take the place of the still one.
var film := VideoStreamPlayer.new()
var still: Texture2D
var panel := PanelContainer.new()
var list := VBoxContainer.new()
var name_of_game := Label.new()


func _ready() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	theme = Look.theme()
	var image := Image.new()
	if image.load(Beside.path("hero.jpg")) == OK:
		still = ImageTexture.create_from_image(image)
	picture.texture = still
	picture.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	# Not as bright as what glows
	picture.modulate = Color(0.62, 0.62, 0.68)
	add_child(picture)
	film.stream = load("res://menu.ogv")
	film.loop = true
	film.modulate.a = 0.0
	film.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(film)
	visibility_changed.connect(_play_film)
	_play_film()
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


## The film goes on only while the menu is seen, and not with the low graphics, which are for a slow computer.
func _play_film() -> void:
	var plays: bool = is_visible_in_tree() and Settings.values.quality != "low"
	if plays and not film.is_playing():
		film.play()
	film.paused = not plays
	picture.texture = film.get_video_texture() if plays else still


func open(at: String, why := "") -> void:
	page = at
	ended = why
	told = why if why != "" else told
	asking = {}
	preset_problem = ""
	visible = true
	make()


## The rules have told what there is to choose.
func know(told: Dictionary) -> void:
	hello = told
	player_name = Settings.kept("name", "Player")
	for each in SETUPS:
		setups[each] = _usual(each)
		_restore(setups[each], Settings.last_game() if each == "solo" else Settings.kept(SETUPS[each], {}))
	# What could not be chosen before is the first now
	get_viewport().gui_release_focus()
	make()


## The setup of a page as it is at first.
func _usual(of: String) -> Dictionary:
	var made := {"settings": hello.settings if of == "solo" else hello.online, "computers": hello.computers, "tank": hello.tankNames[0][0], "preset": ""}
	if of == "solo":
		made.merge({"kinds": hello.kinds, "teams": hello.teams})
	elif of == "new":
		made.public = false
	return made.duplicate(true)


func make() -> void:
	_play_film()
	name_of_game.add_theme_font_size_override("font_size", {"home": 84 if problem == "" else 34, "settings": 64}.get(page, 34))
	list.custom_minimum_size.x = 640 if page in ["home", "settings"] else 860
	list.add_theme_constant_override("separation", 7 if page == "home" else 10)
	var down := scroll.scroll_vertical if is_instance_valid(scroll) else 0
	Look.remake(list, {"home": _home, "solo": _solo, "settings": _settings, "help": _help, "online": _online, "new": _solo, "hotseat": _solo, "lobby": _lobby,
		"weapons": _weapons, "tutorial": _tutorial, "mission": _mission, "news": _news}[page])
	if SETUPS.has(page):
		# The list is as long as before only when it has been laid out
		await get_tree().process_frame
		if is_instance_valid(scroll):
			scroll.scroll_vertical = down


func _home() -> void:
	if problem != "":
		var told := Look.label(problem, 18, Color("ff9a8a"))
		told.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		list.add_child(told)
	if broken:
		_entry("Try again", "", mending.emit)
	# In the place of a line that is there anyway, so that nothing moves when the wait is over
	_entry("Single player", waits if waits != "" else "Play against computer-controlled tanks on this device.", open.bind("solo"), hello.is_empty() or broken)
	_entry("Hotseat game", "One big screen for everyone, with phones as the controllers.", open.bind("hotseat"), hello.is_empty() or broken)
	_entry("Online games", "Play against others, each on a device of their own.", open.bind("online"), hello.is_empty() or broken)
	# The rest are two beside each other, so that all of it has room in a low window
	var more := GridContainer.new()
	more.columns = 2
	more.add_theme_constant_override("h_separation", 14)
	more.add_theme_constant_override("v_separation", 7)
	list.add_child(more)
	for each in [["Learn to play", Lessons.about(hello.get("missions", [])), "tutorial", hello.is_empty() or broken],
			["Weapons", "Every weapon and accessory, and what it does.", "weapons", false],
			["Settings", "Sound and screen of this computer.", "settings", false],
			["What's new", "The changes of each version.", "news", hello.is_empty() or broken]]:
		var column := VBoxContainer.new()
		column.size_flags_horizontal = SIZE_EXPAND_FILL
		column.add_theme_constant_override("separation", 5)
		more.add_child(column)
		_entry(each[0], each[1], open.bind(each[2]), each[3], column, 21, 15)
	_entry("Quit", "", get_tree().quit)


func _entry(text: String, about: String, does: Callable, disabled := false, to: Container = list, size := 26, small := 17) -> void:
	var entry := Look.button(text, does)
	entry.name = text
	entry.disabled = disabled
	entry.add_theme_font_size_override("font_size", size)
	to.add_child(entry)
	# When the rules do not run, there is no room for what cannot be opened anyway
	if about != "" and not (broken and disabled):
		var line := Look.label(about, small, Look.SOFT)
		line.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		to.add_child(line)


func _settings() -> void:
	list.add_child(Look.label("Settings", 30))
	Settings.rows(list, make, open.bind("help"))
	list.add_child(Look.button("Back", open.bind("home")))


func _help() -> void:
	list.add_child(Help.new())
	var back := Look.button("Back", open.bind("settings"))
	back.name = "Back"
	list.add_child(back)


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
	_presets()
	list.add_child(tabs)
	scroll = ScrollContainer.new()
	scroll.custom_minimum_size.y = 370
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
		if page == "solo" or row.has("setting"):
			_row(rows, row)

	var why := uneven() if page == "solo" else ""
	if why != "":
		list.add_child(Look.label(why, 17, Color("ff9a8a")))
	if page == "new":
		_tell_line("The settings cannot be changed after the game has been created." if connected else "Connecting to the server…")
	if page == "hotseat":
		_tell_line("The QR code for joining is shown when the game is opened. The settings stay as they are chosen here."
			if connected else "Connecting to the server…")
	var below := HBoxContainer.new()
	below.add_theme_constant_override("separation", 14)
	var start := Look.button({"solo": "Start single player", "new": "Start an online game", "hotseat": "Open the game"}[page], _start)
	start.name = "start"
	start.disabled = why != "" or (page != "solo" and (creating or not connected))
	start.size_flags_horizontal = SIZE_EXPAND_FILL
	start.add_theme_font_size_override("font_size", 24)
	var usual := Look.button("Defaults", _defaults)
	usual.name = "Defaults"
	for each in [Look.button("Back", open.bind("online" if page == "new" else "home")), usual, start]:
		below.add_child(each)
	if page == "hotseat" and not host_seat.is_empty():
		var back := Look.button("Return to your game", func(): seated.emit("host"))
		back.name = "return"
		back.disabled = not connected
		below.add_child(back)
		below.move_child(back, 1)
	list.add_child(below)
	# Enter starts at once with the settings as they are
	if get_viewport().gui_get_focus_owner() == null and not start.disabled and asking.is_empty():
		Look.focus_later(start)


## Who plays: the tank of the player, and what each computer is.
func _players(rows: Container) -> void:
	var in_teams: bool = setup.settings.teams != "none"
	var tanks: Array = hello.tankNames
	var tank := tanks.find_custom(func(each): return each[0] == setup.tank)
	# In a hotseat game each chooses a tank on the phone
	if page != "hotseat":
		rows.add_child(Look.stepper("Your tank", tanks[tank][1], _set_tank.bind(tank - 1), _set_tank.bind(tank + 1)))
		if setup.tank == "bunker":
			rows.add_child(Look.label("A bunker is dug in: it will not be able to move.", 17, Look.SOFT))
	if page == "new":
		var anyone: bool = setup.public
		rows.add_child(Look.stepper("Who can join", "Anyone" if anyone else "Those with the code", _set_public.bind(false), _set_public.bind(true), anyone, not anyone))
		rows.add_child(Look.label("Anyone can find this game in Online games." if anyone else "This game is private and can be joined with its code.", 17, Look.SOFT))
	if page != "solo":
		var most := int(setup.settings.maxPlayers)
		rows.add_child(Look.stepper("Players at most", str(most), _choose.bind("maxPlayers", most - 1), _choose.bind("maxPlayers", most + 1), most > 2, most < MAX_OPPONENTS + 1))
		return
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
	if page != "solo":
		if creating or not connected:
			return
		creating = true
	if page == "hotseat":
		Settings.keep_this("hotseat", setup.duplicate(true))
		_tell("")
		asked.emit({"type": "create", "mode": "hotseat"})
		return
	if page == "new":
		Settings.keep_this("last", setup.duplicate(true))
		_tell("")
		asked.emit({"type": "create", "mode": "online", "name": _named(), "public": setup.public, "settings": setup.settings, "tank": setup.tank})
		return
	if uneven() != "":
		return
	Settings.keep_game(setup)
	started.emit(setup)


func _defaults() -> void:
	asking = {}
	preset_problem = ""
	if page == "solo":
		Settings.keep_game({})
	else:
		Settings.keep_this(SETUPS[page], {})
	setups[page] = _usual(page)
	make()


# The presets: setups that are kept by a name, the same in every way to play (client/setups.ts)

static func _all_presets() -> Array:
	return Settings.kept("presets", []).filter(func(each): return each is Dictionary and each.get("name") is String and each.get("settings") is Dictionary)


static func _preset_at(presets: Array, by_name: String) -> int:
	return presets.find_custom(func(each): return each.name.to_lower() == by_name.to_lower())


## What a preset keeps of the setup of the page: no tank, and who plays only in single player.
func _kept_parts() -> Dictionary:
	var kept := {"settings": setup.settings}
	if page == "solo":
		kept.merge({"kinds": setup.kinds, "computers": setup.computers, "teams": setup.teams})
	return kept.duplicate(true)


## Whether the page is still as the preset it was taken from. What has gone through a file has other kinds of numbers.
func _as_preset(preset: Dictionary) -> bool:
	var mine := _kept_parts()
	var fresh := _usual(page)
	_restore(fresh, preset)
	for each in mine:
		if JSON.parse_string(JSON.stringify(mine[each])) != JSON.parse_string(JSON.stringify(fresh[each])):
			return false
	return true


func _presets() -> void:
	var presets := _all_presets()
	var now := _preset_at(presets, setup.preset) if setup.preset != "" else -1
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	list.add_child(row)
	if asking.is_empty():
		var told: String = "None" if now < 0 else presets[now].name + ("" if _as_preset(presets[now]) else " (changed)")
		var chosen := Look.stepper("Preset", told, _take_preset.bind(now - 1), _take_preset.bind(now + 1), now >= 0, now < presets.size() - 1)
		chosen.size_flags_horizontal = SIZE_EXPAND_FILL
		chosen.get_child(2).custom_minimum_size.x = 260
		chosen.get_child(2).text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		row.add_child(chosen)
		for each in [["Save", "save"], ["Rename", "rename"], ["Delete", "delete"]]:
			if now < 0 and each[1] != "save":
				continue
			var does := Look.button(each[0], _ask_preset.bind(each[1], "" if now < 0 else presets[now].name))
			does.name = each[1] + " preset"
			row.add_child(does)
	else:
		if asking.kind == "delete":
			var question := Look.label("Delete the preset %s?" % asking.name)
			question.size_flags_horizontal = SIZE_EXPAND_FILL
			question.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
			row.add_child(question)
		else:
			var written := Look.field(asking.name, "Name of the preset", MAX_PRESET_NAME, func(text: String): asking.name = text)
			written.name = "preset name"
			written.text_submitted.connect(func(_text): _answer_preset())
			row.add_child(written)
			Look.focus_later(written)
		var yes := Look.button({"save": "Save", "rename": "Rename", "delete": "Delete"}[asking.kind], _answer_preset)
		yes.name = "yes preset"
		row.add_child(yes)
		var no := Look.button("Cancel", _drop_question)
		no.name = "no preset"
		row.add_child(no)
		if asking.kind == "delete":
			Look.focus_later(no)
	if preset_problem != "":
		list.add_child(Look.label(preset_problem, 17, Color("ff9a8a")))


## Puts a preset on the page, where it can still be changed. What it does not tell stays: the tank and who can join.
func _take_preset(at: int) -> void:
	preset_problem = ""
	if at < 0:
		setup.preset = ""
		make()
		return
	var preset: Dictionary = _all_presets()[at]
	var fresh := _usual(page)
	_restore(fresh, preset)
	for each in ["tank", "public"]:
		if setup.has(each):
			fresh[each] = setup[each]
	fresh.preset = preset.name
	setups[page] = fresh
	make()


func _ask_preset(kind: String, text: String) -> void:
	preset_problem = ""
	asking = {"kind": kind, "name": text}
	make()


func _drop_question() -> void:
	asking = {}
	preset_problem = ""
	make()
	Look.focus(_named_button("save preset"))


func _answer_preset() -> void:
	var presets := _all_presets()
	var named: String = asking.name.strip_edges().strip_escapes()
	var old := _preset_at(presets, named)
	var now := _preset_at(presets, setup.preset)
	preset_problem = ""
	if named == "":
		preset_problem = "A preset needs a name."
	elif asking.kind == "delete":
		presets.remove_at(now)
		named = ""
	elif asking.kind == "rename" and old >= 0 and old != now:
		preset_problem = "Another preset has that name already."
	elif asking.kind == "rename":
		presets[now].name = named
	elif old >= 0:
		# One of single player that is saved over from another way to play keeps its opponents
		presets[old].merge(_kept_parts(), true)
		presets[old].name = named
	elif presets.size() >= MAX_PRESETS:
		preset_problem = "There are %d presets already: delete one first." % MAX_PRESETS
	else:
		presets.append({"name": named}.merged(_kept_parts()))
	if preset_problem != "":
		make()
		return
	Settings.keep_this("presets", presets)
	var was: String = setup.preset
	if asking.kind != "save":
		# The other pages know it by its name too
		for each in setups.values():
			if each.preset.to_lower() == was.to_lower():
				each.preset = named
	setup.preset = named
	asking = {}
	make()
	Look.focus(_named_button("save preset"))


func _named_button(id: String) -> Control:
	return list.find_child(id, true, false)


## A part of what was kept, or an empty one: a file can have anything in it.
static func _part(of: Dictionary, part: String, otherwise: Variant) -> Variant:
	var found = of.get(part)
	return found if typeof(found) == typeof(otherwise) else otherwise


## The last game is set up in the same way again. What is not among the choices any more is as at first.
func _restore(setup: Dictionary, last: Dictionary) -> void:
	if last.is_empty():
		return
	setup.preset = _part(last, "preset", "")
	for row in pages.reduce(func(all, each): return all + each.rows, []):
		var key: String = row.get("setting", row.get("computers", ""))
		var part := "settings" if row.has("setting") else "computers"
		var value = _part(last, part, {}).get(key)
		if _value_at(_values(row), value) >= 0:
			setup[part][key] = value
	var players = _part(last, "settings", {}).get("maxPlayers")
	if typeof(players) in [TYPE_INT, TYPE_FLOAT] and players >= 2 and players <= MAX_OPPONENTS + 1:
		setup.settings.maxPlayers = int(players)
	if hello.tankNames.any(func(each): return each[0] == _part(last, "tank", "")):
		setup.tank = last.tank
	if setup.has("public"):
		setup.public = _part(last, "public", false)
	if not setup.has("kinds"):
		return
	var kinds: Array = _part(last, "kinds", [])
	for i in mini(setup.kinds.size(), kinds.size()):
		if _kind_at(kinds[i]) >= 0:
			setup.kinds[i] = kinds[i]
	var teams: Array = _part(last, "teams", [])
	for i in mini(setup.teams.size(), teams.size()):
		if _value_at([0, 1], teams[i]) >= 0:
			setup.teams[i] = int(teams[i])


func _kind_at(kind: Variant) -> int:
	return hello.kindNames.find_custom(func(each): return kind is String and each[0] == kind)


func _set_public(on: bool) -> void:
	setup.public = on
	make()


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
	if visible and page == "news":
		return _scroll_news(event)
	if not visible or not SETUPS.has(page):
		return
	if not asking.is_empty() and event.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		return _drop_question()
	var by := Look.page_by(event)
	if by != 0:
		get_viewport().set_input_as_handled()
		turn_to(shown + by)


func _unhandled_input(event: InputEvent) -> void:
	# The lobby is left only with its button: the others wait there
	if visible and not page in ["home", "lobby"] and event.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		open({"new": "online", "mission": "tutorial", "help": "settings"}.get(page, "home"))


# The tutorial

func _tutorial() -> void:
	Lessons.fill(list, hello.missions, show_mission, make, open.bind("home"))


func show_mission(id: String) -> void:
	mission = id
	open("mission")


func _mission() -> void:
	Lessons.brief(list, hello.missions, mission, func(): learning.emit(mission), open.bind("tutorial"))


# What is new

func _news() -> void:
	list.add_child(Look.label("What's new", 30))
	news = RichTextLabel.new()
	news.name = "news"
	news.custom_minimum_size.y = 470
	news.add_theme_font_size_override("normal_font_size", 18)
	news.add_theme_color_override("default_color", Look.TEXT)
	news.add_theme_constant_override("line_separation", 4)
	if releases.is_empty():
		news.text = "Loading the changes…"
		reading.emit()
	for release in releases:
		_put(release.version, 24, Look.GOLD)
		_put("   %s\n" % release.date, 16, Look.SOFT)
		for group in release.groups:
			_put(group.title + "\n", 17, Look.BLUE)
			news.push_list(0, RichTextLabel.LIST_DOTS, false)
			for item in group["items"]:
				news.add_text(item + "\n")
			news.pop()
		news.add_text("\n")
	list.add_child(news)
	list.add_child(Look.button("Back", open.bind("home")))


func _put(text: String, size: int, color: Color) -> void:
	news.push_font_size(size)
	news.push_color(color)
	news.add_text(text)
	news.pop()
	news.pop()


## The address of the web game that joins a game.
static func link_to(code: String) -> String:
	return "%s/#/join/%s" % [load("res://main.gd").SITE, code]


func know_news(told: Array) -> void:
	releases = told
	if visible and page == "news":
		make()


## The arrows and a controller scroll the text, for Back is the only button of the page.
func _scroll_news(event: InputEvent) -> void:
	var bar := news.get_v_scroll_bar()
	var by := 0.0
	for each in [["ui_up", -60.0], ["ui_down", 60.0], ["ui_page_up", -400.0], ["ui_page_down", 400.0]]:
		if event.is_action_pressed(each[0], true):
			by = each[1]
	by = by if by != 0.0 else Look.page_by(event) * 400.0
	if by == 0.0:
		return
	get_viewport().set_input_as_handled()
	bar.value += by


# The weapons and the accessories

## All of them in the groups of the reference, and what is told of the chosen one over them.
func _weapons() -> void:
	list.add_child(Look.label("Weapons and accessories", 30))
	var all := ScrollContainer.new()
	all.custom_minimum_size.y = 480
	all.follow_focus = true
	all.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	var inside := MarginContainer.new()
	for side in ["left", "right", "top", "bottom"]:
		inside.add_theme_constant_override("margin_" + side, 6)
	inside.size_flags_horizontal = SIZE_EXPAND_FILL
	all.add_child(inside)
	var rows := VBoxContainer.new()
	rows.add_theme_constant_override("separation", 8)
	inside.add_child(rows)
	var about := Entry.new("Back to the weapons", true)
	about.custom_minimum_size.y = 540
	var back := Look.button("Back", open.bind("home"))
	var tell_of := func(id: String) -> void:
		all.visible = false
		back.visible = false
		about.tell(id)
	about.left.connect(func(id: String):
		about.close()
		all.visible = true
		back.visible = true
		Look.focus(rows.find_child("about " + id, true, false)))
	var groups := {}
	for id in Arsenal.items:
		groups.get_or_add(Arsenal.items[id].group, []).append(id)
	for group in groups:
		rows.add_child(Look.label(group, 20, Look.BLUE))
		var grid := GridContainer.new()
		grid.columns = 4
		rows.add_child(grid)
		for id in groups[group]:
			var each := Look.button(Arsenal.items[id].name, tell_of.bind(id))
			each.name = "about " + id
			each.alignment = HORIZONTAL_ALIGNMENT_LEFT
			each.size_flags_horizontal = SIZE_EXPAND_FILL
			each.custom_minimum_size.x = 200
			Arsenal.put(each, id)
			grid.add_child(each)
			about.ids.append(id)
	for each in [all, about, back]:
		list.add_child(each)


# The online games

func _online() -> void:
	list.add_child(Look.label("Online games", 30))
	var who := HBoxContainer.new()
	who.add_theme_constant_override("separation", 14)
	who.add_child(Look.label("Your name"))
	var written := Look.field(player_name, "Your name", 16, func(text: String): player_name = text; Settings.keep_this("name", text))
	written.name = "name"
	who.add_child(written)
	list.add_child(who)
	# The tank is the same for joining and for a new game
	var tanks: Array = hello.tankNames
	var tank: int = tanks.find_custom(func(each): return each[0] == setups["new"].tank)
	var take := func(by: int) -> void:
		setups["new"].tank = tanks[posmod(tank + by, tanks.size())][0]
		make()
	list.add_child(Look.stepper("Your tank", tanks[tank][1], take.bind(-1), take.bind(1)))
	var joining := HBoxContainer.new()
	joining.add_theme_constant_override("separation", 14)
	joining.add_child(Look.label("With a code"))
	var typed := Look.field(code, "ABC DEF", 80, func(text: String): code = text)
	typed.name = "code"
	typed.text_submitted.connect(func(_text): _join(code))
	joining.add_child(typed)
	var join := Look.button("Join", func(): _join(code))
	join.name = "join"
	joining.add_child(join)
	# The same code lets one only watch, also in the middle of a game
	var watch := Look.button("Watch", func(): _join(code, true))
	watch.name = "watch"
	joining.add_child(watch)
	list.add_child(joining)
	var around := ScrollContainer.new()
	around.custom_minimum_size.y = 230
	around.follow_focus = true
	around.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	games_box = VBoxContainer.new()
	games_box.size_flags_horizontal = SIZE_EXPAND_FILL
	games_box.add_theme_constant_override("separation", 8)
	around.add_child(games_box)
	list.add_child(around)
	_fill_games()
	_tell_line("")
	var below := HBoxContainer.new()
	below.add_theme_constant_override("separation", 14)
	below.add_child(Look.button("Back", open.bind("home")))
	if not seat.is_empty():
		var back := Look.button("Return to your game", func(): seated.emit("return"))
		back.name = "return"
		back.disabled = not connected
		below.add_child(back)
	var create := Look.button("Create a game", open.bind("new"))
	create.name = "create"
	create.size_flags_horizontal = SIZE_EXPAND_FILL
	create.add_theme_font_size_override("font_size", 24)
	below.add_child(create)
	list.add_child(below)
	if get_viewport().gui_get_focus_owner() == null:
		Look.focus_later(create)


## The public games are asked for again and again: only they are made again, so that what is being written stays.
func show_games(now) -> void:
	games = now
	if page == "online" and visible and is_instance_valid(games_box):
		var focused := get_viewport().gui_get_focus_owner()
		if focused != null and games_box.is_ancestor_of(focused):
			Look.remake(games_box, _fill_games)
			return
		for each in games_box.get_children():
			games_box.remove_child(each)
			each.queue_free()
		_fill_games()


func _fill_games() -> void:
	if games == null:
		games_box.add_child(Look.label("Loading public games…" if connected else "Connecting to the server…", 18, Look.SOFT))
		return
	if games.is_empty():
		var none := Look.label("There are no public games to join right now. Create one, and others can join it from here.", 18, Look.SOFT)
		none.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		games_box.add_child(none)
	for game in games:
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 14)
		var texts := VBoxContainer.new()
		texts.size_flags_horizontal = SIZE_EXPAND_FILL
		texts.add_theme_constant_override("separation", 0)
		texts.add_child(Look.label("%s   %d of %d players" % [game.host, game.players, game.settings.maxPlayers]))
		var about := Look.label("Starts in %d min at the latest · %s" % [maxi(1, ceili(game.startsIn / 60000.0)), describe(game.settings)], 15, Look.SOFT)
		about.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		texts.add_child(about)
		row.add_child(texts)
		var join := Look.button("Join", func(): _join(game.token))
		join.name = "join " + game.token
		row.add_child(join)
		games_box.add_child(row)


func _join(with: String, watches := false) -> void:
	var token := Online.code_in(with)
	if token.length() != 6:
		return _tell("The code of a game has six letters and digits.")
	if not connected:
		return _tell("There is no connection to the server.")
	_tell("")
	if watches:
		asked.emit({"type": "watch", "token": token})
		return
	asked.emit({"type": "join", "token": token, "name": _named(), "tank": setups["new"].tank})


func _named() -> String:
	var short := player_name.strip_edges()
	return short if short != "" else "Player"


## The settings in a few words: how the turns go and how long it is, and what differs from a usual game.
func describe(settings: Dictionary) -> String:
	var texts := PackedStringArray()
	for row in pages.reduce(func(all, each): return all + each.rows, []):
		if not row.has("setting"):
			continue
		var value = settings.get(row.setting)
		var at := _value_at(_values(row), value)
		if at < 0 or (not row.setting in ["turns", "rounds"] and _value_at([hello.online[row.setting]], value) == 0):
			continue
		texts.append("%s: %s" % [row.name, row.choices[at][1] if row.has("choices") else row.none if row.has("none") and value == 0 else "%d%s" % [value, row.get("unit", "")]])
	return " · ".join(texts)


## Tells what went wrong, or that a game has ended, on the page as it is.
func _tell(text: String) -> void:
	told = text
	ended = ""
	if is_instance_valid(telling):
		telling.text = text


func _tell_line(otherwise: String) -> void:
	telling = Look.label(told if told != "" else otherwise, 17, Color("ff9a8a") if told != "" or otherwise == "" else Look.SOFT)
	telling.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	list.add_child(telling)
	told = ""


## The lobby: who is there, the code for the others, and for the host the button that starts the game.
func _lobby() -> void:
	var host: bool = room.host != null and int(room.host) == self_id
	var top := HBoxContainer.new()
	top.add_theme_constant_override("separation", 18)
	var names := VBoxContainer.new()
	names.size_flags_horizontal = SIZE_EXPAND_FILL
	names.add_theme_constant_override("separation", 0)
	names.add_child(Look.label("The code of the game", 17, Look.SOFT))
	names.add_child(Look.label(Online.shown_code(room_code), 44, Look.GOLD))
	names.add_child(Look.label("This game is also listed under Online games." if room.public else "Only those who have the code can join.", 17, Look.SOFT))
	top.add_child(names)
	var copy := Look.button("Copy the link", func(): DisplayServer.clipboard_set(link_to(room_code)); _tell("The link was copied."))
	copy.name = "copy"
	copy.size_flags_vertical = SIZE_SHRINK_CENTER
	top.add_child(copy)
	list.add_child(top)
	list.add_child(Look.label("%d of %d players" % [room.players.size(), room.settings.maxPlayers], 18, Look.BLUE))
	var around := ScrollContainer.new()
	around.custom_minimum_size.y = 250
	around.follow_focus = true
	around.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	var players := VBoxContainer.new()
	players.size_flags_horizontal = SIZE_EXPAND_FILL
	players.add_theme_constant_override("separation", 7)
	around.add_child(players)
	list.add_child(around)
	for player in room.players:
		players.add_child(_seat(player, host))
	var about := Look.label(describe(room.settings), 16, Look.SOFT)
	about.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	list.add_child(about)
	clock = Look.label("", 17, Look.SOFT)
	list.add_child(clock)
	show_clock(starts_in)
	_tell_line("")
	var below := HBoxContainer.new()
	below.add_theme_constant_override("separation", 14)
	below.add_child(Look.button("Leave the game", func(): seated.emit("leave")))
	var start := Look.button("Start the game" if host else "%s starts the game." % Board._name(room, room.host), func(): asked.emit({"type": "start"}))
	start.name = "start"
	start.disabled = not host or room.players.size() < 2 or not connected
	start.size_flags_horizontal = SIZE_EXPAND_FILL
	start.add_theme_font_size_override("font_size", 24)
	below.add_child(start)
	list.add_child(below)


func _seat(player: Dictionary, host: bool) -> HBoxContainer:
	var id := int(player.id)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 12)
	var shown_name: String = player.name + (" (you)" if id == self_id else "") + ("" if player.connected else "   Disconnected")
	var label := Look.label(shown_name, 21, Field.COLORS[id % Field.COLORS.size()].lightened(0.25))
	label.size_flags_horizontal = SIZE_EXPAND_FILL
	row.add_child(label)
	if room.settings.teams != "none":
		var team := int(player.team)
		var change := Look.button(Board.TEAMS[team], func(): asked.emit({"type": "team", "team": 1 - team}))
		change.name = "team %d" % id
		change.icon = load("res://teams/%s.svg" % Board.TEAMS[team].to_lower())
		change.add_theme_constant_override("icon_max_width", 20)
		change.custom_minimum_size.x = 150
		change.disabled = id != self_id
		change.add_theme_color_override("font_disabled_color", Look.TEXT)
		change.add_theme_color_override("icon_disabled_color", Color.WHITE)
		row.add_child(change)
	if id != self_id:
		var mute := Look.button("Unmute" if player.get("muted", false) else "Mute", func(): muting.emit(id))
		mute.name = "mute %d" % id
		row.add_child(mute)
		if host:
			var remove := Look.button("Remove", func(): asked.emit({"type": "kick", "id": id}))
			remove.name = "remove %d" % id
			row.add_child(remove)
	return row


func show_clock(seconds: int) -> void:
	starts_in = seconds
	if page != "lobby" or not is_instance_valid(clock):
		return
	var left := "%d:%02d" % [seconds / 60, seconds % 60]
	clock.text = "There is no connection to the server. Connecting again…" if not connected \
		else "The game starts by itself in %s, or when the room is full." % left if room.players.size() > 1 else "If nobody else joins, this game is closed in %s." % left
