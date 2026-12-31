class_name Player
extends Control
## The controls of the player at this computer: the bar over the field, the keys, the mouse and a controller, the lists
## that open over the field, and the shop. What can be done and when, and the words, are those of
## client/views/Controller.tsx; what the keys do is in controls.gd.

signal wanted(message: Dictionary)
signal left
## The menu of the game is open or closed: the game stands still meanwhile.
signal pausing(on: bool)
## In an online game: the player mutes another, or no longer does.
signal muting(id: int)
## In a mission of the tutorial: it is played "again", the "next" one is opened, or "missions", the list of them.
signal learning(what: String)

## The narrowest place in the bar that whose turn it is, and the time that is left, are told in. A bar with everything in it
## has less in a window of 16:9: then they are under the bar.
const TURN_WIDTH := 230.0
## How many buttons of a list are over each other before there is another column, for the lists fit in a low window.
const COLUMN := 11
## The damage of a fall that a parachute can be set to open above, as in shared/protocol.ts.
const THRESHOLDS := [1, 100]
## The lists that the game waits for: the menu and what it asks, but not the weapons and the accessories of a round.
const PAUSE := ["menu", "retreat", "massKill", "leave", "reassign", "help"]

const AIM_INTERVAL := 0.05
const AFTER_DONE := 0.5
const NOTICE_TIME := 3.0
## What is told in the place of the turn while there is no connection.
const LOST := "Connection lost. Reconnecting…"
const MAX_ENERGY := 100
## A held button of the bar goes on, as in client/components/AimBar.tsx, and after a while in bigger steps.
const HOLD_DELAY := 0.35
const HOLD_INTERVAL := 0.06
const HOLD_FAST := 12

## The mission that is played: its title, how it stands, the spot to drive to and whether there is one after it, or nothing.
var mission := {}

var field: Field
var hello := {}
var room := {}
var self_id := 0
var seconds := 0
## Whether the result of the round is told: nothing is done any more in it.
var over := false
## Whether the game is on a server, which waits for nobody, and whether the connection to it is lost.
var online := false
var offline := false
## Whether the game is only watched: there is the menu, and nothing to play with.
var watches := false
## Whether this is the big screen of a hotseat game: only watched too, but its menu has what is the host's.
var hosts := false
## Whether the rules have told the aim of the tank: before it nothing can be changed.
var aim_told := false
var angle := 90
var power := 0
var energy := MAX_ENERGY
var shield := 0
var weapons := {}
var guidance := ""
var target = null
var contact := false
var moving := false
var shield_choice := ""
var unsent := {}
var since_sent := 0.0
var since_done := INF
## In the live mode: when the tank has reloaded.
var reloaded_at := 0
var was_defending := false
var pads := {}
var holding := {}
## In single player: what plays each tank, as the rules tell it, and what the player has chosen in the list but not taken yet.
var tanks := []
var wishes := {}
var notice_left := 0.0

var bar := PanelContainer.new()
var parts := {}
var notice := Look.label("", 20)
## Whose turn it is, when the bar has no room for it.
var under := Look.label("", 18)
## The time that is left, in a list that covers where it is told.
var clock: Label
var veil := ColorRect.new()
var sheet := PanelContainer.new()
var sheet_list := VBoxContainer.new()
## What the open list is, and how it is made again when something in it has changed.
var sheet_kind := ""
var listed := ""
var shop := Shop.new()
## Behind the shop, where no field is seen.
var backdrop := Backdrop.new()


func _ready() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	mouse_filter = MOUSE_FILTER_IGNORE
	theme = Look.theme()
	backdrop.visible = false
	add_child(backdrop)
	_make_bar()
	notice.set_anchors_and_offsets_preset(PRESET_CENTER_TOP)
	# Right under the bar and on a ground of its own: lower it would be over the names of tanks that are high up
	notice.offset_top = 64
	notice.add_theme_stylebox_override("normal", Look.box(Color(0.03, 0.04, 0.09, 0.85), Color(0.64, 0.64, 1.0, 0.3), 8, 8))
	notice.grow_horizontal = GROW_DIRECTION_BOTH
	add_child(notice)
	under.set_anchors_and_offsets_preset(PRESET_TOP_RIGHT)
	under.offset_top = 64
	under.offset_right = -14
	under.grow_horizontal = GROW_DIRECTION_BEGIN
	under.add_theme_stylebox_override("normal", notice.get_theme_stylebox("normal"))
	under.visible = false
	add_child(under)
	var middle := CenterContainer.new()
	Look.fill(middle)
	middle.mouse_filter = MOUSE_FILTER_IGNORE
	shop.wanted.connect(func(message): wanted.emit(message))
	shop.visible = false
	middle.add_child(shop)
	add_child(middle)
	# A click beside the list closes it
	veil.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	veil.color = Look.cover(Color(0, 0, 0, 0.45))
	veil.visible = false
	veil.gui_input.connect(func(event): if event is InputEventMouseButton and event.pressed and sheet_kind != "mission": close())
	add_child(veil)
	var center := CenterContainer.new()
	Look.fill(center)
	center.mouse_filter = MOUSE_FILTER_IGNORE
	sheet_list.add_theme_constant_override("separation", 9)
	sheet_list.custom_minimum_size.x = 480
	# The shop behind it is not read through it
	sheet.add_theme_stylebox_override("panel", Look.box(Color(0.03, 0.04, 0.08, 0.98), Color(0.3, 0.32, 0.58), 24, 12))
	sheet.add_child(sheet_list)
	sheet.visible = false
	center.add_child(sheet)
	add_child(center)


