class_name Menu
extends Control
## The pages outside a game: the main menu, the settings of a new single player game and the settings of this computer.
## The words are those of the web game (client/views/homeMenu.ts, Solo.tsx, Online.tsx, NewGame.tsx, Play.tsx and
## components/LobbySettings.tsx).

signal started(setup: Dictionary)
## In the online games: a message for the server, and what is done with the seat: "return" to it, or "leave" it.
signal asked(message: Dictionary)
signal seated(does: String)
## The player mutes another, or no longer does.
signal muting(id: int)

const MAX_OPPONENTS := 9

var page := "home"
var hello := {}
## The settings of the room as the rules told them, what each opponent is, the options of the computers, the team of each
## tank, and the tank of the player.
var setup: Dictionary:
	get:
		return setups["new" if page == "new" else "solo"]
	set(to):
		setups["solo"] = to
## That of single player and that of a new online game, which has no computers.
var setups := {"solo": {}, "new": {}}
## What the page of the online games shows: the public games, whether the server is there, and the seat to return to.
var games = null
var connected := false
var seat := {}
var player_name := ""
var code := ""
var games_box: VBoxContainer
var telling: Label
var told := ""
## The room of the lobby, the player in it, its code, and how long it is still open, in seconds.
var room := {}
var self_id := 0
var room_code := ""
var starts_in := 0
var clock: Label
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
	setups["new"] = {"settings": told.online.duplicate(), "computers": told.computers.duplicate(), "tank": told.tankNames[0][0], "public": false}
	player_name = Settings.kept("name", "Player")
	_restore(setups["solo"], Settings.last_game())
	_restore(setups["new"], Settings.kept("last", {}))
	# What could not be chosen before is the first now
	get_viewport().gui_release_focus()
	make()


func make() -> void:
	name_of_game.add_theme_font_size_override("font_size", {"home": 130, "settings": 64}.get(page, 34))
	list.custom_minimum_size.x = 640 if page in ["home", "settings"] else 860
	var down := scroll.scroll_vertical if is_instance_valid(scroll) else 0
	Look.remake(list, {"home": _home, "solo": _solo, "settings": _settings, "online": _online, "new": _solo, "lobby": _lobby}[page])
	if page in ["solo", "new"]:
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
	_entry("Online games", "Play against others, each on a device of their own.", open.bind("online"), hello.is_empty())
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
		if page == "solo" or row.has("setting"):
			_row(rows, row)

	var why := uneven() if page == "solo" else ""
	if why != "":
		list.add_child(Look.label(why, 17, Color("ff9a8a")))
	if page == "new":
		_tell_line("The settings cannot be changed after the game has been created.")
	var below := HBoxContainer.new()
	below.add_theme_constant_override("separation", 14)
	var start := Look.button("Start single player" if page == "solo" else "Start an online game", _start)
	start.name = "start"
	start.disabled = why != "" or (page == "new" and not connected)
	start.size_flags_horizontal = SIZE_EXPAND_FILL
	start.add_theme_font_size_override("font_size", 24)
	for each in [Look.button("Back", open.bind("home" if page == "solo" else "online")), Look.button("Defaults", _defaults), start]:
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
	if page == "new":
		var anyone: bool = setup.public
		rows.add_child(Look.stepper("Who can join", "Anyone" if anyone else "Those with the code", _set_public.bind(false), _set_public.bind(true), anyone, not anyone))
		rows.add_child(Look.label("Anyone can find this game in Online games." if anyone else "This game is private and can be joined with its code.", 17, Look.SOFT))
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
	if page == "new":
		Settings.keep_this("last", {})
	else:
		Settings.keep_game({})
	know(hello)


## The last game is set up in the same way again. What is not among the choices any more is as at first.
func _restore(setup: Dictionary, last: Dictionary) -> void:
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
	if setup.has("public"):
		setup.public = last.get("public") == true
		return
	for i in setup.kinds.size():
		if i < last.get("kinds", []).size() and _kind_at(last.kinds[i]) >= 0:
			setup.kinds[i] = last.kinds[i]
	for i in setup.teams.size():
		if i < last.get("teams", []).size() and _value_at([0, 1], last.teams[i]) >= 0:
			setup.teams[i] = int(last.teams[i])


func _kind_at(kind: Variant) -> int:
	return hello.kindNames.find_custom(func(each): return each[0] == kind)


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
	if not visible or not page in ["solo", "new"]:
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
	# The lobby is left only with its button: the others wait there
	if visible and not page in ["home", "lobby"] and event.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		open("online" if page == "new" else "home")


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
		create.grab_focus.call_deferred()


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
	var copy := Look.button("Copy the link", func(): DisplayServer.clipboard_set("https://scorch.mobile/#/join/" + room_code); _tell("The link was copied."))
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
