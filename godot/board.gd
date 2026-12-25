class_name Board
extends Control
## What is shown outside the shooting: how to join, the result of a round, that the shop is open, and how the game
## ended. The rules of the ranking are those of client/components/Standings.tsx.

const TEAMS := ["Vanguard", "Aegis"]

## In single player: that the player at the computer has chosen what comes after the game.
signal chosen(what: String)

## The player at this computer, or -1 on a screen that everyone watches. Its words are those of client/views/Controller.tsx.
var me := -1
## In an online game: only its host can start another, in the same room.
var online := false
var shown := ""
var panel := PanelContainer.new()
var list := VBoxContainer.new()


func _ready() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	var middle := CenterContainer.new()
	middle.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(middle)
	var back := StyleBoxFlat.new()
	back.bg_color = Color(0.03, 0.04, 0.09, 0.86)
	back.border_color = Color(0.64, 0.64, 1.0, 0.45)
	back.set_border_width_all(1)
	back.set_corner_radius_all(12)
	back.set_content_margin_all(28)
	panel.add_theme_stylebox_override("panel", back)
	list.add_theme_constant_override("separation", 12)
	panel.add_child(list)
	middle.add_child(panel)
	visible = false


## Shows what the room is at now. It is made again only when something in it has changed.
func tell(room: Dictionary, code: String, page: String, watches: bool, result: Dictionary, seconds: int) -> void:
	var phase: String = room.get("phase", "")
	# The player at the computer has a shop of its own
	visible = phase in (["finished"] if me >= 0 else ["lobby", "shop", "finished"]) or (phase == "playing" and not result.is_empty())
	if not visible:
		shown = ""
		return
	var now := str([phase, room.players, room.round, code, page, result, seconds, room.get("shop"), room.get("again"), room.get("host")])
	if now == shown:
		return
	shown = now
	for each in list.get_children():
		list.remove_child(each)
		each.queue_free()
	match phase:
		"lobby":
			_lobby(room, code, page, watches)
		"playing":
			_write("Round %d of %d" % [result.round, room.settings.rounds], 20, Color("a2a2ff"))
			_write(_winner_of(room, result) if me < 0 else _told_to_me(room, result), 34)
			_standings(room, false)
			if me >= 0:
				_write("The next round starts in a moment." if result.round < room.settings.rounds else "That was the last round.", 18, Color("c8c8dc"))
		"shop":
			var ready: Array = room.shop.ready if room.shop != null else []
			_write("The shop is open", 34)
			_write("Round %d of %d starts when everyone is ready%s. %d of %d ready." % [room.round + 1, room.settings.rounds,
				", or in %d s" % seconds if seconds > 0 else "", ready.size(), room.players.size()], 18, Color("c8c8dc"))
			_standings(room, true, ready)
		"finished":
			var winner := champion(room)
			if me >= 0:
				_end(room, winner)
				return
			_write("%s wins the game" % winner if winner != "" else "It's a draw!", 38)
			_standings(room, false)
			if room.again != null:
				var names: Array = room.again.chosen.map(func(id): return _name(room, id))
				_write("The next game starts %s with those who choose Play again on their phones." %
					("in %d s" % seconds if seconds > 0 else "now"), 18, Color("c8c8dc"))
				_write("In it: %s." % ", ".join(names) if names.size() > 0 else "Nobody has chosen yet.", 18, Color("c8c8dc"))
			if online and room.get("host") != null:
				_write("%s can start another game. This screen follows the room into it." % _name(room, room.host), 18, Color("c8c8dc"))
			if not watches:
				_write("Enter goes back to the lobby", 18, Color("a2a2ff"))


func _told_to_me(room: Dictionary, result: Dictionary) -> String:
	if result.get("team") != null:
		return "Your team won the round!" if int(result.team) == _team_of(room, me) else "Team %s won the round." % TEAMS[int(result.team)]
	if result.winner != null and int(result.winner) == me:
		return "You won the round!"
	return "Nobody is left." if result.winner == null else "%s won the round." % _name(room, result.winner)


## How the game went for the player at the computer: won, lost, or a draw when nobody was better and it was among the best.
static func ending(room: Dictionary, id: int) -> String:
	var players := ranked(room)
	var by := _by(room)
	var mine: Array = players.filter(func(player): return int(player.id) == id)
	if by_team(room):
		return "draw" if champion(room) == "" else "won" if champion(room) == TEAMS[_team_of(room, id)] else "lost"
	if champion(room) != "":
		return "won" if int(players[0].id) == id else "lost"
	return "draw" if not mine.is_empty() and mine[0][by] == players[0][by] else "lost"


func _end(room: Dictionary, winner: String) -> void:
	var how := ending(room, me)
	_write({"won": "Victory!", "lost": "Defeat", "draw": "It's a draw!"}[how], 44)
	var told := "You won the game!" if how == "won" else "%s wins the game!" % winner if winner != "" else "Nobody won more rounds than the others."
	if by_team(room):
		told = "Your team won the game!" if how == "won" else "Team %s wins the game!" % winner if winner != "" else "No team won more rounds than the others."
	_write(told, 20, Color("c8c8dc"))
	_standings(room, false)
	var host: bool = room.get("host") != null and int(room.host) == me
	if online and not host and room.get("host") != null:
		_write("%s can start the next game." % _name(room, room.host), 18, Color("c8c8dc"))
	var row := HBoxContainer.new()
	row.theme = Look.theme()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 14)
	for each in [["Play again", "again"], ["Change settings", "settings"], ["Leave the game", "leave"]]:
		if online and (each[1] == "settings" or (each[1] == "again" and not host)):
			continue
		var choice := Look.button(each[0], func(): chosen.emit(each[1]))
		choice.name = each[0]
		row.add_child(choice)
	list.add_child(row)
	Look.focus(row)