func _make_bar() -> void:
	bar.set_anchors_and_offsets_preset(PRESET_TOP_WIDE)
	bar.add_theme_stylebox_override("panel", Look.box(Color(0.03, 0.04, 0.09, 0.8), Color(0.64, 0.64, 1.0, 0.3), 8, 0))
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 6)
	bar.add_child(row)
	var square := ColorRect.new()
	square.custom_minimum_size = Vector2(16, 16)
	square.size_flags_vertical = SIZE_SHRINK_CENTER
	parts.color = square
	row.add_child(square)
	for each in [["max", 94], ["less", "−"], ["power", 104], ["more", "+"], ["left", "↺"], ["angle", 64], ["right", "↻"]]:
		if each[1] is int:
			parts[each[0]] = Look.label("", 18)
			parts[each[0]].custom_minimum_size.x = each[1]
			parts[each[0]].horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		else:
			var step := Look.button(each[1], Callable(), false)
			step.custom_minimum_size.x = 38
			step.button_down.connect(_hold.bind(each[0]))
			step.button_up.connect(func(): holding = {})
			parts[each[0]] = step
		row.add_child(parts[each[0]])
	for each in [["weapon", _open.bind("weapon")], ["guidance", _choose_guidance], ["inventory", _open.bind("inventory")], ["say", _open.bind("say")], ["fire", _press_fire]]:
		parts[each[0]] = Look.button("", each[1], false)
		row.add_child(parts[each[0]])
	parts.weapon.custom_minimum_size.x = 210
	parts.fire.custom_minimum_size.x = 150
	parts.inventory.text = "Inventory"
	parts.say.text = "Say"
	parts.turn = Look.label("", 18)
	parts.turn.size_flags_horizontal = SIZE_EXPAND_FILL
	parts.turn.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	parts.turn.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	row.add_child(parts.turn)
	# In a part of its own: only the text is cut when it is long
	parts.clock = Look.label("", 18)
	row.add_child(parts.clock)
	parts.menu = Look.button("Menu", _open.bind("menu"), false)
	row.add_child(parts.menu)
	add_child(bar)


## A new game, or one to watch: nothing of the last one is left.
func start(told: Dictionary, only_watches := false, is_host := false) -> void:
	hello = told
	hosts = is_host
	watches = only_watches
	if watches:
		self_id = -1
	for each in parts:
		parts[each].visible = not watches or each in ["turn", "clock", "menu"]
	under.visible = false
	mission = {}
	room = {}
	weapons = {}
	aim_told = false
	tanks = []
	reloaded_at = 0
	shop.forget()
	_forget_shot()
	close()
	visible = true


func receive(message: Dictionary) -> void:
	match message.type:
		"joined":
			self_id = int(message.id)
		"room":
			if room.get("round") != message.state.round:
				_forget_shot()
				unsent = {}
			room = message.state
			_look_at_defense()
		"aim":
			if int(message.id) == self_id:
				unsent = {}
				aim_told = true
				angle = int(message.angle)
				power = int(message.power)
		"energy":
			energy = int(message.energy)
			shield = int(message.shield)
			power = mini(power, energy * 10)
		"reload":
			reloaded_at = Time.get_ticks_msec() + int(message.time)
		"weapons":
			weapons = message
			_look_at_defense()
		"rules:shop":
			shop.tell(message.pages)
		"rules:tanks":
			tanks = message.tanks
			if _given():
				unsent = {}
				holding = {}
				_forget_shot()
	# A list is made again only when it has changed: a button that is made again under a click is not pressed
	if sheet_kind in ["inventory", "weapon", "mute"] and _listed() != listed:
		_open(sheet_kind)


## All that the open list tells.
func _listed() -> String:
	return str([sheet_kind, room.get("players", []).map(func(each): return [each.name, each.get("muted")]) if sheet_kind == "mute" else null, weapons.get("counts"), weapons.get("selected"), weapons.get("parachutes"), energy, shield, can_use(), _defending()])


func _forget_shot() -> void:
	guidance = ""
	target = null
	contact = false


func count(item: String) -> int:
	return int(weapons.get("counts", {}).get(item, 0))


func _my_turn() -> bool:
	return room.get("turn") != null and int(room.turn.player) == self_id and room.turn.time > 0


