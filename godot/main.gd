extends Node
## A screen of a hotseat game, or a spectator of any game, on the server of the web game (docs/PROTOCOL.md). It only
## shows what the server tells. What it is told to do comes after "--" on the command line, or in the
## address of the page, see README.md.

const PROTOCOL_VERSION := 54
## How long the server is waited for before it is tried again, in seconds.
const PATIENCE := 4.0

var socket := WebSocketPeer.new()
var options := {"server": "ws://localhost:4101", "watch": "", "players": "", "picture": "", "after": "5", "frames": "", "page": "", "sound": "1"}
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
	if options.page == "":
		options.page = _page()
	# Pictures are taken in silence
	field.sounds.mute(options.sound == "0" or options.picture != "")
	_connect()
	if options.picture != "":
		_take_picture()
	if options.frames != "":
		_tell_frames()


func _connect() -> void:
	waited = 0.0
	tries += 1
	socket = WebSocketPeer.new()
	# The field of a round is larger than the 64 kB that a message can be by default when its dirt is full of holes
	socket.inbound_buffer_size = 1 << 20
	if socket.connect_to_url("%s/ws?protocol=%d" % [options.server, PROTOCOL_VERSION]) != OK:
		problem = "The address of the server is wrong: %s" % options.server


func _process(delta: float) -> void:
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


## The address of the web game, where the phones join: with `npm run dev` it is on this machine, at port 4100.
func _page() -> String:
	var server: String = options.server.replace("ws://", "http://").replace("wss://", "https://")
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
			return maxi(0, ceili((room[each].time - (Time.get_ticks_msec() - told_at)) / 1000.0))
	return 0


func _track() -> String:
	match room.phase:
		"playing":
			return "thunder" if field.weather.storm else "game"
		"shop":
			return "market"
		"finished":
			return "victory" if Board.champion(room) != "" else "draw"
	return "title"


func _unhandled_key_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo and event.keycode == KEY_M:
		field.sounds.mute(not field.sounds.muted)
	if event.is_action_pressed("ui_accept") and options.watch == "":
		match room.get("phase", ""):
			"lobby":
				_send({"type": "start"})
			"finished":
				_send({"type": "lobby"})


func _send(message: Dictionary) -> void:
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
			for player in room.players:
				field.names[int(player.id)] = player.name
				field.types[int(player.id)] = player.tank
			_limit_players()
		"error":
			problem = "Refused: %s" % message.code
		"field":
			result = {}
			field.start(message.field)
			begun.emit()
		"terrain":
			field.change(message.changes, message.tanks, message.get("parachutes", []))
		"aim":
			field.aim(int(message.id), message.angle)
		"shots":
			field.show_shots(message.shots)
		"explode":
			field.explode(Vector2(message.x, message.y), message.radius, message.weapon, int(message.get("part", -1)))
		"beam":
			field.beam(Vector2(message.x1, message.y1), Vector2(message.x2, message.y2), message.weapon)
		"burn":
			field.burn(int(message.id), int(message.x), message.depths, message.weapon)
		"say":
			field.say(int(message.id), message.text)
		"roundOver":
			field.sounds.quiet()
			result = {"round": message.round, "winner": message.winner, "team": message.get("team")}


## With --players the game starts by itself when that many have joined.
func _limit_players() -> void:
	if options.players == "" or settings_sent or options.watch != "" or room.phase != "lobby":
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
		pictures[second] = get_viewport().get_texture().get_image()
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
