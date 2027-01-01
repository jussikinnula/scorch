extends Node
## The game: a menu, and single player by the rules that run beside it (rules.gd). Or, when it is told so, a screen of a
## hotseat game, or a spectator of any game, on the server of the web game. It shows what the rules or the server tell
## (docs/PROTOCOL.md). What it is told to do comes after "--" on the command line, or in the address of the page, see
## README.md.

const PROTOCOL_VERSION := 54
## How long the server is waited for before it is tried again, in seconds.
const PATIENCE := 4.0
## How many times the rules are started again by themselves.
const RESTARTS := 5
## Where the players of a watched game join.
## Where the web game is, in which the others join.
const SITE := "https://scorch.mobile/play"

var socket := WebSocketPeer.new()
var options := {"server": "ws://localhost:4101", "watch": "", "players": "", "picture": "", "after": "5", "frames": "", "page": "", "sound": "1", "hotseat": "", "solo": "", "field": "", "quality": "", "api": ""}
var room := {}
var code := ""
var problem := ""
## Whether the server has answered, how long it has been waited for, and how many times it has been tried.
var answered := false
var waited := 0.0
var tries := 0
var settings_sent := false
var smooth := ""
## The result of the round that is over, and when the state of the room was told, for the clocks in it.
var result := {}
var told_at := 0

## Whether this is the game with its menu, and not a screen of a server.
var native := true
var rules := Rules.new()
## Whether the rules have told what they are, how many times they were started again, and what they follow of an online game.
var greeted := false
var restarts := 0
var followed := {}
var menu := Menu.new()
var player := Player.new()
## The connection of the online games, and whether one of them is on. The seat is the place in it: the room, the key of
## the player and the code, with which it is returned to after a lost connection or another start of the program.
var link := Online.new()
var online := false
var seat := {}
## Those the player has muted on this computer alone: by the id the name they had, for another can get the same id.
var muted := {}
var told_room := {}
var again := false
## The code of the game that is watched from the menu, or nothing, and the one that was asked for last.
var watched := ""
var watching := ""
## The hotseat game this computer is the screen of: its room and the key of its host, or nothing.
var hosting := {}
## Whether it is being returned to: then it keeps its settings.
var returns := false
## The mission of the tutorial that is played, as the rules told it last: its id, how it stands, and how long ago it ended.
var mission := {}
var mission_told := Lessons.Told.new()
var since_list := 0.0
## How the connection is on the page that is open.
var link_shown := [false, ""]
## The setup of the single player game that is played, or nothing in the menu.
var setup := {}

## Whether the game is paused, since when, and how many times the usual pace it goes at when it is not.
var paused := false
var paused_at := 0
var pace := 1.0

## How the round began and what has changed in its dirt since, for the field to be shown in the other way.
var beginning := {}
var changed: Array = []
## The field with depth and the flat one, by whether they have depth: the one that is not shown is out of the tree.
var fields := {}

## How long the end of a mission is seen on the field before it is told, in seconds.
const MISSION_END := 1.2

## A round has begun: its field was told.
signal begun

@onready var field := $Field
@onready var status: Label = $Over/Status
@onready var board: Board = $Over/Board


func _ready() -> void:
	var given := OS.get_cmdline_user_args()
	if OS.has_feature("web"):
		# In a browser they are in the address: ?server=ws://localhost:4101&watch=abc123
		given = str(JavaScriptBridge.eval("location.search.slice(1)")).uri_decode().split("&", false)
		options.server = str(JavaScriptBridge.eval("location.origin.replace(/^http/, 'ws')"))
	for argument in given:
		var parts := argument.trim_prefix("--").split("=", true, 1)
		if parts.size() == 2 and options.has(parts[0]):
			options[parts[0]] = parts[1]
	# A screen is asked for by any of the options that only it has. A browser has no program beside it
	var given_names := Array(given).map(func(argument): return argument.trim_prefix("--").get_slice("=", 0))
	native = not OS.has_feature("web") and not ["hotseat", "watch", "server", "players", "page"].any(func(each): return each in given_names)
	if options.page == "" and not native:
		options.page = _page(options.server)
	Settings.keep = Settings.keep and options.picture == "" and options.solo == "" and options.frames == ""
	Settings.restore()
	# The field with depth needs the renderer of the desktop
	Settings.can_depth = RenderingServer.get_current_rendering_method() != "gl_compatibility"
	if options.field != "" or not native:
		Settings.values.depth = options.field == "depth"
	if Settings.QUALITIES.has(options.quality):
		Settings.values.quality = options.quality
	elif options.picture != "" or options.frames != "":
		# What is compared with another picture or time is not to change by itself
		Settings.values.quality = "high"
	_look_at_field()
	# The engine has Enter and the space bar for this, but no button of a controller
	for each in [["ui_accept", JOY_BUTTON_A], ["ui_cancel", JOY_BUTTON_B]]:
		var press := InputEventJoypadButton.new()
		press.button_index = each[1]
		InputMap.action_add_event(each[0], press)
	# Pictures are taken in silence
	field.sounds.mute(options.sound == "0" or options.picture != "")
	if native:
		_open_menu()
	else:
		_connect()
	if options.picture != "":
		_take_picture()
	if options.frames != "":
		_tell_frames()