func _lobby(room: Dictionary, code: String, page: String, watches: bool) -> void:
	var full: bool = room.players.size() >= room.settings.maxPlayers
	if code == "":
		_write("Waiting for players", 34)
	elif full:
		_write("The game is full", 34)
	else:
		var picture := _qr("%s/#/join/%s" % [page, code])
		if picture != null:
			list.add_child(picture)
		_write("Scan with the camera of your phone to join", 18, Color("c8c8dc"))
		_write("or open %s and join with the code" % page.get_slice("//", 1), 18, Color("c8c8dc"))
		_write("%s %s" % [code.left(3).to_upper(), code.substr(3).to_upper()], 40)
	_write("%d of %d players" % [room.players.size(), room.settings.maxPlayers], 18, Color("a2a2ff"))
	# Under the QR code ten players in one column are higher than a low window
	var names := GridContainer.new()
	names.columns = 2 if room.players.size() > 4 else 1
	names.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	names.add_theme_constant_override("h_separation", 40)
	list.add_child(names)
	for player in room.players:
		_write(player.name + ("" if player.connected else " (disconnected)"), 22, Field.COLORS[int(player.id) % Field.COLORS.size()].lightened(0.25), names)
	if not watches and room.players.size() > 1:
		_write("Enter starts the game", 18, Color("a2a2ff"))


func _qr(text: String) -> TextureRect:
	var rows := Qr.encode(text)
	if rows.is_empty():
		return null
	# With the empty border of four modules that the code needs
	var image := Image.create(rows.size() + 8, rows.size() + 8, false, Image.FORMAT_L8)
	image.fill(Color.WHITE)
	for y in rows.size():
		for x in rows.size():
			if rows[y][x]:
				image.set_pixel(x + 4, y + 4, Color.BLACK)
	var picture := TextureRect.new()
	picture.texture = ImageTexture.create_from_image(image)
	picture.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	picture.custom_minimum_size = Vector2.ONE * 264
	picture.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	return picture


func _write(text: String, text_size: int, color := Color.WHITE, to: Container = list) -> void:
	var label := Label.new()
	label.text = text
	label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	label.add_theme_font_size_override("font_size", text_size)
	label.add_theme_color_override("font_color", color)
	to.add_child(label)


func _standings(room: Dictionary, money: bool, ready: Array = []) -> void:
	var table := GridContainer.new()
	table.columns = 4
	table.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	table.add_theme_constant_override("h_separation", 34)
	var place := 0
	for player in ranked(room):
		place += 1
		var color: Color = Field.COLORS[int(player.id) % Field.COLORS.size()].lightened(0.25)
		var team: String = "  " + TEAMS[int(player.team)] if in_teams(room) else ""
		var sum := int(player.money if money else player.score)
		var wins := "%d won" % player.wins
		if ready.has(player.id):
			wins += "  ready"
		for each in [["%d." % place, Color("a2a2ff")], [player.name + team, color], [_dollars(sum), Color.WHITE], [wins, Color("c8c8dc")]]:
			var label := Label.new()
			label.text = each[0]
			label.add_theme_font_size_override("font_size", 24)
			label.add_theme_color_override("font_color", each[1])
			if each[0] == _dollars(sum):
				label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
			table.add_child(label)
	list.add_child(table)


static func _dollars(sum: int) -> String:
	var digits := str(absi(sum))
	for at in range(digits.length() - 3, 0, -3):
		digits = digits.insert(at, ",")
	return ("-$" if sum < 0 else "$") + digits


static func _name(room: Dictionary, id) -> String:
	for player in room.players:
		if player.id == id:
			return player.name
	return "?"


static func _winner_of(room: Dictionary, result: Dictionary) -> String:
	if result.get("team") != null:
		return "%s wins" % TEAMS[int(result.team)]
	return "Nobody is left" if result.winner == null else "%s wins" % _name(room, result.winner)


## Whether the game is played in teams: not when everyone is in the same one.
static func in_teams(room: Dictionary) -> bool:
	return room.settings.teams != "none" and room.players.any(func(player): return player.team != room.players[0].team)


## Whether a team wins the game, and not a player: in a Vicious game they are against each other at the end.
static func by_team(room: Dictionary) -> bool:
	return in_teams(room) and room.settings.teams != "vicious"


static func _team_of(room: Dictionary, id: int) -> int:
	for player in room.players:
		if int(player.id) == id:
			return int(player.team)
	return -1


## Those who joined only the next game have no result in this one.
static func ranked(room: Dictionary) -> Array:
	var joined: Array = room.again.joined if room.get("again") != null else []
	var players: Array = room.players.filter(func(player): return not joined.has(player.id))
	var by := _by(room)
	players.sort_custom(func(a, b): return a[by] > b[by] or (a[by] == b[by] and a.id < b.id))
	return players


static func _by(room: Dictionary) -> String:
	return "score" if room.settings.scoring == "greedy" else "wins"


## Who has won the game, or nothing when nobody is better than the others.
static func champion(room: Dictionary) -> String:
	var players := ranked(room)
	if by_team(room):
		var wins := [0, 0]
		for player in players:
			wins[int(player.team)] = maxi(wins[int(player.team)], int(player.wins))
		return "" if wins[0] == wins[1] else TEAMS[0 if wins[0] > wins[1] else 1]
	var by := _by(room)
	if players.is_empty() or (players.size() > 1 and players[0][by] == players[1][by]):
		return ""
	return players[0].name if by == "score" or players[0].wins > 0 else ""