## Whether a computer plays the tank of the player: the controls do nothing then.
func _given() -> bool:
	return tanks.any(func(tank): return tank.own and tank.control != "human")


func _defending() -> bool:
	return not _given() and room.get("defense") != null and room.defense.owners.has(float(self_id)) and not room.defense.done.has(float(self_id))


func can_aim() -> bool:
	return room.get("phase") == "playing" and aim_told and energy > 0 and not over and not offline and not _given()


## In the synchronous mode: whether the shot of the player is set, and waits for those of the others.
func _is_set() -> bool:
	return room.get("volley") != null and room.volley.ready.has(float(self_id))


## In the classic mode everything is done on the player's own turn before the shot, in the synchronous one while the shot is
## set, and in the live one at any time. Shields also in the Auto Defense turn.
func can_use() -> bool:
	if not can_aim():
		return false
	if room.defense != null:
		return _defending()
	match room.settings.turns:
		"live":
			return true
		"synchronous":
			return room.volley != null and not _is_set()
	return _my_turn()


func _reloading() -> bool:
	return room.settings.turns == "live" and Time.get_ticks_msec() < reloaded_at


func _can_move() -> bool:
	return can_use() and room.defense == null and count("fuel") > 0 and _me().get("tank") != "bunker"


func _me() -> Dictionary:
	for player in room.get("players", []):
		if int(player.id) == self_id:
			return player
	return {}


func _armed() -> Dictionary:
	for item in hello.get("accessories", []):
		if item.id == guidance and count(guidance) > 0:
			return item
	return {}


## Why the tank cannot fire now, or nothing.
func waiting() -> String:
	if not can_aim():
		return "Wait"
	if room.defense != null:
		return "" if _defending() else "Wait"
	if not can_use():
		return "Ready" if _is_set() else "Wait"
	if _reloading():
		return "Reloading…"
	if _armed().get("targeted", false) and target == null:
		return "Choose a target"
	return ""


func _change_aim(change: Dictionary) -> void:
	# A shot that is set stays as it is
	if not can_aim() or _is_set():
		return
	if change.has("angle"):
		angle = clampi(change.angle, 0, 180)
		unsent.angle = angle
		# Its own turret follows at once: the rules do not tell a player its own aim back
		field.aim(self_id, angle)
	if change.has("power"):
		power = clampi(change.power, 0, energy * 10)
		unsent.power = power


func _send_aim() -> void:
	if unsent.is_empty():
		return
	wanted.emit({"type": "aim"}.merged(unsent))
	unsent = {}
	since_sent = 0.0


## The fire button, which says Done in the Auto Defense turn.
func _press_fire() -> void:
	if _defending():
		wanted.emit({"type": "done"})
	elif since_done > AFTER_DONE:
		fire()


func fire() -> void:
	if waiting() != "" or room.defense != null:
		return
	_send_aim()
	var shot := {"type": "fire"}
	if not _armed().is_empty():
		shot.guidance = guidance
		if target != null:
			shot.target = {"x": target.x, "y": target.y}
	if contact and count("contact-trigger") > 0:
		shot.contact = true
	wanted.emit(shot)
	_forget_shot()


## The weapons the player has, in the order of the list.
func owned_weapons() -> Array:
	return hello.get("weapons", []).filter(func(weapon): return weapon.endless or count(weapon.id) > 0)


func _choose_weapon(id: String) -> void:
	if room.get("phase") != "playing" or weapons.is_empty() or _is_set():
		return
	weapons.selected = id
	wanted.emit({"type": "weapon", "weapon": id})


func _choose_guidance() -> void:
	var owned := [""]
	for item in hello.accessories:
		if item.kind == "guidance" and count(item.id) > 0:
			owned.append(item.id)
	if owned.size() == 1:
		return
	guidance = owned[(owned.find(guidance) + 1) % owned.size()]
	target = null
	if _armed().get("targeted", false):
		tell("%s: click its target on the field" % _armed().name)


func _left(item: Dictionary) -> String:
	return "∞" if item.get("endless", false) else "× %d" % count(item.id)


func tell(text: String) -> void:
	notice.text = text
	notice_left = NOTICE_TIME


## The settings in the System menu again, when one of them was changed by its key.
func show_settings() -> void:
	if sheet_kind == "menu":
		_open("menu")