func _open_menu() -> void:
	field.visible = false
	player.field = field
	player.visible = false
	player.wanted.connect(_send)
	player.left.connect(_after_game.bind("leave"))
	player.pausing.connect(_pause)
	board.chosen.connect(_after_game)
	board.removes.connect(func(id): _send({"type": "kick", "id": id}))
	menu.started.connect(_start_solo)
	menu.asked.connect(_ask)
	menu.seated.connect(_sit)
	menu.muting.connect(_mute)
	menu.mending.connect(_mend)
	player.muting.connect(_mute)
	player.learning.connect(_go_on)
	menu.learning.connect(_start_mission)
	menu.reading.connect(func(): rules.send({"type": "rules:news"}))
	if options.api != "":
		link.server = options.api
	Demo.ask = rules.send
	seat = Settings.kept("seat", {})
	seat = seat if seat.get("room") is String and seat.get("playerKey") is String else {}
	menu.seat = seat
	var kept: Dictionary = Settings.kept("hosting", {})
	menu.host_seat = kept if kept.get("room") is String and kept.get("hostKey") is String else {}
	# The lists of the player open over the results of a round
	$Over.add_child(mission_told)
	$Over.add_child(player)
	$Over.add_child(menu)
	if field is DepthField and Settings.kept("drawn", "") != _version():
		menu.waits = "The first start takes a while: the graphics are made ready."
	menu.open("home")
	rules.start()
	_warm_up()


## Shows the field with depth or flat, as the settings tell. In the middle of a round it waits until nothing moves.
func _look_at_field() -> void:
	var deep: bool = Settings.values.depth and Settings.can_depth
	if deep == field is DepthField or not field.is_quiet():
		return
	var old: Field = field
	fields[not deep] = old
	if not fields.has(deep):
		fields[deep] = DepthField.new() if deep else Field.new()
		fields[deep].dirt_shader = old.dirt_shader
	var next: Field = fields[deep]
	next.names = old.names
	next.types = old.types
	next.teams = old.teams
	next.visible = old.visible
	# What is heard goes on
	var sounds := old.sounds
	var heard := sounds.music.get_playback_position() if sounds.music != null else 0.0
	old.remove_child(sounds)
	if next.sounds != sounds:
		next.sounds.free()
		next.sounds = sounds
	var at := old.get_index()
	remove_child(old)
	add_child(next)
	move_child(next, at)
	if sounds.get_parent() == null:
		next.add_child(sounds)
	if sounds.music != null:
		sounds.music.play(heard)
	field = next
	player.field = next
	if not beginning.is_empty():
		next.restore(beginning, changed, old.tanks)
		next.trees.take(old.trees)
		next.wrecks.take(old.wrecks)
		next.soil.take(old.soil)
		next.traces.all = old.traces.all
		next.traces.traces = old.traces.traces
		next.marks.bubbles = old.marks.bubbles
		next.marks.walls = old.marks.walls
		if not room.is_empty():
			next.blow(room.wind)


func _start_solo(chosen: Dictionary) -> void:
	menu.problem = ""
	setup = chosen.duplicate(true)
	online = false
	board.gap = false
	_tell_kind()
	room = {}
	result = {}
	menu.visible = false
	player.start(menu.hello)
	rules.send({"type": "rules:start", "settings": setup.settings, "kinds": setup.kinds, "tank": setup.tank,
		"computers": setup.computers, "teams": setup.teams.map(func(team): return int(team))}.merged(setup.get("more", {})))


## A mission of the tutorial: a game of its own, on a field the rules set up for it.
func _start_mission(id: String) -> void:
	_pause(false)
	menu.problem = ""
	pace = 1.0
	_keep_pace()
	setup = {"mission": id}
	mission = {"id": id}
	online = false
	_tell_kind()
	room = {}
	result = {}
	menu.visible = false
	field.sounds.quiet()
	player.start(menu.hello)
	rules.send({"type": "rules:mission", "id": id, "tank": menu.setups["solo"].tank})


func _go_on(what: String) -> void:
	var id: String = mission.id
	var next := Lessons.after(menu.hello.missions, id)
	if what == "again":
		return _start_mission(id)
	_leave("tutorial" if what == "missions" else "mission" if next != "" else "solo")
	if what == "next" and next != "":
		menu.show_mission(next)


