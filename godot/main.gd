extends Node
## A screen of a hotseat game, or a spectator of any game, on the server of the web game (docs/PROTOCOL.md). It only
## shows what the server tells. What it is told to do comes after "--" on the command line, see README.md.

const PROTOCOL_VERSION := 54

var socket := WebSocketPeer.new()
var options := {"server": "ws://localhost:4101", "watch": "", "players": "", "picture": "", "after": "10"}
var room := {}
var code := ""
var problem := ""
var settings_sent := false

@onready var field := $Field
@onready var status: Label = $Status


func _ready() -> void:
	for argument in OS.get_cmdline_user_args():
		var parts := argument.trim_prefix("--").split("=", true, 1)
		if parts.size() == 2 and options.has(parts[0]):
			options[parts[0]] = parts[1]
	# The field of a round is larger than the 64 kB that a message can be by default when its dirt is full of holes
	socket.inbound_buffer_size = 1 << 20
	if socket.connect_to_url("%s/ws?protocol=%d" % [options.server, PROTOCOL_VERSION]) != OK:
		problem = "The address of the server is wrong: %s" % options.server
	if options.picture != "":
		_take_picture()


func _process(_delta: float) -> void:
	socket.poll()
	while socket.get_available_packet_count() > 0:
		var message = JSON.parse_string(socket.get_packet().get_string_from_utf8())
		if message is Dictionary:
			_receive(message)
	if socket.get_ready_state() == WebSocketPeer.STATE_CLOSED and problem == "":
		problem = "No connection to %s" % options.server
	status.text = _status()


func _unhandled_key_input(event: InputEvent) -> void:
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
			room = message.state
			_limit_players()
		"error":
			problem = "Refused: %s" % message.code
		"field":
			field.start(message.field)
		"terrain":
			field.change(message.changes, message.tanks)
		"aim":
			field.aim(int(message.id), message.angle)
		"shots":
			field.show_shots(message.shots)
		"explode":
			field.explode(Vector2(message.x, message.y), message.radius)
		"beam":
			field.beam(Vector2(message.x1, message.y1), Vector2(message.x2, message.y2))
		"burn":
			field.burn(int(message.id), int(message.x), message.depths)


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
		return "Connecting…"
	var names: Array = room.players.map(func(player): return player.name)
	match room.phase:
		"lobby":
			return "Join with the code %s\n%s\nEnter starts the game" % [code, ", ".join(names)]
		"playing":
			var turn := ""
			if room.turn != null:
				for player in room.players:
					if player.id == room.turn.player:
						turn = " · %s" % player.name
			return "Round %d of %d · wind %d%s" % [room.round, room.settings.rounds, room.wind, turn]
		"shop":
			return "The shop is open on the phones"
	return "The game is over. Enter goes back to the lobby"


## Saves a picture of the window at each of the seconds of --after and quits, to compare them with the web game.
func _take_picture() -> void:
	var waited := 0.0
	for second in options.after.split(","):
		await get_tree().create_timer(maxf(0.01, float(second) - waited)).timeout
		waited = float(second)
		await RenderingServer.frame_post_draw
		var path := "%s-%s.png" % [options.picture.trim_suffix(".png"), second]
		if get_viewport().get_texture().get_image().save_png(path) != OK:
			get_tree().quit(1)
			return
	get_tree().quit()