## Does what a key of the web game does. A held key goes on with everything but firing.
func press(key: String, shift: bool, repeat: bool) -> void:
	if key == "F1":
		return _open("menu")
	if not can_aim():
		# The web game does nothing with Escape here; a program of its own is expected to open its menu
		if key == "Escape" and not repeat:
			_open("menu")
		return
	var does := Controls.action(key, shift, moving and _can_move())
	match does.get("do", ""):
		"turn":
			_change_aim({"angle": angle + does.by})
		"power":
			_change_aim({"power": power + does.by})
		"fire":
			if not repeat:
				fire()
		"weapon":
			var owned := owned_weapons()
			var now := owned.find_custom(func(weapon): return weapon.id == weapons.selected)
			_choose_weapon(owned[posmod(now + does.by, owned.size())].id)
		"move":
			if _can_move():
				wanted.emit({"type": "move", "direction": does.direction})
		"moving":
			moving = does.on and _can_move()
		"battery":
			if can_use() and count("battery") > 0 and energy < MAX_ENERGY:
				wanted.emit({"type": "use", "item": "battery"})
		"guidance":
			_choose_guidance()
		"contact":
			if _triggers():
				contact = not contact
				tell("Contact Trigger %s" % ("armed" if contact else "not armed"))
		"parachutes":
			_turn_parachutes()
		"shield":
			_shield_key(does.engage)
		"status":
			tell("Round %d of %d · %d left · Walls: %s" % [room.round, room.settings.rounds, room.settings.rounds - room.round, room.walls])
		"kibitz":
			tell("No kibitzing, please.")
		"retreat":
			if can_use() and room.defense == null:
				_open("retreat")
		"inventory":
			_open("inventory")
		"":
			if key == "Escape" and not repeat:
				_open("menu")


## A Contact Trigger does something only where projectiles burrow.
func _triggers() -> bool:
	return room.settings.tunnelling and count("contact-trigger") > 0


func _turn_parachutes() -> void:
	if can_use() and count("parachute") > 0:
		wanted.emit({"type": "parachutes", "deployed": not weapons.parachutes.deployed})


func _shields() -> Array:
	return hello.accessories.filter(func(item): return item.kind == "shield" and count(item.id) > 0)


func _shield_key(engage: bool) -> void:
	var owned := _shields()
	if owned.is_empty():
		return tell("You have no shields.")
	var now := maxi(0, owned.find_custom(func(item): return item.id == shield_choice))
	if engage:
		if can_use():
			wanted.emit({"type": "use", "item": owned[now].id})
		return
	if shield_choice != "":
		now = (now + 1) % owned.size()
	shield_choice = owned[now].id
	tell("%s × %d: E engages it" % [owned[now].name, count(shield_choice)])


## The inventory opens by itself when the Auto Defense turn of the player begins, and closes after it.
func _look_at_defense() -> void:
	var now := _defending() and not weapons.is_empty() and not _shields().is_empty()
	if now and not was_defending:
		_open("inventory")
	elif was_defending and not _defending():
		since_done = 0.0
		if sheet_kind == "inventory":
			close()
	was_defending = now


func close() -> void:
	sheet_kind = ""
	shop.focus_behavior_recursive = FOCUS_BEHAVIOR_INHERITED
	pausing.emit(false)
	sheet.visible = false
	veil.visible = false
	var focused := get_viewport().gui_get_focus_owner()
	if focused != null and is_ancestor_of(focused):
		focused.release_focus()
	shop.listen(true)


func is_open() -> bool:
	return sheet_kind != ""


func _open(kind: String) -> void:
	if room.is_empty() or (not kind in ["menu", "leave", "end", "mute", "reassign", "mission", "help"] and room.phase != "playing"):
		return
	var opens := kind != sheet_kind
	sheet_kind = kind
	shop.listen(false)
	# Or the arrows and a controller would go to what is behind the list, and buy it
	shop.focus_behavior_recursive = FOCUS_BEHAVIOR_DISABLED
	clock = null
	pausing.emit(kind in PAUSE)
	listed = _listed()
	sheet.visible = true
	veil.visible = true
	if opens:
		var focused := get_viewport().gui_get_focus_owner()
		if focused != null:
			focused.release_focus()
	Look.remake(sheet_list, {"menu": _menu, "help": _help, "weapon": _weapon_list, "inventory": _inventory, "retreat": _retreat, "massKill": _mass_kill,
		"leave": _leave, "end": _end, "mute": _mute, "reassign": _reassign, "say": _say, "mission": _mission}[kind])


## The heading of a list, and for one that covers where the time of the turn is told, that time.
func _head(text: String, timed := false) -> void:
	var heading := Look.label(text, 26)
	if not timed:
		sheet_list.add_child(heading)
		return
	var row := HBoxContainer.new()
	heading.size_flags_horizontal = SIZE_EXPAND_FILL
	row.add_child(heading)
	clock = Look.label("", 26, Look.GOLD)
	row.add_child(clock)
	sheet_list.add_child(row)


func _tell_words(text: String, color := Look.SOFT) -> void:
	var words := Look.label(text, 18, color)
	words.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	sheet_list.add_child(words)


## A row of buttons beside each other, all as wide.
func _beside() -> HBoxContainer:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	sheet_list.add_child(row)
	return row


## As many columns as it takes for the buttons to fit in a low window.
func _columns(count: int, least_for_two: int) -> GridContainer:
	var grid := GridContainer.new()
	grid.columns = 1 if count < least_for_two else maxi(2, ceili(count / float(COLUMN)))
	sheet_list.add_child(grid)
	return grid