func _hear_mission(message: Dictionary) -> void:
	if message.type == "rules:mission":
		mission.started = true
		var spot = message.get("spot")
		player.mission = {"title": Lessons.title(menu.hello.missions, message.id), "told": "", "done": false,
			"next": Lessons.after(menu.hello.missions, message.id) != "", "spot": Vector2(spot.x, spot.y) if spot != null else null}
		return
	mission.merge(message, true)
	if message.outcome == "won":
		Lessons.mark(mission.id)


## What is told of the mission: over the field while it is played, and at its end in a list with what comes next. The end
## is that of the mission, or that of its round when that was over before.
func _look_at_mission(delta: float) -> void:
	var played: bool = mission.get("started", false) and mission.has("outcome") and not room.is_empty()
	var ended: bool = played and (mission.outcome != "playing" or room.phase == "finished")
	mission_told.visible = played and not ended and room.phase == "playing"
	if mission_told.visible:
		mission_told.tell({"title": player.mission.title, "objective": Lessons.mission(menu.hello.missions, mission.id).objective,
			"progress": mission.progress, "feedback": mission.feedback})
	if not ended or player.is_open() or not field.is_quiet():
		return
	mission.since = mission.get("since", 0.0) + delta
	if mission.since < MISSION_END:
		return
	player.mission.done = mission.outcome == "won"
	player.mission.told = mission.won if mission.won != null else mission.feedback if mission.feedback != null else "The round is over."
	player._open("mission")


## The game stands still while its menu is open: the rules stop their clock, and what is seen and heard stops with it.
func _pause(on: bool) -> void:
	# The arrows and a controller stay in the list that is open over the results
	board.focus_behavior_recursive = Control.FOCUS_BEHAVIOR_DISABLED if player.is_open() else Control.FOCUS_BEHAVIOR_INHERITED
	if not on:
		# The list that was closed had the focus
		board.refocus.call_deferred()
	# A server waits for nobody
	if on == paused or setup.is_empty() or online:
		return
	paused = on
	rules.send({"type": "rules:pause", "paused": on})
	if on:
		paused_at = Time.get_ticks_msec()
	else:
		# The times that count down have as much left as they had
		var gone := Time.get_ticks_msec() - paused_at
		told_at += gone
		player.reloaded_at += gone
	field.sounds.hold_still(on)
	_keep_pace()


func _keep_pace() -> void:
	Engine.time_scale = 0.0 if paused else pace


func _leave(page := "home", why := "") -> void:
	_pause(false)
	rules.send({"type": "rules:end"})
	pace = 1.0
	_keep_pace()
	setup = {}
	mission = {}
	mission_told.visible = false
	room = {}
	result = {}
	field.visible = false
	field.sounds.quiet()
	player.visible = false
	board.tell({}, "", "", false, {}, 0)
	menu.open(page, why)


func _after_game(what: String) -> void:
	match what:
		"start":
			_send({"type": "start"})
		"new":
			_send({"type": "lobby"})
		"again":
			# The room of single player is full, so the next game starts by itself. That of an online game may not be
			again = online
			_send({"type": "lobby"})
		"settings":
			_leave("solo")
		"leave":
			if not hosting.is_empty():
				_stop_hosting("")
			elif watched != "":
				link.send({"type": "leave"})
				_stop_watching("")
			elif online:
				_sit("leave")
			else:
				_leave()


func _exit_tree() -> void:
	rules.stop()
	for each in fields.values():
		if not each.is_inside_tree():
			each.free()


## Draws a field behind the menu for a moment, so that what a round is drawn with is ready before the first one begins.
func _warm_up() -> void:
	if not field is DepthField:
		return
	# The first time on a computer its shaders are compiled, on a Mac for some seconds in which nothing moves. So the
	# menu is drawn before that, and tells of it
	for i in 3:
		await get_tree().process_frame
	if not room.is_empty() or not field is DepthField:
		_warmed_up()
		return
	Tanks.prepare()
	var warmed: DepthField = field
	warmed.visible = true
	warmed.rest(true)
	var began := Time.get_ticks_msec()
	warmed.start({"width": 1280, "height": 720, "wind": 0, "terrain": range(1280).map(func(_x): return [500, 720]),
		"tanks": [{"id": 0, "x": 640, "y": 500, "angle": 60, "energy": 100, "shield": 100, "shieldMax": 100}]})
	warmed.beams.add(Vector2.ZERO, Vector2.RIGHT, "laser")
	for i in 3:
		await get_tree().process_frame
	# The engine does not tell when its threads are done. A computer that was slow until now gets more time for them, and a
	# game that begins meanwhile does not wait
	var until := 2 * Time.get_ticks_msec() - began
	while Time.get_ticks_msec() < until and room.is_empty() and field == warmed:
		await get_tree().process_frame
	warmed.rest(false)
	for i in 4:
		await get_tree().process_frame
	Settings.keep_this("drawn", _version())
	_warmed_up()
	# A game may have been started meanwhile
	if room.is_empty():
		field.visible = false


