extends SceneTree
## The pages around the field at their fullest: ten players with long names and large sums, everything in the shop bought,
## and windows of several shapes. All of it is on the screen, and all of it is reached with the arrows or a controller,
## which go to nothing behind a list. The rules run beside it, so node godot/rules.mjs comes first. Run with:
## godot --headless --path godot --script pages_test.gd

## In the units of the pages, which are as large in every window: 16:9, 21:9 and 4:3.
const SHAPES := [Vector2i(1280, 720), Vector2i(1680, 720), Vector2i(1280, 960)]
const LONG := "WWWWWWWWWWWWWWWW"

var main: Node
var checked := 0
var failed := 0


func _initialize() -> void:
	Settings.keep = false
	main = load("res://main.tscn").instantiate()
	root.add_child(main)
	# No server is asked for anything
	main.link.server = "ws://localhost:1"
	_test.call_deferred()


func _test() -> void:
	AudioServer.set_bus_mute(0, true)
	root.size = SHAPES[0]
	await _until(func(): return not main.menu.hello.is_empty() and main.menu.waits == "", "the rules have started", 15)
	await _menus()
	await _lobby()
	await _results()
	await _shop()
	await _round()
	print("%d things checked, %d failed" % [checked, failed])
	quit(1 if failed > 0 else 0)


func _menus() -> void:
	var menu: Menu = main.menu
	for page in ["home", "settings", "help", "weapons", "news", "tutorial", "solo", "hotseat", "new", "online"]:
		root.gui_release_focus()
		menu.connected = true
		menu.games = []
		menu.open(page)
		await _fits("the page " + page, menu)
		_reaches("the page " + page, menu)
	menu.open("new")
	menu.preset_problem = "A preset needs a name."
	menu.make()
	await _fits("a new game with a problem", menu)
	# The page is made again at the moment the window changes
	for mission in menu.hello.missions:
		root.size = SHAPES[2]
		await _frames(4)
		menu.show_mission(mission.id)
		root.size = SHAPES[0]
		await _frames(6)
		_check(_on_screen(menu.panel), "the mission %s is on the screen after the window has changed" % mission.id)


func _players(count: int) -> Array:
	return range(count).map(func(i): return {"id": i, "name": LONG if i % 2 == 0 else "Player number %d" % i, "connected": i != 3, "tank": "tank",
		"team": i % 2, "money": 1234567, "score": 9876543 - i * 1234567, "wins": 10 - i, "interest": 0})


func _lobby() -> void:
	var menu: Menu = main.menu
	menu.room = {"host": 0, "public": true, "players": _players(10), "settings": menu.hello.online.merged({"maxPlayers": 10, "teams": "standard",
		"walls": "wraparound", "rounds": 100, "turns": "synchronous", "cash": 1000000, "scoring": "greedy"}, true)}
	menu.room_code = "wmwmwm"
	menu.open("lobby")
	await _fits("the lobby", menu)
	_reaches("the lobby", menu)
	menu.open("home")
	menu.connected = false


## The results are told as main.gd does, which stands still meanwhile.
func _results() -> void:
	main.set_process(false)
	main.menu.visible = false
	var board: Board = main.board
	var told := {"phase": "playing", "round": 1, "host": 0, "again": null, "shop": null, "players": _players(10),
		"settings": main.menu.hello.online.merged({"maxPlayers": 10, "rounds": 3}, true)}
	board.me = 1
	board.gap = false
	board.tell(told, "", "", false, {}, 0)
	told = told.duplicate(true)
	told.players[0].score += 1500
	told.players[1].score -= 200
	board.tell(told, "", "", false, {"round": 1, "winner": 0, "team": null}, 0)
	await _fits("the result of a round", board)
	_check(_shows(board, "+$1,500") and _shows(board, "$-200"), "what the round gave is told")
	_check(_shows(board, "Player number 1 (you)"), "and which of them the player is")
	# After a lost connection it is not known how the second round began
	told = told.duplicate(true)
	told.round = 2
	board.gap = true
	board.tell(told, "", "", false, {}, 0)
	told = told.duplicate(true)
	told.players[0].score += 700
	board.tell(told, "", "", false, {"round": 2, "winner": 0, "team": null}, 0)
	_check(not _shows(board, "+$700") and _shows(board, LONG + " won the round."), "a part of what a round gave is not told as all of it")
	board.me = -1
	board.hosts = true
	told.phase = "finished"
	told.again = {"chosen": range(10), "joined": [], "time": 9000}
	board.tell(told, "", "", false, {}, 9)
	await _fits("the end of a hotseat game", board)
	_reaches("the end of a hotseat game", board)
	board.hosts = false
	board.tell({}, "", "", false, {}, 0)
	root.gui_release_focus()
	main.menu.visible = true
	main.set_process(true)