func _row(text: String, does: Callable, can := true, id := "", to: Container = sheet_list) -> Button:
	var row := Look.button(text, does)
	row.disabled = not can
	row.name = id if id != "" else text.validate_node_name()
	if Arsenal.items.has(id):
		row.alignment = HORIZONTAL_ALIGNMENT_LEFT
		Arsenal.put(row, id)
	row.size_flags_horizontal = SIZE_EXPAND_FILL
	to.add_child(row)
	return row


## Clear Screen of the original.
func _clear_traces() -> void:
	field.traces.traces.clear()
	field.traces.queue_redraw()
	close()


func _menu() -> void:
	_head("System menu")
	sheet_list.add_child(Look.label("The others play on while this is open." if online or watches else "The game is paused.", 18, Look.SOFT))
	_row("Continue", close)
	if watches:
		if room.phase == "playing":
			var both := _beside()
			if hosts:
				_row("Mass kill", _open.bind("massKill"), true, "", both)
			_row("Clear the traces", _clear_traces, true, "", both)
		Settings.rows(sheet_list, _open.bind("menu"), _open.bind("help"))
		if hosts:
			_row("End the game", _open.bind("end"), true, "end")
		else:
			_row("Stop watching", func(): close(); left.emit())
		return
	if not mission.is_empty():
		_row("Restart the mission", _learn.bind("again"))
		_row("All missions", _learn.bind("missions"))
		if room.phase == "playing":
			_row("Clear the traces", _clear_traces)
		Settings.rows(sheet_list, _open.bind("menu"), _open.bind("help"))
		return
	if room.phase == "playing":
		var ends := _beside()
		_row("Retreat from the round", _open.bind("retreat"), can_use() and room.defense == null, "", ends)
		if not online or _is_host():
			_row("Mass kill", _open.bind("massKill"), not over, "", ends)
	var others := _beside()
	if online:
		_row("Mute players", _open.bind("mute"), true, "", others)
	else:
		_row("Reassign players", func(): wishes = {}; _open("reassign"), true, "", others)
	if room.phase == "playing":
		_row("Clear the traces", _clear_traces, true, "", others)
	Settings.rows(sheet_list, _open.bind("menu"), _open.bind("help"))
	_row("Leave the game", _open.bind("leave"))


## What the keys do, from the menu and back to it.
func _help() -> void:
	sheet_list.add_child(Help.new())
	_row("Back", _open.bind("menu"))


## How a mission ended, and what comes after it.
func _mission() -> void:
	_head(mission.title)
	var words := Look.label(mission.told, 20, Look.GOLD if mission.done else Look.TEXT)
	words.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	sheet_list.add_child(words)
	if mission.done:
		_row("Next mission" if mission.next else "Play single player", _learn.bind("next"))
	_row("Play again", _learn.bind("again"))
	_row("All missions", _learn.bind("missions"))


func _learn(what: String) -> void:
	close()
	learning.emit(what)


func _ask(title: String, text: String, yes: String, no: String, does: Callable) -> void:
	_head(title)
	var words := Look.label(text, 18, Look.SOFT)
	words.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	sheet_list.add_child(words)
	# What changes nothing comes first, and has the focus
	_row(no, close)
	_row(yes, does)


func _retreat() -> void:
	_ask("Retreat from the round?", "Your tank leaves the round and blows up behind you. Nobody gets points for it, and it costs you nothing.",
		"Retreat", "Cancel", func(): close(); wanted.emit({"type": "retreat"}))


func _mass_kill() -> void:
	_ask("Mass kill?", "Every tank that is left is destroyed, and they share what the winner of the round would have got. Nobody wins the round.",
		"Kill them all", "Cancel", func(): close(); wanted.emit({"type": "massKill"}))


func _leave() -> void:
	_ask("Leave the game?", "Your tank is taken off the field, and you cannot come back to this game.", "Leave", "Stay", func(): close(); left.emit())


func _end() -> void:
	_ask("End the game?", "The game cannot go on without its big screen, and is closed for everyone a while after it is gone.", "End it", "Go on", func(): close(); left.emit())