## The menu no longer tells of the wait.
func _warmed_up() -> void:
	if menu.waits == "":
		return
	menu.waits = ""
	if menu.visible and menu.page == "home":
		menu.make()


func _version() -> String:
	return ProjectSettings.get_setting("application/config/version")


func _connect() -> void:
	waited = 0.0
	tries += 1
	socket = WebSocketPeer.new()
	# The field of a round is larger than the 64 kB that a message can be by default when its dirt is full of holes
	socket.inbound_buffer_size = 1 << 20
	if socket.connect_to_url("%s/ws?protocol=%d" % [options.server, PROTOCOL_VERSION]) != OK:
		problem = "The address of the server is wrong: %s" % options.server


func _process(delta: float) -> void:
	_look_at_field()
	_judge_graphics()
	if native:
		_play(delta)
		return
	socket.poll()
	while socket.get_available_packet_count() > 0:
		var message = JSON.parse_string(socket.get_packet().get_string_from_utf8())
		if message is Dictionary:
			_receive(message)
	if answered and socket.get_ready_state() == WebSocketPeer.STATE_CLOSED and problem == "":
		problem = "The connection to %s was lost" % options.server
	# The server may be started after this screen
	waited += delta
	if not answered and problem == "" and waited > PATIENCE:
		_connect()
	status.text = _status() + smooth
	board.tell(room, code, options.page, options.watch != "", result if field.is_quiet() else {}, _seconds())
	if not room.is_empty():
		field.sounds.play_music(_track())


## Tells Auto of the settings how fast this computer draws the field. A window that is not used may be drawn seldom, and
## without a screen nothing is drawn.
func _judge_graphics() -> void:
	if Settings.values.quality != "auto" or DisplayServer.get_name() == "headless":
		return
	if not field.is_visible_in_tree() or (field is DepthField and field.resting) or not get_window().has_focus():
		Settings.auto.pause()
		return
	if Settings.auto.last < 0.0:
		Settings.auto.know_screen(DisplayServer.screen_get_refresh_rate(get_window().current_screen))
	if Settings.auto.frame(Time.get_ticks_usec() / 1000.0):
		print("The graphics are %s now, for this computer draws slowly" % Settings.auto.level)


func _play(delta: float) -> void:
	_play_online(delta)
	for message in rules.poll():
		match message.type:
			"rules:hello":
				print("Ready in %d ms, the rules in %s" % [Time.get_ticks_msec(), Rules.command()[0].get_file()])
				var first := menu.hello.is_empty()
				# When they were started again, what has been chosen in the menu stays
				if first:
					menu.know(message)
				greeted = int(message.protocol) == PROTOCOL_VERSION
				if not greeted:
					rules.problem = "The rules speak version %d of the protocol, this game %d" % [message.protocol, PROTOCOL_VERSION]
				elif first and options.solo != "":
					_start_by_option()
			"rules:problem":
				printerr("The rules: ", message.text)
			"rules:scene":
				if is_instance_valid(Demo.shown):
					Demo.shown.receive(message)
			"rules:news":
				menu.know_news(message.releases)
			"rules:mission", "rules:standing":
				if not mission.is_empty() and (message.type == "rules:mission" or mission.get("started", false)):
					_hear_mission(message)
			_ when not mission.is_empty() and not mission.get("started", false):
				# Of the game before it, also when the same mission is played again
				pass
			"rules:pace":
				# With Fast Computers what is seen goes as fast as what is told
				pace = message.pace
				_keep_pace()
			_:
				# What was on its way when the game was left is of no game
				if online:
					# The rules tell only the rows of its shop
					if message.type == "rules:shop":
						player.receive(message)
				elif not setup.is_empty():
					_receive(message)
					player.receive(message)
	if rules.problem != "" and not menu.broken:
		_look_at_rules()
	field.sounds.play_music(_track() if not room.is_empty() else "title")
	if room.is_empty() or (room.phase == "lobby" and not _only_shows()):
		board.gap = board.gap and room.is_empty()
		status.text = ""
		board.visible = false
		return
	player.seconds = _seconds()
	player.over = not result.is_empty()
	_look_at_mission(delta)
	mission_told.offset_top = 112.0 if player.under.visible else 74.0
	board.me = player.self_id
	# As in the web game the round and the wind are told on the field, here under the bar
	status.offset_top = 66.0
	status.text = "" if room.phase != "playing" else "Round %d of %d · %s" % [room.round, room.settings.rounds, _wind()] + smooth
	if _only_shows():
		status.text = _status() + smooth
		board.tell(room, watched if watched != "" else code, _site(), watched != "", result if field.is_quiet() else {}, _seconds())
		return
	# A mission tells its end itself
	board.tell({} if not mission.is_empty() else room, "", "", false, result if field.is_quiet() else {}, 0)


