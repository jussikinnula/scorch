class_name Online
## The connection of the native game to the server of the web game, for the online games: kept open as
## client/api/connection.ts does it, with a ping now and then, and opened again when it is lost.

const PROTOCOL_VERSION := 54
## Its own name for the server, which lets in only those it knows (ALLOWED_ORIGINS in render.yaml).
const ORIGIN := "scorch://game"
const PRODUCTION := "wss://api.scorch.mobile"
const DEVELOPMENT := "ws://localhost:4101"
## The close code of a server that is being updated, as RESTART_CLOSE_CODE.
const RESTART := 1012
const DELAYS := [1.0, 2.0, 5.0, 10.0, 15.0]
const PING := 25.0
const PONG := 10.0

var server := PRODUCTION
## Whether it is to be kept open, and whether the server has greeted with the same version.
var wanted := false
var connected := false
## The server speaks another version: nothing is sent, and it is told to the player.
var problem := ""
## The last connection was closed because the server was being updated, so its games are gone.
var restarted := false
var socket: WebSocketPeer
var opened := false
var attempts := 0
var wait := 0.0
var since_ping := 0.0
var since_pong := -1.0


## In development the server is the one on this computer, as for the web game.
func _init() -> void:
	if FileAccess.file_exists("res://project.godot"):
		server = DEVELOPMENT


func keep(on: bool) -> void:
	if on == wanted:
		return
	wanted = on
	if on:
		attempts = 0
		_connect()
		return
	if socket != null:
		socket.close()
	socket = null
	connected = false
	opened = false
	restarted = false
	problem = ""


func _connect() -> void:
	opened = false
	since_ping = 0.0
	since_pong = -1.0
	socket = WebSocketPeer.new()
	socket.inbound_buffer_size = 1 << 20
	socket.handshake_headers = PackedStringArray(["Origin: " + ORIGIN])
	if socket.connect_to_url("%s/ws?protocol=%d" % [server, PROTOCOL_VERSION]) != OK:
		_lose()


func _lose() -> void:
	restarted = socket.get_close_code() == RESTART if opened else restarted
	socket = null
	connected = false
	opened = false
	wait = DELAYS[mini(attempts, DELAYS.size() - 1)]
	attempts += 1


## What has come since the last time. That the connection is there or gone is among it, as "online:open" and "online:lost".
func poll(delta: float) -> Array:
	if not wanted:
		return []
	if socket == null:
		wait -= delta
		if wait <= 0.0:
			_connect()
		return []
	var told: Array = []
	socket.poll()
	if socket.get_ready_state() == WebSocketPeer.STATE_OPEN and not opened:
		opened = true
		attempts = 0
	while socket.get_available_packet_count() > 0:
		var message = JSON.parse_string(socket.get_packet().get_string_from_utf8())
		if not message is Dictionary or not message.has("type"):
			continue
		match message.type:
			"pong":
				since_pong = -1.0
			"hello":
				var version := int(message.protocol)
				connected = version == PROTOCOL_VERSION
				problem = "" if connected else "The server is being updated. The online games are back in a moment." if version < PROTOCOL_VERSION \
					else "There is a new version of the game: the online games need it."
				if connected:
					told.append({"type": "online:open"})
			_:
				if message.type == "room":
					restarted = false
				told.append(message)
	if socket.get_ready_state() == WebSocketPeer.STATE_CLOSED:
		var was := connected
		_lose()
		if was:
			told.append({"type": "online:lost"})
		return told
	if opened:
		_ping(delta)
	return told


## A connection can be dead without anyone telling it: then nothing answers the ping.
func _ping(delta: float) -> void:
	since_ping += delta
	if since_ping >= PING:
		since_ping = 0.0
		socket.send_text(JSON.stringify({"type": "ping"}))
		if since_pong < 0.0:
			since_pong = 0.0
	if since_pong >= 0.0:
		since_pong += delta
		if since_pong > PONG:
			# Closing it would wait for the other end
			socket.close(-1)
			since_pong = -1.0


func send(message: Dictionary) -> bool:
	return connected and socket.send_text(JSON.stringify(_whole(message))) == OK


## The numbers that came as JSON are all fractions here. The whole ones are sent as such: a message can be 1024 bytes.
static func _whole(value: Variant) -> Variant:
	if value is Dictionary:
		var made := {}
		for each in value:
			made[each] = _whole(value[each])
		return made
	if value is Array:
		return value.map(_whole)
	return int(value) if value is float and value == floorf(value) else value


## The code in what was typed or pasted: "ABC DEF" and a link to the game are both "abcdef" (client/code.ts).
static func code_in(text: String) -> String:
	var typed := text.strip_edges()
	if typed.contains("#/join/"):
		typed = typed.get_slice("#/join/", 1).get_slice("/", 0).get_slice("?", 0)
	var code := ""
	for each in typed.to_lower():
		if each in "abcdefghijklmnopqrstuvwxyz0123456789":
			code += each
	return code


static func shown_code(code: String) -> String:
	return "%s %s" % [code.left(3).to_upper(), code.substr(3).to_upper()]