## Who plays each tank from now on. Unlike in the web game nothing changes before the list is taken: on the way from one
## kind to another the buttons go through those between them, and in the shop each would buy for the tank.
func _reassign() -> void:
	_head("Reassign players")
	var words := Look.label("Who plays each tank from now on. A tank keeps its weapons, its money and its score.", 18, Look.SOFT)
	words.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	sheet_list.add_child(words)
	# Ten tanks in one column are higher than a low window
	var rows := GridContainer.new()
	rows.columns = 2 if tanks.size() > 5 else 1
	rows.add_theme_constant_override("h_separation", 36)
	rows.add_theme_constant_override("v_separation", 9)
	sheet_list.add_child(rows)
	for tank in tanks:
		var id := int(tank.id)
		var choices: Array = ([["human", "You"]] if tank.own else []) + hello.kindNames
		var now := choices.find_custom(func(choice): return choice[0] == wishes.get(id, tank.control))
		var row := Look.stepper(tank.name, choices[now][1], _wish.bind(id, choices[now - 1][0]),
			_wish.bind(id, choices[mini(now + 1, choices.size() - 1)][0]), now > 0, now < choices.size() - 1)
		row.get_child(0).add_theme_color_override("font_color", Field.COLORS[id % Field.COLORS.size()].lightened(0.25))
		row.size_flags_horizontal = SIZE_EXPAND_FILL
		row.custom_minimum_size.x = 440
		rows.add_child(row)
	_row("Reassign", _take_wishes, tanks.any(func(tank): return wishes.get(int(tank.id), tank.control) != tank.control))
	_row("Cancel", close)


func _wish(id: int, control: String) -> void:
	wishes[id] = control
	_open("reassign")


func _take_wishes() -> void:
	for id in wishes:
		wanted.emit({"type": "rules:assign", "id": id, "control": wishes[id]})
	close()


func _is_host() -> bool:
	return room.get("host") != null and int(room.host) == self_id


func _mute() -> void:
	_head("Mute players")
	_tell_words("A player you mute is muted for everyone in the game: its name and what it says are hidden. It still plays." if _is_host()
		else "A player you mute has its name and what it says hidden on this computer only. Nobody is told.")
	for player in room.players:
		if int(player.id) != self_id:
			_row("%s %s" % ["Unmute" if player.get("muted", false) else "Mute", player.name], func(): muting.emit(int(player.id)), true, "mute %d" % player.id)
	_row("Close", close)


## A short text for a bubble over the tank.
func _say() -> void:
	_head("Say something")
	if _me().get("muted", false):
		sheet_list.add_child(Look.label("The host has muted you.", 18, Look.SOFT))
		_row("Close", close)
		return
	var written := Look.field("", "Say something…", 60, func(_text): pass)
	written.name = "saying"
	var send := func(_text := "") -> void:
		var text := written.text.strip_edges()
		close()
		if text != "":
			wanted.emit({"type": "say", "text": text})
	written.text_submitted.connect(send)
	sheet_list.add_child(written)
	_row("Say it", func(): send.call())
	_row("Close", close)
	Look.focus_later(written)


func _weapon_list() -> void:
	_head("Weapons", true)
	var grid := _columns(owned_weapons().size(), 10)
	for weapon in owned_weapons():
		var row := Look.button("%s  %s" % [weapon.name, _left(weapon)], func(): _choose_weapon(weapon.id); close())
		row.name = weapon.id
		row.alignment = HORIZONTAL_ALIGNMENT_LEFT
		Arsenal.put(row, weapon.id)
		row.size_flags_horizontal = SIZE_EXPAND_FILL
		row.custom_minimum_size.x = 236
		grid.add_child(row)
		if weapon.id == weapons.get("selected"):
			row.add_theme_color_override("font_color", Look.GOLD)
			Look.focus_later(row)


func _inventory() -> void:
	_head("Inventory", true)
	var owned: Array = hello.accessories.filter(func(item): return count(item.id) > 0)
	if _defending():
		_tell_words("Raise your shields now, then press Done.", Look.GOLD)
		# They are what the turn is for, and it is short
		owned = owned.filter(func(item): return item.kind == "shield") + owned.filter(func(item): return item.kind != "shield")
	var grid := _columns(owned.size(), 7)
	for item in owned:
		var text := "%s × %d" % [item.name, count(item.id)]
		match item.kind:
			"battery":
				_row(text + ": use one", func(): wanted.emit({"type": "use", "item": item.id}), can_use() and energy < MAX_ENERGY, item.id, grid)
			"shield":
				_row(text + ": engage", func(): wanted.emit({"type": "use", "item": item.id}), can_use(), item.id, grid)
			"parachute":
				_row("%s: %s" % [text, "Deployed" if weapons.parachutes.deployed else "Passive"], _turn_parachutes, can_use(), item.id, grid)
			"trigger":
				_row("%s: %s" % [text, "armed" if contact else "not armed"], func(): contact = not contact; _open("inventory"), _triggers(), item.id, grid)
			"guidance":
				_row(text + (": armed" if guidance == item.id else ""), func(): _arm(item), can_aim(), item.id, grid)
			_:
				var row := HBoxContainer.new()
				row.alignment = BoxContainer.ALIGNMENT_CENTER
				row.size_flags_horizontal = SIZE_EXPAND_FILL
				row.add_theme_constant_override("separation", 9)
				row.add_child(Arsenal.picture(item.id))
				row.add_child(Look.label(text, 18, Look.SOFT))
				grid.add_child(row)
	if count("parachute") > 0:
		var above := int(weapons.parachutes.threshold)
		var threshold := Look.stepper("Parachutes open above a damage of", str(above), _set_threshold.bind(above - 1), _set_threshold.bind(above + 1),
			can_use() and above > THRESHOLDS[0], can_use() and above < THRESHOLDS[1])
		Look.along(threshold)
		sheet_list.add_child(threshold)
	if owned.is_empty():
		sheet_list.add_child(Look.label("You have no accessories. The shop between the rounds sells them.", 18, Look.SOFT))
	var below := _beside()
	if _defending():
		_row("Done", func(): wanted.emit({"type": "done"}), true, "", below)
	if shield > 0:
		_row("Lower the shield", func(): wanted.emit({"type": "lower"}), can_use(), "", below)
	_row("Close", close, true, "", below)