## The rules have stopped, or could not be started. The game they ran is gone with them, but the next one, and an online
## game, can go on with new ones. When they stop again and again they are started only when the player asks for it.
func _look_at_rules() -> void:
	printerr("The rules: ", rules.problem)
	var playing := not setup.is_empty() and not online
	menu.broken = not greeted or restarts >= RESTARTS
	menu.problem = rules.problem if menu.broken else "The rules of the game stopped, so the game could not go on. You can start a new one." if playing else ""
	if playing:
		_leave()
	elif menu.visible and menu.page == "home":
		menu.make()
	if not menu.broken:
		restarts += 1
		_start_rules()


func _start_rules() -> void:
	greeted = false
	rules.restart()
	for each in followed.values():
		rules.send({"type": "rules:follow", "message": each})
	if is_instance_valid(Demo.shown):
		Demo.shown.again()


func _mend() -> void:
	restarts = 0
	menu.broken = false
	menu.problem = ""
	_start_rules()
	menu.make()


## Whether the game is only seen here, as on a big screen: it is watched, or its players have their phones.
func _only_shows() -> bool:
	return watched != "" or not hosting.is_empty()


func _tell_kind() -> void:
	board.hosts = not hosting.is_empty()
	player.online = online
	player.offline = false
	board.online = online


## The connection is there while the pages of the online games are open or one of them is played.
func _play_online(delta: float) -> void:
	link.keep(online or _only_shows() or (menu.visible and menu.page in ["online", "new", "hotseat"]))
	for message in link.poll(delta):
		_hear(message)
	if link_shown != [link.connected, link.problem]:
		link_shown = [link.connected, link.problem]
		menu.connected = link.connected
		if not link.connected:
			menu.games = null
		menu.creating = menu.creating and link.connected
		menu.told = link.problem if link.problem != "" else menu.ended
		if menu.visible and menu.page in ["online", "new", "lobby", "hotseat"]:
			menu.make()
	if online and menu.page == "lobby" and room.get("startsIn") != null:
		var left := maxi(0, ceili((room.startsIn - (Time.get_ticks_msec() - told_at)) / 1000.0))
		if left != menu.starts_in:
			menu.show_clock(left)
	since_list += delta
	if link.connected and menu.visible and menu.page == "online" and (since_list > 5.0 or menu.games == null and since_list > 1.0):
		since_list = 0.0
		link.send({"type": "list"})


## What the server tells of the online games.
func _hear(message: Dictionary) -> void:
	match message.type:
		"online:open":
			since_list = INF
			player.offline = false
			if online:
				link.send({"type": "resume", "room": seat.room, "playerKey": seat.playerKey})
			elif not hosting.is_empty():
				link.send({"type": "host"}.merged(hosting))
			elif watched != "":
				link.send({"type": "watch", "token": watched})
		"online:lost":
			board.gap = true
			player.offline = online or _only_shows()
		"rooms":
			menu.show_games(message.rooms)
		"error":
			_refused(message)
		"joined":
			_take_seat(message)
		"watching":
			_watch()
		"created":
			_host(message)
		"token" when not hosting.is_empty():
			code = message.token
		"token":
			seat.token = message.token
			Settings.keep_this("seat", seat)
			code = message.token
			menu.room_code = code
			if menu.visible and menu.page == "lobby":
				menu.make()
		"say":
			if _only_shows() or online and not muted.has(int(message.id)):
				_receive(message)
		_:
			if _only_shows():
				_receive(message)
				if message.type == "room":
					player.receive(message)
				return
			if not online:
				return
			if message.type == "room":
				told_room = message
				message = _without_muted(message)
			_receive(message)
			player.receive(message)
			if message.type in ["room", "weapons"]:
				_follow(message)
			if message.type == "room":
				_look_at_lobby()


func _ask(message: Dictionary) -> void:
	if message.type == "watch":
		watching = message.token
	link.send(message)


## A game is watched, as on the big screen of a hotseat game (client/views/Watch.tsx).
func _watch() -> void:
	# After a lost connection it is the same game
	if watched != "":
		return
	watched = watching
	board.gap = true
	room = {}
	result = {}
	_tell_kind()
	board.online = true
	menu.visible = false
	get_viewport().gui_release_focus()
	player.start(menu.hello, true)


func _stop_watching(why: String) -> void:
	watched = ""
	menu.games = null
	since_list = INF
	_leave("online", why)
	_tell_kind()