func _shop() -> void:
	var menu: Menu = main.menu
	var player: Player = main.player
	menu.open("solo")
	await _frames(3)
	menu.setup.settings.merge({"cash": 1000000, "rounds": 2, "maxPlayers": 10, "freeMarket": true, "tunnelling": true}, true)
	menu.setup.more = {"seed": 11}
	main._start_solo(menu.setup)
	await _until(func(): return player.shop.visible, "the shop is open", 10)
	await _frames(3)
	for page in player.shop.pages:
		for item in page.rows:
			main.rules.send({"type": "buy", "weapon": item.id})
	await _until(func(): return player.count("contact-trigger") > 0 and player.count("missile") > 0, "everything is bought", 5)
	await _frames(10)
	await _fits("the shop", player.shop)
	_reaches("the shop", player.shop)
	var pages: Array = player.shop.pages.duplicate(true)
	pages[0].rows[0].market = {"list": 1000, "way": 1}
	player.shop.tell(pages)
	var row: Dictionary = player.shop.rows[pages[0].rows[0].id]
	_check(row.trend.text == "▲" and row.sells.text.begins_with("sells $"), "with Free Market it tells how the price is, and what an item sells for")
	for kind in ["menu", "help", "leave", "reassign"]:
		player._open(kind)
		await _fits("the list %s over the shop" % kind, player.sheet)
		_check(player.sheet_kind == kind, "the list %s stays open over the shop" % kind)
		_reaches("the list %s over the shop" % kind, player.sheet)
	player.close()
	await _frames(2)
	_check(root.gui_get_focus_owner() == player.shop.done, "Ready has the focus again after them")


func _round() -> void:
	var player: Player = main.player
	main.rules.send({"type": "ready"})
	await _until(func(): return main.room.phase == "playing" and player._defending(), "the Auto Defense turn begins", 10)
	await _until(func(): return player.sheet_kind == "inventory", "which opens the inventory", 3)
	var first := root.gui_get_focus_owner() as Button
	_check(first != null and first.text.ends_with("engage"), "with the focus on a shield")
	_check(_shows(player.sheet, "Raise your shields now, then press Done."), "it tells what to do")
	_check(player.clock.text == str(main._seconds()), "and how long there is for it")
	for kind in ["inventory", "weapon", "menu", "reassign", "massKill", "leave", "help"]:
		player._open(kind)
		await _fits("the list %s of a round" % kind, player.sheet)
		_reaches("the list %s of a round" % kind, player.sheet)
	player._open("inventory")
	var above := int(player.weapons.parachutes.threshold)
	_button(player.sheet, "more Parachutes open above a damage of").pressed.emit()
	await _until(func(): return int(player.weapons.parachutes.threshold) == above + 1, "the damage that a parachute opens above is set", 3)
	main.field.traces.traces["one"] = {"owner": 0, "part": false, "lines": []}
	player._open("menu")
	_button(player.sheet, "Clear the traces").pressed.emit()
	_check(main.field.traces.traces.is_empty() and not player.is_open(), "the traces are cleared")

	# The widest there is in the bar: an online game, a long name, and a system that needs a target
	player._open("menu")
	await _until(func(): return main.paused, "the game stands still", 2)
	# The rules tell how it stood when they stopped, which would take the place of what is set here
	await create_timer(0.5, true, false, true).timeout
	player.online = true
	player.guidance = "ballistic-guidance"
	player.weapons.selected = "heavy-riot-bomb"
	for each in player.room.players:
		each.name = LONG
	for mine in [true, false]:
		player.room.defense = null
		player.room.turn = {"player": float(player.self_id if mine else 1), "time": 30000.0}
		for shape in SHAPES:
			root.size = shape
			await _frames(5)
			var turn := "Your turn · %d" % player.seconds if mine else LONG + " is aiming"
			_check(_on_screen(player.parts.menu), "the whole bar is on the screen at %s" % shape)
			var told: String = player.under.text if player.under.visible else player.parts.turn.text + player.parts.clock.text
			_check(told == turn, "it is told whose turn it is at %s: %s" % [shape, told])
			var label: Label = player.under if player.under.visible else player.parts.turn
			_check(_on_screen(label) and _width(label) <= label.size.x + 1.0, "and it is not cut")
	root.size = SHAPES[0]
	player.online = false
	player.close()

	# The menu over the end of a hotseat game, whose buttons are behind it
	await _until(func(): return not main.paused, "the game goes on", 2)
	main.set_process(false)
	var told: Dictionary = main.room.duplicate(true)
	told.merge({"phase": "finished", "turn": null, "again": {"chosen": range(10), "joined": [], "time": 9000}}, true)
	main.board.hosts = true
	main.board.tell(told, "", "", false, {}, 9)
	await _frames(3)
	player._open("menu")
	await _frames(3)
	_reaches("the menu over the results", player.sheet)