func _set_threshold(to: int) -> void:
	wanted.emit({"type": "parachutes", "threshold": to})


func _arm(item: Dictionary) -> void:
	guidance = "" if guidance == item.id else item.id
	target = null
	close()
	if guidance != "" and item.targeted:
		tell("%s: click its target on the field" % item.name)


## A button of the bar that is held goes on.
func _hold(what: String) -> void:
	holding = {"what": what, "next": HOLD_DELAY, "times": 0}
	_step(what, 5)


func _step(what: String, much: int) -> void:
	match what:
		"less":
			_change_aim({"power": power - much})
		"more":
			_change_aim({"power": power + much})
		"left":
			_change_aim({"angle": angle + 1})
		"right":
			_change_aim({"angle": angle - 1})


func _process(delta: float) -> void:
	if not visible or room.is_empty():
		return
	since_sent += delta
	since_done += delta
	if since_sent >= AIM_INTERVAL:
		_send_aim()
	if not holding.is_empty():
		holding.next -= delta
		if holding.next <= 0.0:
			holding.next += HOLD_INTERVAL
			holding.times += 1
			_step(holding.what, 25 if holding.times > HOLD_FAST else 5)
	if not _can_move():
		moving = false
	_read_pads()
	notice_left -= delta
	notice.visible = notice_left > 0.0 and room.phase == "playing"
	shop.visible = room.phase == "shop" and room.shop != null and not shop.pages.is_empty()
	backdrop.visible = shop.visible
	if shop.visible:
		shop.show_player(_me(), room, seconds)
	elif room.phase != "shop":
		shop.forget()
	if room.phase != "playing" and sheet_kind not in ["", "menu", "leave", "end", "mute", "reassign", "mission", "help"]:
		close()
	field.marks.target = null if not can_aim() else target if target != null else mission.get("spot")
	_show_bar()


func _show_bar() -> void:
	bar.visible = room.phase == "playing" or watches
	if watches:
		parts.turn.text = LOST if offline else ""
		return
	if not bar.visible or weapons.is_empty():
		under.visible = false
		return
	var able := can_aim()
	parts.color.color = Field.COLORS[self_id]
	parts.max.text = "Max: %d" % (energy * 10)
	parts.power.text = "Power %d" % power
	# The angle from the horizon, to either side, as in the original
	parts.angle.text = "%d°%s" % [angle if angle <= 90 else 180 - angle, "" if angle == 90 else " →" if angle < 90 else " ←"]
	for each in ["less", "more", "left", "right"]:
		parts[each].disabled = not able
	for weapon in hello.weapons:
		if weapon.id == weapons.selected:
			parts.weapon.text = "%s %s" % [weapon.name, _left(weapon)]
			if parts.weapon.icon != Arsenal.icon(weapon.id):
				Arsenal.put(parts.weapon, weapon.id)
	var guided := _armed()
	parts.guidance.visible = hello.accessories.any(func(item): return item.kind == "guidance" and count(item.id) > 0)
	parts.guidance.text = guided.get("name", "Guidance").trim_suffix(" Guidance")
	parts.guidance.add_theme_color_override("font_color", Look.TEXT if guided.is_empty() else Look.GOLD)
	parts.inventory.visible = hello.accessories.any(func(item): return count(item.id) > 0) or shield > 0
	parts.say.visible = online
	var why := waiting()
	parts.fire.text = "Done" if _defending() else why if why != "" else "Fire"
	parts.fire.disabled = why != ""
	var turn := _turn_text()
	var time := " · %d" % seconds if seconds > 0 and _turn_is_timed() else ""
	var place: float = parts.turn.size.x + parts.clock.size.x
	under.visible = turn != "" and place < TURN_WIDTH
	under.text = turn + time
	under.reset_size()
	parts.turn.text = "" if under.visible else turn
	parts.clock.text = "" if under.visible else time
	for each in [parts.turn, parts.clock, under]:
		each.add_theme_color_override("font_color", Look.GOLD if can_use() and not _reloading() else Look.TEXT)
	if is_instance_valid(clock):
		clock.text = str(seconds) if seconds > 0 and can_use() else ""