## A hotseat game: this is its big screen, and the players have their phones (client/views/HotseatSetup.tsx, Screen.tsx).
## The room is made with the usual settings, and gets the chosen ones before anyone can join it.
func _host(message: Dictionary) -> void:
	menu.creating = false
	# After a lost connection it is the same game
	if hosting.get("room") == message.room:
		return
	hosting = {"room": message.room, "hostKey": message.hostKey}
	board.gap = true
	_keep_hosting(hosting)
	# A game that is returned to after another start of the program has its settings
	if not returns:
		link.send({"type": "settings", "settings": menu.setups["hotseat"].settings})
	returns = false
	room = {}
	result = {}
	code = ""
	_tell_kind()
	menu.visible = false
	get_viewport().gui_release_focus()
	player.start(menu.hello, true, true)


func _keep_hosting(to: Dictionary) -> void:
	menu.host_seat = to
	Settings.keep_this("hosting", to)


func _stop_hosting(why: String, forget := true) -> void:
	hosting = {}
	if forget:
		_keep_hosting({})
	_leave("hotseat" if why != "" else "home", why)
	# Its room is not left with a message: the server hears that its screen is gone
	link.keep(false)
	_tell_kind()


func _take_seat(message: Dictionary) -> void:
	menu.creating = false
	# After a lost connection it is the same game
	if not online or seat.get("room") != message.room:
		muted = {}
	if not online:
		board.gap = true
		followed = {}
		online = true
		setup = {"online": true}
		room = {}
		result = {}
		_tell_kind()
		player.start(menu.hello)
	seat = {"room": message.room, "playerKey": message.playerKey, "token": seat.get("token", "") if seat.get("room") == message.room else ""}
	Settings.keep_this("seat", seat)
	menu.self_id = int(message.id)
	player.receive(message)
	_follow(message)


## The rules make the rows of the shop of an online game from what the server tells.
func _follow(message: Dictionary) -> void:
	followed[message.type] = message
	rules.send({"type": "rules:follow", "message": message})


## The lobby is a page of the menu, over the field. A new game in the same room begins as the first one did.
func _look_at_lobby() -> void:
	if room.phase != "lobby":
		if menu.page == "lobby" or menu.visible:
			menu.page = "home"
			menu.visible = false
			get_viewport().gui_release_focus()
		return
	menu.room = room
	menu.room_code = code
	if again and room.host != null and int(room.host) == player.self_id and room.players.size() > 1 and room.players.size() < room.settings.maxPlayers:
		link.send({"type": "start"})
	again = false
	if menu.page == "lobby" and menu.visible:
		menu.make()
		return
	field.visible = false
	field.sounds.quiet()
	player.close()
	get_viewport().gui_release_focus()
	menu.open("lobby")


func _sit(does: String) -> void:
	if does == "return":
		link.send({"type": "resume", "room": seat.room, "playerKey": seat.playerKey})
		return
	if does == "host":
		returns = true
		link.send({"type": "host"}.merged(menu.host_seat))
		return
	link.send({"type": "leave"})
	_stand_up("")


## The game is over for the player: left, ended or gone.
func _stand_up(why: String, forget := true) -> void:
	if forget:
		seat = {}
		Settings.keep_this("seat", seat)
	menu.seat = seat
	menu.games = null
	since_list = INF
	again = false
	_leave("online", why)
	online = false
	_tell_kind()


func _refused(message: Dictionary) -> void:
	var about: String = message.get("re", "")
	if about == "create" or message.code == "rate-limited":
		menu.creating = false
	# A code that worked before is of a game that has ended since
	if watched != "" and (about == "watch" or message.code == "no-room"):
		return _stop_watching("The server was updated, and this game could not be kept." if link.restarted else "That game has ended.")
	if hosting.is_empty() and about == "host" and message.code != "rate-limited":
		# The server closes a room a while after its screen is gone
		returns = false
		_keep_hosting({})
		menu.told = "That game has ended."
		menu.make()
		return
	if not hosting.is_empty() and message.code == "replaced":
		return _stop_hosting("This game is shown in another window or on another device.", false)
	if not hosting.is_empty() and message.code in ["no-room", "no-session"]:
		return _stop_hosting("The server was updated, and this game could not be kept." if link.restarted else "This game has ended.")
	match message.code:
		"no-room", "no-session", "left-out":
			if online or about == "resume":
				_stand_up("The server was updated, and this game could not be kept." if link.restarted else "That game has ended." if message.code == "no-room" else "You are not in this game.")
			return
		"replaced":
			return _stand_up("You are playing in another window or on another device.", false)
		"rate-limited":
			return
	if about in ["join", "create", "watch"]:
		menu._tell({"bad-token": "There is no game with this code.", "too-many-codes": "Too many codes that were not of a game. Try again in a few minutes.",
			"room-full": "The game is full." if about != "watch" else "As many are watching this game as can. Try again later.",
			"wrong-phase": "The game has already started. You can watch it, and join when it is over.",
			"bad-name": "That name is not allowed in a public game. Try another one.",
			"busy": "The server has as many games as it takes right now. Try again in a while."}.get(message.code, "That did not work. Try again."))
	elif about == "say":
		player.tell({"bad-text": "That is not allowed in a public game.", "muted": "The host has muted you."}.get(message.code, "That was not said."))
	elif about == "team":
		menu._tell("The teams would not be even.")
	elif about == "lobby":
		again = false


