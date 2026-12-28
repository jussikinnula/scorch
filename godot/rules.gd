class_name Rules
extends RefCounted
## The rules of single player: the program beside the game that runs those of the web game (rules/host.ts). They send each
## other JSON, a message on a line, over the pipes of the program: no port is opened, and nothing asks for the network.

var pipe: FileAccess
var errors: FileAccess
var process := 0
var unread := PackedByteArray()
## Why there are no rules, or nothing.
var problem := ""


## QuickJS where it is there, as in a package, and otherwise Node, which everyone who develops the game has.
static func command() -> PackedStringArray:
	var system := "windows-x86_64.exe" if OS.has_feature("windows") else "darwin-" + Engine.get_architecture_name()
	var small := Beside.path("quickjs/qjs-" + system)
	if FileAccess.file_exists(small):
		return [small, "--module", Beside.path("rules/qjs.mjs")]
	return ["node", Beside.path("rules/node.mjs")]


func start() -> void:
	var all := command()
	if not FileAccess.file_exists(all[-1]):
		problem = "The rules of the game are missing: %s" % all[-1]
		return
	var started := OS.execute_with_pipe(all[0], all.slice(1), false)
	if started.is_empty():
		problem = "The rules of the game could not be started: %s" % all[0]
		return
	pipe = started.stdio
	errors = started.stderr
	process = started.pid


## Again, after it has stopped.
func restart() -> void:
	stop()
	unread.clear()
	problem = ""
	start()


func send(message: Dictionary) -> void:
	if pipe != null:
		pipe.store_string(JSON.stringify(message) + "\n")
		pipe.flush()


## The messages that have come since the last time.
func poll() -> Array[Dictionary]:
	var messages: Array[Dictionary] = []
	if pipe == null:
		return messages
	while true:
		var part := pipe.get_buffer(1 << 16)
		if part.is_empty():
			break
		unread.append_array(part)
	var from := 0
	while true:
		var end := unread.find(10, from)
		if end < 0:
			break
		var message = JSON.parse_string(unread.slice(from, end).get_string_from_utf8())
		if message is Dictionary:
			messages.append(message)
		from = end + 1
	unread = unread.slice(from)
	if messages.is_empty() and problem == "" and not OS.is_process_running(process):
		problem = "The rules of the game have stopped. %s" % errors.get_buffer(4096).get_string_from_utf8().strip_edges()
	return messages


## The program ends when its pipe closes, so also when the game crashes.
func stop() -> void:
	if pipe != null:
		pipe.close()
		pipe = null
		errors.close()
		errors = null