func _turn_text() -> String:
	if offline:
		return LOST
	if over:
		return ""
	if energy <= 0:
		return "Your tank was destroyed." + (" Fast-forwarding the rest of the round." if Engine.time_scale > 1.0 else "")
	if _given():
		return "A computer plays your tank"
	if room.defense != null:
		if _defending():
			return "Auto Defense"
		var others: Array = room.defense.owners.filter(func(id): return not room.defense.done.has(id) and room.alive.has(id))
		return "%s defends" % Board._name(room, others[0]) if others.size() == 1 else "%d players defend" % others.size()
	if moving:
		return "Moving · %d fuel" % count("fuel")
	if room.settings.turns == "synchronous":
		if room.volley == null:
			return "The shots are on their way"
		var left: int = room.alive.filter(func(id): return not room.volley.ready.has(id)).size()
		return "Ready: waiting for %d" % left if _is_set() else "Set your shot and fire"
	if room.turn == null:
		return "Reloading" if _reloading() else "Fire when you like" if room.settings.turns == "live" else ""
	if _my_turn():
		return "Your turn"
	if int(room.turn.player) == self_id:
		return "Your shot is on its way"
	return "%s is aiming" % Board._name(room, room.turn.player)


## Whether what is told of the turn has the time after it: not while the shots fly, or while another aims.
func _turn_is_timed() -> bool:
	if offline or over or energy <= 0 or _given():
		return false
	return room.defense != null or room.volley != null or _my_turn()


func _read_pads() -> void:
	var listens: bool = room.phase == "playing" and not is_open() and not watches
	for device in pads:
		# What is held while a list is open does nothing, and nothing after it before it is let go
		for each in Controls.read_pad(func(control): return Controls.pushed(device, control), pads[device], Time.get_ticks_msec()):
			if listens and room.phase == "playing" and not is_open():
				press(each.key, each.shift, each.repeat)


func _input(event: InputEvent) -> void:
	if (event is InputEventJoypadButton or event is InputEventJoypadMotion) and not pads.has(event.device):
		pads[event.device] = {}
	# The lobby is a page of the menu for those who play
	if not visible or room.is_empty() or (room.phase == "lobby" and not watches):
		return
	if event is InputEventKey and event.keycode == KEY_PAUSE:
		get_viewport().set_input_as_handled()
		if event.pressed and not event.echo:
			if sheet_kind in PAUSE:
				close()
			elif sheet_kind != "mission":
				_open("menu")
		return
	if is_open():
		if event.is_action_pressed("ui_cancel") or (event is InputEventKey and event.pressed and event.keycode == KEY_F1):
			get_viewport().set_input_as_handled()
			# The button that closes the list is not heard as one of the round as well
			_read_pads()
			if sheet_kind == "mission":
				_learn("missions")
			elif sheet_kind == "help":
				_open("menu")
			else:
				close()
		return
	if room.phase != "playing" or watches:
		if event is InputEventKey and event.pressed and event.keycode in [KEY_F1, KEY_ESCAPE] \
			or event is InputEventJoypadButton and event.pressed and event.button_index == JOY_BUTTON_START:
			get_viewport().set_input_as_handled()
			_open("menu")
		return
	if event is InputEventKey:
		# M is for the sound in all of the game, and F2 for the look of the field
		if event.pressed and event.keycode not in [KEY_M, KEY_F2] and not (event.ctrl_pressed or event.alt_pressed or event.meta_pressed):
			get_viewport().set_input_as_handled()
			press(Controls.key_name(event), event.shift_pressed, event.echo)
	elif event is InputEventJoypadButton or event is InputEventJoypadMotion:
		# Read in _read_pads: here they would go through the buttons
		get_viewport().set_input_as_handled()


## The mouse on the field, which the web game has only for a target: held down, the turret turns to where it points,
## as on the dial of the web game, and the wheel sets the power.
func _unhandled_input(event: InputEvent) -> void:
	if not visible or is_open() or not can_aim():
		return
	if event is InputEventMouseButton and event.pressed:
		var step := 1 if event.shift_pressed else 5
		match event.button_index:
			MOUSE_BUTTON_WHEEL_UP:
				_change_aim({"power": power + step})
			MOUSE_BUTTON_WHEEL_DOWN:
				_change_aim({"power": power - step})
			MOUSE_BUTTON_LEFT:
				var at := field.point_at(event.position)
				if _armed().get("targeted", false):
					target = at.clamp(Vector2.ZERO, field.size)
				else:
					_point_at(at)
	elif event is InputEventMouseMotion and event.button_mask & MOUSE_BUTTON_MASK_LEFT and not _armed().get("targeted", false):
		_point_at(field.point_at(event.position))


func _point_at(at: Vector2) -> void:
	for tank in field.tanks:
		if int(tank.id) == self_id:
			var way := at - Vector2(tank.x, tank.y - Field.TANK_HEIGHT)
			# Below the horizon the turret stays at the end of its side
			_change_aim({"angle": (0 if way.x >= 0 else 180) if way.y >= 0 else roundi(rad_to_deg(atan2(-way.y, way.x)))})