## The host mutes for everyone in the game, the others on their own computer only (client/hooks/useLocalMutes.ts).
func _mute(id: int) -> void:
	for each in told_room.state.players:
		if int(each.id) != id:
			continue
		if room.host != null and int(room.host) == player.self_id and not muted.has(id):
			link.send({"type": "mute", "id": id, "muted": not each.get("muted", false)})
			return
		if muted.has(id):
			muted.erase(id)
		else:
			muted[id] = each.name
	# The clocks go on from when the state was told
	var at := told_at
	var shown := _without_muted(told_room)
	_receive(shown)
	player.receive(shown)
	told_at = at
	_look_at_lobby()


func _without_muted(message: Dictionary) -> Dictionary:
	var shown: Dictionary = message.duplicate(true)
	for each in shown.state.players:
		var id := int(each.id)
		if muted.has(id) and muted[id] == each.name:
			each.name = "Player %d" % (id + 1)
			each.muted = true
		elif muted.has(id):
			muted.erase(id)
	return shown


## With --solo=<settings as JSON> a game starts without the menu: for pictures and measuring.
func _start_by_option() -> void:
	var wanted = JSON.parse_string(options.solo)
	var chosen := menu.setup.duplicate(true)
	if wanted is Dictionary:
		chosen.settings.merge(wanted.get("settings", {}), true)
		chosen.computers.merge(wanted.get("computers", {}), true)
		chosen.merge({"teams": wanted.get("teams", chosen.teams), "kinds": wanted.get("kinds", chosen.kinds), "tank": wanted.get("tank", chosen.tank)}, true)
		chosen.more = {"seed": wanted.get("seed", 1)}
	_start_solo(chosen)


## Where those join who play in a game that is only shown here.
func _site() -> String:
	return SITE if link.server == Online.PRODUCTION else _page(link.server) if options.page == "" else options.page


## The address of the web game, where the phones join: with `npm run dev` it is on this machine, at port 4100.
func _page(of: String) -> String:
	var server: String = of.replace("ws://", "http://").replace("wss://", "https://")
	if not server.ends_with(":4101"):
		return server
	var host := server.get_slice("//", 1).get_slice(":", 0)
	if host in ["localhost", "127.0.0.1"]:
		# The phones need an address of this machine that they can reach
		for address in IP.get_local_addresses():
			if address.begins_with("192.168.") or address.begins_with("10."):
				host = address
				break
	return "http://%s:4100" % host


## How long what the room waits for still is, in seconds: a turn, the shots of all, the shop or the next game.
func _seconds() -> int:
	for each in ["defense", "turn", "volley", "shop", "again"]:
		if room.get(each) != null:
			var now := paused_at if paused else Time.get_ticks_msec()
			return maxi(0, ceili((room[each].time - (now - told_at)) / 1000.0))
	return 0


func _track() -> String:
	match room.phase:
		"playing":
			return "thunder" if field.weather.storm else "game"
		"shop":
			return "market"
		"finished":
			if native and not _only_shows():
				return {"won": "victory", "lost": "defeat", "draw": "draw"}[Board.ending(room, player.self_id)]
			return "victory" if Board.champion(room) != "" else "draw"
	return "title"


## The settings that are on the screen tell what a key has just changed.
func _show_settings() -> void:
	player.show_settings()
	if menu.visible and menu.page == "settings":
		menu.make()


func _unhandled_key_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo and event.keycode == KEY_M:
		if not native:
			field.sounds.mute(not field.sounds.muted)
			return
		Settings.change("muted", not field.sounds.muted)
		player.tell("Sound off" if field.sounds.muted else "Sound on")
		_show_settings()
	if event is InputEventKey and event.pressed and not event.echo and event.keycode == KEY_F2:
		Settings.change("depth", not Settings.values.depth)
		_show_settings()
	if not native and event.is_action_pressed("ui_accept") and options.watch == "":
		match room.get("phase", ""):
			"lobby":
				_send({"type": "start"})
			"finished":
				_send({"type": "lobby"})


func _send(message: Dictionary) -> void:
	if native and (online or not hosting.is_empty()):
		link.send(message)
		return
	if native:
		rules.send(message)
		return
	socket.send_text(JSON.stringify(message))