func _width(label: Label) -> float:
	return label.get_theme_font("font").get_string_size(label.text, HORIZONTAL_ALIGNMENT_LEFT, -1, label.get_theme_font_size("font_size")).x


## Everything on it that is not in a list that scrolls is inside of the window, in each shape of it.
func _fits(what: String, page: Control) -> void:
	for shape in SHAPES:
		root.size = shape
		await _frames(5)
		var out := page.find_children("*", "Control", true, false).filter(func(each):
			return (each is Button or each is Label or each is PanelContainer) and each.is_visible_in_tree() and not _scrolls(each) and not _on_screen(each))
		_check(out.is_empty() and _on_screen(page), "%s fits at %s%s" % [what, shape, "" if out.is_empty() else ": " + str(out[0])])
	root.size = SHAPES[0]
	await _frames(5)


func _scrolls(control: Node) -> bool:
	while control != null and not control is ScrollContainer:
		control = control.get_parent()
	return control != null


func _on_screen(control: Control) -> bool:
	return root.get_visible_rect().grow(0.5).encloses(control.get_global_transform_with_canvas() * Rect2(Vector2.ZERO, control.size))


## From what has the focus the arrows go to every button that can be pressed, and to none that is not of the page.
func _reaches(what: String, page: Control) -> void:
	var first := root.gui_get_focus_owner()
	_check(first != null and page.is_ancestor_of(first), "%s has the focus" % what)
	if first == null:
		return
	var reached: Array[Control] = [first]
	var at := 0
	while at < reached.size():
		for side in [SIDE_LEFT, SIDE_TOP, SIDE_RIGHT, SIDE_BOTTOM]:
			var next := reached[at].find_valid_focus_neighbor(side)
			if next != null and not next in reached:
				reached.append(next)
		at += 1
	var missed := page.find_children("*", "Control", true, false).filter(func(each):
		return each.is_visible_in_tree() and each.focus_mode == Control.FOCUS_ALL and not each in reached and not (each is Button and each.disabled))
	_check(missed.is_empty(), "everything of %s is reached%s" % [what, "" if missed.is_empty() else ", but not " + String(missed[0].name)])
	_check(reached.all(func(each): return page.is_ancestor_of(each)), "and nothing behind %s" % what)


func _shows(page: Control, text: String) -> bool:
	return page.find_children("*", "Label", true, false).any(func(each): return each.text == text and not each.is_queued_for_deletion())


func _button(page: Control, id: String) -> Button:
	return page.find_child(id.validate_node_name(), true, false)


func _frames(count: int) -> void:
	for i in count:
		await process_frame


func _until(done: Callable, what: String, seconds: float) -> void:
	var end := Time.get_ticks_msec() + seconds * 1000.0
	while not done.call() and Time.get_ticks_msec() < end:
		await process_frame
	_check(done.call(), what)


func _check(right: bool, what: String) -> void:
	checked += 1
	if not right:
		failed += 1
		printerr("Not so: ", what)