func _receive(message: Dictionary) -> void:
	match message.type:
		"hello":
			answered = true
			if int(message.protocol) != PROTOCOL_VERSION:
				problem = "The server speaks version %d of the protocol, this screen %d" % [message.protocol, PROTOCOL_VERSION]
			elif options.watch != "":
				_send({"type": "watch", "token": options.watch})
			else:
				_send({"type": "create", "mode": "hotseat"})
		"token":
			code = message.token
			print("The code of the game: ", code)
		"room":
			if room.get("round") != message.state.round or message.state.phase != "playing":
				result = {}
			room = message.state
			told_at = Time.get_ticks_msec()
			field.traces.all = room.settings.traces
			field.blow(room.wind)
			field.marks.walls = room.walls
			for each in room.players:
				field.names[int(each.id)] = each.name
				field.types[int(each.id)] = each.tank
				field.teams[int(each.id)] = int(each.team) if Board.in_teams(room) else -1
			_limit_players()
		"error":
			problem = "Refused: %s" % message.code
		"field":
			result = {}
			beginning = message.field
			changed = []
			field.visible = true
			field.start(message.field)
			begun.emit()
		"terrain":
			changed.append_array(message.changes)
			field.hear(message)
		"roundOver":
			field.sounds.quiet()
			result = {"round": message.round, "winner": message.winner, "team": message.get("team")}
		_:
			field.hear(message)


## With --players the game starts by itself when that many have joined.
func _limit_players() -> void:
	if native or options.players == "" or settings_sent or options.watch != "" or room.phase != "lobby":
		return
	settings_sent = true
	var settings: Dictionary = room.settings.duplicate()
	settings.maxPlayers = int(options.players)
	_send({"type": "settings", "settings": settings})


func _status() -> String:
	if problem != "":
		return problem
	if room.is_empty():
		return "Connecting…" if tries < 2 else "No server at %s. Is it started, with npm run dev? Trying again…" % options.server
	if room.phase != "playing":
		return ""
	var line := "Round %d of %d · %s" % [room.round, room.settings.rounds, _wind()]
	if not result.is_empty():
		return line
	var clock := " %d" % _seconds() if _seconds() > 0 else ""
	if room.defense != null:
		return line + " · Auto Defense" + clock
	if room.volley != null:
		return line + " · %d of %d ready%s" % [room.volley.ready.size(), room.alive.size(), clock]
	return line + " · %s%s" % [Board._name(room, room.turn.player), clock] if room.turn != null else line


func _wind() -> String:
	# The font of a web export has no arrows
	return "no wind" if room.wind == 0 else "< wind %d" % -room.wind if room.wind < 0 else "wind %d >" % room.wind


## Saves a picture of the window at each of the seconds of --after, counted from the start of the first round, tells how
## long the graphics chip took for a frame, and quits.
func _take_picture() -> void:
	var view := get_viewport().get_viewport_rid()
	RenderingServer.viewport_set_measure_render_time(view, true)
	await begun
	var start := Time.get_ticks_msec()
	# Saving takes longer than a frame, so it waits until the last picture is taken
	var pictures := {}
	for second in options.after.split(","):
		var longest := 0.0
		var slowest := 0.0
		var before := Time.get_ticks_usec()
		var total := 0.0
		var frames := 0
		while Time.get_ticks_msec() - start < float(second) * 1000.0:
			await get_tree().process_frame
			var time := RenderingServer.viewport_get_measured_render_time_gpu(view)
			longest = maxf(longest, time)
			slowest = maxf(slowest, (Time.get_ticks_usec() - before) / 1000.0)
			before = Time.get_ticks_usec()
			total += time
			frames += 1
		await RenderingServer.frame_post_draw
		print("Until %s s: %d frames, %.2f ms each on the graphics chip, %.2f ms at most; the longest frame %.1f ms" %
			[second, frames, total / maxi(1, frames), longest, slowest])
		pictures[second] = Look.seen(get_viewport())
	for second in pictures:
		if pictures[second].save_png("%s-%s.png" % [options.picture.trim_suffix(".png"), second]) != OK:
			get_tree().quit(1)
			return
	get_tree().quit()


## With --frames=1 tells how smooth each second of the first round is, also in a browser, where the time of the graphics
## chip cannot be measured.
func _tell_frames() -> void:
	print("Ready in %d ms" % Time.get_ticks_msec())
	await begun
	var seconds := PackedStringArray()
	for second in range(1, 11):
		var start := Time.get_ticks_usec()
		var before := start
		var longest := 0.0
		var late := 0
		var frames := 0
		while Time.get_ticks_usec() - start < 1000000:
			await get_tree().process_frame
			var now := Time.get_ticks_usec()
			longest = maxf(longest, (now - before) / 1000.0)
			late += 1 if now - before > 33000 else 0
			before = now
			frames += 1
		print("Second %d: %d frames, the longest %.0f ms, %d over 33 ms" % [second, frames, longest, late])
		seconds.append("%d (%.0f)" % [frames, longest])
		smooth = "\nFrames in each second (the longest in ms):\n" + "  ".join(seconds)
