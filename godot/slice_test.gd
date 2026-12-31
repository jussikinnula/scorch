extends SceneTree
## Plays a short single player game from the menu to the results and back, with the keyboard, the mouse and a controller
## as the engine gets them. The rules run beside it, so node godot/rules.mjs comes first. Run with:
## godot --headless --path godot --script slice_test.gd -- --part=round
## godot --headless --path godot --script slice_test.gd -- --part=game
## godot --headless --path godot --script slice_test.gd -- --part=turns
## godot --headless --path godot --script slice_test.gd -- --part=lessons
## The online games need a server, which is not to be the one of others: see README.md. Then
## godot --headless --path godot --script slice_test.gd -- --part=online --api=ws://localhost:4197
## The parts are games of their own and can run at the same time, in about half a minute. With a window, and
## --pictures=<folder> after the part, a picture of each screen is saved too, or with --measure=1 the times of the frames
## are told at the end (not both, for saving a picture takes longer than a frame).

var main: Node
var pictures := ""
var part := "round"
## The times of each frame while a game is on, in milliseconds: on the graphics chip, and from the one before.
var measured: Array[PackedFloat32Array] = [PackedFloat32Array(), PackedFloat32Array()]
var measures := false
var frame_before := 0
var checked := 0
var failed := 0


func _initialize() -> void:
	for argument in OS.get_cmdline_user_args():
		part = argument.trim_prefix("--part=") if argument.begins_with("--part=") else part
		pictures = argument.trim_prefix("--pictures=") if argument.begins_with("--pictures=") else pictures
		measures = measures or argument == "--measure=1"
	# The mouse of whoever sits at the computer goes through the window, or it would spoil the clicks of the test
	root.mouse_passthrough = true
	Settings.keep = false
	main = load("res://main.tscn").instantiate()
	root.add_child(main)
	if measures:
		RenderingServer.viewport_set_measure_render_time(root.get_viewport_rid(), true)
		process_frame.connect(_measure)
	_play.call_deferred()


func _measure() -> void:
	var now := Time.get_ticks_usec()
	if main.room.get("phase") == "playing" and frame_before > 0:
		measured[0].append(RenderingServer.viewport_get_measured_render_time_gpu(root.get_viewport_rid()))
		measured[1].append((now - frame_before) / 1000.0)
	frame_before = now


func _tell_measured() -> void:
	for i in 2:
		var times := measured[i]
		times.sort()
		var last := times.size() - 1
		if last >= 0:
			print("%s at %s: %d frames, median %.2f ms, 99 of 100 within %.2f ms, longest %.2f ms" %
				[["On the graphics chip", "A whole frame"][i], root.size, last + 1, times[last / 2], times[last * 99 / 100], times[last]])


func _play() -> void:
	AudioServer.set_bus_mute(0, true)
	# Without a screen the window is a small square, and the game would fill that shape
	if DisplayServer.get_name() == "headless":
		root.size = Vector2i(1280, 720)
	_check(main.menu.visible and not main.field.visible, "the menu is drawn before the field is warmed up")
	_check(root.get_visible_rect().size.is_equal_approx(Vector2(1280, 720)) or DisplayServer.get_name() != "headless", "the window is of the shape of the field")
	var waits: String = main.menu.waits
	_check(_tells(waits), "it tells why the first start takes long")
	await _until(func(): return main.field.visible, "the field is warmed up", 10)
	_check(_tells(waits), "which it still tells then, whether the rules are ready or not")
	_check(main.field.resting, "what is on it is made ready before it is drawn")
	await _until(func(): return main.menu.waits == "", "the field is ready", 10)
	_check(not main.field.resting, "and is drawn when the menu no longer tells of the wait")
	_check(ProjectSettings.get_setting("rendering/anti_aliasing/quality/msaa_3d") == root.msaa_3d, "the engine makes it ready with the smoothing it is drawn with")
	await _until(func(): return not main.menu.hello.is_empty(), "the rules have started", 10)
	# The menu was made anew, and its buttons have their places only when it has been laid out
	await _wait(0.1)
	_check(not _tells(waits), "and no longer when it is ready")
	await _picture("menu")
	await {"round": _round, "game": _game, "turns": _turns, "lessons": _lessons, "online": _online}[part].call()
	_finish()


func _finish() -> void:
	if measures:
		_tell_measured()
	print("%s: %d things checked, %d failed" % [part, checked, failed])
	quit(1 if failed > 0 else 0)


## The menus and a round with the keyboard, the mouse and a controller.
func _round() -> void:
	_check(_focus() == "Single player", "the first entry has the focus")
	var behind: Backdrop = main.menu.backdrop
	var film := behind.film
	_check(film.is_playing() and not film.paused and behind.picture.texture != Backdrop.still, "the battle goes on behind the menu")
	Settings.values.quality = "low"
	main.menu.make()
	_check(film.paused and behind.picture.texture == Backdrop.still, "it is a still picture with the low graphics")
	Settings.values.quality = "auto"
	main.menu.make()
	_check(not film.paused and behind.picture.texture != Backdrop.still, "and goes on with the others")
	await _wait(0.1)
	await _key(KEY_DOWN)
	_check(_focus() == "Hotseat game", "an arrow goes to the next entry")
	for i in 2:
		await _key(KEY_DOWN)
	_check(_focus() == "Learn to play", "the less important ones come after the games")
	await _key(KEY_RIGHT)
	await _weapons()
	await _key(KEY_LEFT)
	await _key(KEY_DOWN)
	await _key(KEY_ENTER)
	await _picture("settings")
	_check(main.menu.page == "settings", "Enter opens the settings")
	await _click(_button("effects"))
	_check(AudioServer.is_bus_mute(AudioServer.get_bus_index("Effects")), "a click turns the effects off")
	await _click(_button("effects"))
	for i in 2:
		await _click(_button("flight"))
	_check(Settings.values.flight == "speed", "and the flight sounds follow the speed")
	for i in 2:
		await _click(_button("flight"))
	_check(Settings.values.flight == "height", "or the height, after they were off")
	_check(_button("quality").text == "Graphics: auto (high)", "the graphics are chosen by the computer at first")
	for each in ["high", "medium", "low", "high"]:
		await _click(_button("quality"))
		await _until(func(): return main.field.quality == each, "the graphics are " + each, 2)
		var deep := main.field as DepthField
		_check(deep == null or (root.scaling_3d_scale == DepthField.QUALITIES[each].scale and deep.sunlight.shadow_enabled == (each != "low")), "and the field is drawn so")
		var steps: int = main.field.sky.material.get_shader_parameter("cloud_steps")
		_check(steps == Field.CLOUD_STEPS[each] and (deep == null or deep.backdrop.material_override.get_shader_parameter("cloud_steps") == steps), "with as many steps through the clouds in both skies")
	_check(Settings.values.quality == "auto", "and are chosen by it again after the last one")
	Settings.auto.level = "medium"
	await _until(func(): return main.field.quality == "medium", "the graphics that the computer gets lower are those of the field", 2)
	main.menu.make()
	_check(_button("quality").text == "Graphics: auto (medium)", "and the settings tell so")
	Settings.auto.level = "high"
	await _wait(0.1)
	await _click(_button("keys"))
	await _picture("keys")
	_check(main.menu.page == "help" and _on_screen(main.menu.list.get_parent()) and _on_screen(_button("Back")), "the page of the keys fits on the screen")
	await _key(KEY_ESCAPE)
	_check(main.menu.page == "settings", "and Escape goes back to the settings")
	await _click(_button("volume quiet"))
	_check(is_equal_approx(AudioServer.get_bus_volume_db(0), -6.0), "the volume is chosen")
	_check(not AudioServer.is_bus_mute(0), "and a volume turns the sound on")
	await _key(KEY_M)
	_check(AudioServer.is_bus_mute(0) and _is_gold("volume off") and not _is_gold("volume quiet"), "M turns it off, and the settings tell so")
	await _key(KEY_M)
	_check(not AudioServer.is_bus_mute(0) and _is_gold("volume quiet"), "and on again as loud as it was")
	await _click(_button("volume off"))
	await _click(_button("effects"))
	await _click(_button("effects"))
	_check(AudioServer.is_bus_mute(0) and _is_gold("volume off"), "a click turns it off too, and the other settings leave it so")
	await _key(KEY_ESCAPE)
	await _key(KEY_ENTER)
	_check(main.menu.page == "solo" and _focus() == "start", "a new game can be started at once")
	await _picture("setup")
	await _presets()
	for i in 2:
		await _click(_button("less Computer opponents"))
	_check(main.menu.setup.settings.maxPlayers == 2, "a click takes an opponent away")
	_button("less Rounds").grab_focus()
	await _pad(JOY_BUTTON_A)
	_check(main.menu.setup.settings.rounds == 2, "A of a controller takes a round away")
	main.menu.setup.more = {"seed": 11}
	_button("start").grab_focus()
	await _key(KEY_ENTER)
	await _until(func(): return main.room.get("phase") == "playing", "the round begins", 5)
	_check(film.paused and main.player.backdrop.film.paused, "the battle behind the menu waits while the menu is not seen")

	await _my_turn()
	var before: int = main.player.angle
	await _key(KEY_LEFT)
	_check(main.player.angle == mini(180, before + 1), "an arrow turns the turret: %d to %d" % [before, main.player.angle])
	before = main.player.power
	await _key(KEY_DOWN)
	_check(main.player.power == before - 5, "an arrow sets the power")
	await _picture("round")
	await _key(KEY_SPACE)
	await _until(func(): return not main.field.shots.is_empty(), "the space bar fires", 3)
	var sounds: Sounds = main.field.sounds
	await _until(func(): return sounds.pitch > 0.0 and sounds.held.has("flight"), "the shot has a tone", 2)
	var flown: Array = sounds.shots.filter(func(shot): return not shot.has("landed"))
	if not flown.is_empty():
		_check(is_equal_approx(sounds.pitch, clampf(1010.0 + 3.97 * (sounds.left_at - flown.map(func(shot): return shot.y).min()), 75.0, 6000.0)),
			"as high as the original has it: %s" % sounds.pitch)
	await _wait(0.4)
	await _picture("shot")
	await _paused("the shot", func(): return main.field.shots)
	await _my_turn()
	await _change_look()
	var tank: Dictionary = main.field.tanks.filter(func(each): return int(each.id) == main.player.self_id)[0]
	await _mouse(main.field.get_global_transform_with_canvas() * Vector2(tank.x + 80, tank.y - Field.TANK_HEIGHT - 80))
	_check(main.player.angle == 45, "the turret turns to where the mouse points: %d" % main.player.angle)
	before = main.player.power
	await _mouse(Vector2(640, 300), MOUSE_BUTTON_WHEEL_DOWN)
	_check(main.player.power == before - 5, "the wheel sets the power")
	await _click(main.player.parts.fire)
	await _until(func(): return not main.field.shots.is_empty(), "the fire button fires", 3)
	await _my_turn()
	before = main.player.angle
	await _axis(JOY_AXIS_RIGHT_X, -1.0, 0.6)
	_check(main.player.angle > before + 3, "the right stick turns the turret for as long as it is held")
	await _pad(JOY_BUTTON_START)
	_check(main.player.sheet_kind == "menu", "Menu opens the System menu")
	await _pad(JOY_BUTTON_B)
	_check(not main.player.is_open(), "B closes it")
	await _axis(JOY_AXIS_TRIGGER_RIGHT, 1.0, 0.1)
	await _until(func(): return not main.field.shots.is_empty(), "RT fires", 3)
	await _reassign()


## The page of the weapons, with a scene of each.
func _weapons() -> void:
	await _key(KEY_ENTER)
	_check(main.menu.page == "weapons" and _focus() == "about " + Arsenal.items.keys()[0], "all the weapons are on a page")
	await _picture("weapons-page")
	await _click(_button("about missile"))
	await _scene("missile")
	await _picture("scene")
	await _key(KEY_TAB)
	_check(Demo.shown != null and Demo.shown.id != "missile", "Tab goes on to the next one")
	await _key(KEY_RIGHT)
	_check(_focus() == "scene", "an arrow goes to the button of the scene")
	await _key(KEY_ENTER)
	_check(Demo.shown == null and _button("scene").text == "Watch it", "which stops it")
	await _key(KEY_ESCAPE)
	_check(main.menu.page == "weapons" and _focus().begins_with("about "), "Escape goes back to the list")
	await _key(KEY_ESCAPE)
	_check(main.menu.page == "home" and _focus() == "Weapons" or _focus() == "Single player", "and to the menu")
	_button("Weapons").grab_focus()


## The scene that is shown plays: something is fired in it, and goes off.
func _scene(id: String) -> void:
	await _until(func(): return Demo.shown != null and Demo.shown.id == id and Demo.shown.field != null and Demo.shown.field.terrain != null, "the scene of %s begins" % id, 5)
	var demo: Demo = Demo.shown
	await _until(func(): return not demo.field.shots.is_empty(), "something is fired in it", 8)
	await _until(func(): return demo.field.blasts.get_children().any(func(blast): return blast.radius > 10.0 and blast.position.x > 20.0), "and goes off", 10)
	_check(demo.field.sounds.held.is_empty() and demo.field.sounds.silent, "in silence")


## The tutorial: missions done with the keys and a controller, their ends, and what is kept of them. And what is new.
func _lessons() -> void:
	var menu: Menu = main.menu
	_check(Menu.link_to("abcdef") == "https://scorch.mobile/play/#/join/abcdef", "a link leads to where the web game is")
	await _click(_button("What's new"))
	await _until(func(): return not menu.releases.is_empty(), "the changes are told", 5)
	await _wait(0.2)
	_check(menu.releases[0].version == menu.hello.version and menu.news.get_parsed_text().begins_with(menu.hello.version), "the newest first")
	await _picture("news")
	for each in [KEY_DOWN, KEY_PAGEDOWN]:
		var before := menu.news.get_v_scroll_bar().value
		await _key(each)
		_check(menu.news.get_v_scroll_bar().value > before, "the keys scroll them")
	await _pad(JOY_BUTTON_LEFT_SHOULDER)
	_check(menu.news.get_v_scroll_bar().value < 100.0, "and a controller")
	await _key(KEY_ESCAPE)

	await _click(_button("Learn to play"))
	await _wait(0.1)
	_check(menu.page == "tutorial" and _focus() == "go on", "the tutorial can be started at once")
	await _picture("missions")
	await _key(KEY_ENTER)
	await _wait(0.1)
	_check(menu.page == "mission" and menu.mission == "first-shot" and _focus() == "go on", "with its first mission")
	await _picture("mission")
	await _key(KEY_ENTER)
	await _begins("first-shot")
	_check(main.mission.progress == "Shots left: 8/8" and main.mission_told.visible, "what is to be done is told over the field")
	await _aim_and_fire(45, 200)
	await _until(func(): return main.mission.progress == "Shots left: 7/8" and main.mission.feedback != null, "a miss tells what to change", 12)
	await _wait(0.1)
	await _picture("mission-miss")
	await _until(func(): return main.player.waiting() == "", "the tank is ready again", 10)
	await _aim_and_fire(45, 354)
	await _until(func(): return main.player.sheet_kind == "mission", "a hit does the mission", 15)
	_check(main.player.mission.done and Lessons.done(menu.hello.missions) == ["first-shot"], "and it is kept")
	_check(not main.board.visible and _focus() == "Next mission", "and the next one can be gone on with")
	await _picture("mission-done")
	await _pad(JOY_BUTTON_A)
	_check(menu.visible and menu.mission == "over-the-hill" and main.room.is_empty(), "to its page")
	await _key(KEY_ESCAPE)
	await _wait(0.1)
	_check(menu.page == "tutorial" and _button("go on").text == "Continue: Over the hill", "the list goes on where it was left")
	await _picture("missions-one-done")

	await _click(_button("mission fuel"))
	await _click(_button("go on"))
	await _begins("fuel")
	await _wait(0.1)
	_check(main.field.marks.target != null and is_equal_approx(main.field.marks.target.x, 346.0), "the spot to drive to is marked")
	await _picture("mission-fuel")
	await _axis(JOY_AXIS_LEFT_X, -1.0, 0.3)
	_check(main.player.count("fuel") < 100, "the stick drives the tank")
	await _key(KEY_F1)
	_check(_button_or_null("Mass kill") == null, "the menu is that of a mission")
	await _click(_button("keys"))
	_check(main.player.sheet_kind == "help" and main.paused and _on_screen(main.player.sheet), "the keys are told in a round too, which waits")
	await _picture("keys-round")
	await _key(KEY_ESCAPE)
	_check(main.player.sheet_kind == "menu" and main.paused, "and Escape goes back to the menu")
	await _picture("mission-menu")
	await _click(_button("Restart the mission"))
	await _begins("fuel")
	_check(main.player.count("fuel") == 100 and not main.paused, "it starts over the same")
	await _axis(JOY_AXIS_LEFT_X, 1.0, 5.0)
	await _until(func(): return main.player.sheet_kind == "mission", "the mark is reached", 5)
	_check(main.player.mission.done, "with fuel left: %s" % main.player.mission.told)
	await _click(_button("All missions"))

	await _click(_button("mission shield"))
	await _click(_button("go on"))
	await _begins("shield")
	await _until(func(): return main.mission.progress != null, "the time to the shot is told", 3)
	await _key(KEY_F1)
	await _wait(0.4)
	var left: String = main.mission.progress
	await _wait(2.5)
	_check(main.mission.progress == left, "but it stands still with the game")
	await _key(KEY_ESCAPE)
	await _until(func(): return main.player.sheet_kind == "mission", "a tank with no shield is hit", 25)
	_check(not main.player.mission.done and main.player.mission.told.contains("Shield") and _focus() == "Play again", "which fails the mission")
	await _picture("mission-failed")
	await _key(KEY_ENTER)
	await _begins("shield")
	await _key(KEY_E)
	await _until(func(): return main.player.shield > 0, "E puts up the shield", 3)
	await _until(func(): return main.player.sheet_kind == "mission", "which takes the shot", 25)
	_check(main.player.mission.done, "and the mission is done")
	await _key(KEY_ESCAPE)
	_check(menu.page == "tutorial" and Lessons.done(menu.hello.missions).size() == 3, "Escape goes to the list")

	await _click(_button("mission shop"))
	await _click(_button("go on"))
	await _until(func(): return main.player.shop.visible and int(main.player._me().money) == 10000, "the mission of the shop begins in it", 5)
	_check(not main.mission_told.visible, "and nothing is over it")
	await _key(KEY_F1)
	await _click(_button("All missions"))
	menu.show_mission("battle")
	await _wait(0.1)
	await _key(KEY_ENTER)
	await _until(func(): return main.player.can_use(), "the battle begins", 10)
	await _key(KEY_R)
	await _click(_button("Retreat"))
	await _until(func(): return main.player.sheet_kind == "mission", "a battle is lost by leaving it", 15)
	_check(not main.player.mission.done and not main.board.visible, "and told as a mission")
	await _click(_button("All missions"))
	await _click(_button("start over"))
	_check(Lessons.done(menu.hello.missions).is_empty(), "and all can be started over")


## The mission has begun on the field.
func _begins(id: String) -> void:
	await _until(func(): return main.mission.get("started", false) and main.mission.has("outcome") and main.player.can_use() \
		and main.player.waiting() == "" and not main.player.weapons.is_empty(), "the mission %s begins" % id, 6)
	await _wait(0.1)


func _aim_and_fire(angle: int, power: int) -> void:
	main.player._change_aim({"angle": angle, "power": power})
	await _key(KEY_SPACE)


## Setups that are kept by a name.
func _presets() -> void:
	var menu: Menu = main.menu
	await _click(_button("save preset"))
	await _wait(0.1)
	var written := root.gui_get_focus_owner() as LineEdit
	_check(written != null, "the name is asked")
	await _key(KEY_ENTER)
	_check(menu.preset_problem != "" and not menu.asking.is_empty(), "a preset needs a name")
	await _wait(0.1)
	written = root.gui_get_focus_owner() as LineEdit
	written.text = "Long game"
	written.text_changed.emit(written.text)
	menu.setup.settings.rounds = 9
	await _key(KEY_ENTER)
	_check(menu.setup.preset == "Long game" and menu.asking.is_empty(), "Enter saves it, and starts no game")
	menu._choose("rounds", 3)
	await _picture("preset")
	_check(not menu._as_preset(Menu._all_presets()[0]), "it is told that the page has changed")
	menu.open("hotseat")
	await _wait(0.1)
	await _click(_button("more Preset"))
	_check(menu.setup.settings.rounds == 9 and menu.setup.preset == "Long game", "it can be chosen in the other ways to play")
	await _click(_button("rename preset"))
	await _wait(0.1)
	written = root.gui_get_focus_owner() as LineEdit
	written.text = "Longer"
	written.text_changed.emit(written.text)
	await _click(_button("yes preset"))
	_check(menu.setups["solo"].preset == "Longer", "a new name is known on every page")
	menu.open("solo")
	await _wait(0.1)
	await _click(_button("less Preset"))
	await _click(_button("more Preset"))
	_check(menu.setup.settings.rounds == 9, "and it is put on the page again")
	await _click(_button("delete preset"))
	await _wait(0.1)
	await _key(KEY_ESCAPE)
	_check(Menu._all_presets().size() == 1 and menu.page == "solo", "Escape deletes nothing")
	await _click(_button("delete preset"))
	await _click(_button("yes preset"))
	_check(Menu._all_presets().is_empty() and menu.setup.preset == "", "it is deleted")
	await _click(_button("Defaults"))
	_check(menu.setup.settings.rounds == 3, "Defaults puts all as it was")


## The tank of the player is turned over to a computer and taken back, and a computer becomes another kind.
func _reassign() -> void:
	var player: Player = main.player
	await _my_turn()
	await _key(KEY_ESCAPE)
	await _click(_button("Reassign players"))
	var opponent: String = player.tanks[1].name
	_check(main.paused and _button("Reassign").disabled, "nothing is chosen yet")
	await _click(_button("more You"))
	await _click(_button("more You"))
	await _click(_button("more " + opponent))
	await _picture("reassign")
	await _key(KEY_ESCAPE)
	_check(not player._given() and not main.paused, "Escape leaves everyone as they were")
	await _key(KEY_ESCAPE)
	await _click(_button("Reassign players"))
	_check(_button("less You").disabled, "and what was chosen is forgotten")
	await _click(_button("more You"))
	await _click(_button("Reassign"))
	await _until(func(): return player._given() and main.field.names[0] == "Moron 2", "a computer has the tank", 2)
	_check(not player.can_use() and not player.is_open() and not main.paused, "the player does nothing with it")
	await _until(func(): return main.field.shots.values().any(func(shot): return int(shot.owner) == 0), "the computer fires with it", 8)
	await _picture("given")
	await _key(KEY_ESCAPE)
	await _click(_button("Reassign players"))
	await _click(_button("less Moron 2"))
	await _click(_button("Reassign"))
	await _until(func(): return not player._given() and main.field.names[0] == "You", "the player has it back", 2)
	await _my_turn()
	_check(player.can_use(), "and plays it again")


## The field is shown flat and with depth in the middle of a round: it is the same field, and is played in the same way.
func _change_look() -> void:
	await _until(func(): return main.field.is_quiet(), "nothing moves", 10)
	var deep: bool = main.field is DepthField
	for i in 2:
		var dug: Array = main.field.terrain.columns.duplicate(true)
		var tanks: Array = main.field.tanks.duplicate(true)
		var sounds: Node = main.field.sounds
		await _key(KEY_F2)
		await _until(func(): return main.field is DepthField != deep, "F2 changes the look", 3)
		deep = not deep
		_check(main.field.terrain.columns == dug, "the dirt is the same")
		_check(main.field.tanks == tanks and main.player.field == main.field, "the tanks are the same")
		_check(main.field.sounds == sounds and sounds.is_inside_tree(), "the sounds go on")


## The pages of the settings, and a round of teams in each of the other ways to take turns.
func _turns() -> void:
	main.menu.open("solo")
	await _wait(0.1)
	var menu: Menu = main.menu
	for at in menu.pages.size():
		var changed_all := true
		for row in menu.pages[at].rows:
			var of: Dictionary = menu.setup.settings if row.has("setting") else menu.setup.computers
			var key: String = row.get("setting", row.get("computers", ""))
			var before = of[key]
			var step := _button_or_null("more " + row.name)
			if step == null or step.disabled:
				step = _button_or_null("less " + row.name)
			# What the others make useless is not shown
			if step == null:
				_check(row.has("only"), "%s can be changed" % row.name)
				continue
			step.pressed.emit()
			await _wait(0.03)
			changed_all = changed_all and of[key] != before
			_check(_button_or_null("more " + row.name) != null, "%s is still there" % row.name)
			of[key] = before
			menu.make()
			await _wait(0.03)
		_check(changed_all, "the settings of %s change" % menu.pages[at].name)
		await _picture("settings-%d" % at)
		if at % 2 == 0:
			await _key(KEY_TAB)
		else:
			await _pad(JOY_BUTTON_RIGHT_SHOULDER)
		await _wait(0.05)
	_check(menu.shown == 0, "the pages go around")
	menu.setup.settings.merge({"teams": "standard", "turns": "synchronous", "rounds": 1, "maxPlayers": 4}, true)
	menu.setup.computers.fastComputers = true
	menu.setup.more = {"seed": 11}
	menu.make()
	await _wait(0.1)
	await _picture("teams")
	await _click(_button("team 1"))
	_check(menu.uneven() != "" and _button("start").disabled, "uneven teams cannot start")
	await _click(_button("team 1"))
	_button("start").grab_focus()
	await _key(KEY_ENTER)

	await _until(func(): return main.player.can_use(), "everyone sets a shot", 5)
	await _picture("synchronous")
	_check(main.field.teams == {0: 0, 1: 1, 2: 0, 3: 1}, "the field knows the teams")
	await _key(KEY_SPACE)
	await _until(func(): return main.player.waiting() == "Ready" or main.room.volley == null, "the shot is set", 2)
	await _until(func(): return main.field.shots.size() > 1, "the shots go off together", 10)
	await _picture("volley")
	await _kill_all()
	await _until(func(): return main.room.phase == "finished", "the game is over", 20)
	await _wait(0.3)
	await _picture("team-won")
	await _click(_button("Change settings"))
	_check(menu.visible and menu.setup.settings.teams == "standard", "the settings are as they were")
	menu.know(menu.hello)
	_check(menu.setup.settings.teams == "standard" and menu.setup.computers.fastComputers, "the last game is remembered")
	Settings.last.settings.walls = "glass"
	menu.know(menu.hello)
	_check(menu.setup.settings.walls == "none" and menu.setup.settings.turns == "synchronous", "but not what is no choice")

	menu.setup.settings.turns = "live"
	menu.make()
	await _wait(0.1)
	_button("start").grab_focus()
	await _key(KEY_ENTER)
	await _until(func(): return main.player.can_use(), "the live round begins", 5)
	await _key(KEY_SPACE)
	await _until(func(): return main.player.waiting() == "Reloading…", "the tank reloads after a shot", 3)
	await _paused("the reload", func(): return main.player.waiting())
	await _picture("live")
	await _until(func(): return main.player.waiting() == "" or main.player.energy <= 0, "and can fire again", 15)
	if main.player.energy > 0:
		main.player.wanted.emit({"type": "retreat"})
	await _until(func(): return Engine.time_scale == 4.0 or not main.result.is_empty(), "the computers go on faster", 5)
	await _key(KEY_ESCAPE)
	_check(main.field.labels.visible, "the names are over the field")
	await _click(_button("Leave the game"))
	await _click(_button("Leave"))
	_check(menu.visible and Engine.time_scale == 1.0, "the game is left at the usual pace")
	_check(not main.field.labels.visible and not main.field.fires.front.is_visible_in_tree(), "and not over the menu")
	await _kept_wrong()
	await _rules_stop()


## What was kept can be anything: the file may be broken, or of another version.
func _kept_wrong() -> void:
	var menu: Menu = main.menu
	for wrong in [{"settings": 5, "computers": 4, "kinds": "x", "teams": {}, "tank": 7, "preset": []},
		{"settings": {"rounds": "many", "maxPlayers": 99, "walls": 3}, "kinds": [7, "ghost"], "teams": [9, "a"], "tank": "ufo"}]:
		Settings.last = wrong
		menu.know(menu.hello)
		_check(menu.setups.solo == menu._usual("solo"), "a broken setup is as at first")
	Settings.last = {}
	menu.open("solo")
	menu.turn_to(2)
	menu.open("hotseat")
	_check(menu.shown == 0, "the page of the settings is not that of another way to play")
	menu.open("solo")
	_check(menu.shown == 2, "but it is remembered")
	menu.turn_to(0)


## The program of the rules is ended in the middle of a round, as if it had crashed.
func _rules_stop() -> void:
	var menu: Menu = main.menu
	menu.setup.settings.merge({"cash": 0, "rounds": 1, "maxPlayers": 2}, true)
	for time in 2:
		menu.open("solo")
		await _wait(0.1)
		await _click(_button("start"))
		await _until(func(): return main.room.get("phase") == "playing", "a round begins%s" % (" with new rules" if time > 0 else ""), 8)
		_check(menu.problem == "", "with nothing wrong")
		if time == 0:
			OS.kill(main.rules.process)
			await _until(func(): return menu.visible and main.greeted, "the rules are started again", 8)
			_check(menu.page == "home" and menu.problem.begins_with("The rules of the game stopped") and not _button("Single player").disabled, "it is told, and a new game can be started")
	main.restarts = main.RESTARTS
	OS.kill(main.rules.process)
	await _until(func(): return menu.broken and menu.visible, "they are not started without an end", 5)
	await _wait(0.1)
	_check(_button("Single player").disabled, "without rules nothing can be started")
	await _click(_button("Try again"))
	await _until(func(): return main.greeted, "but the player can", 8)
	_check(not _button("Single player").disabled and menu.problem == "", "and plays on")


## Another player of an online game, by the messages alone. It fires when it can.
class Other:
	var link := Online.new()
	var room := {}
	var id := -1
	var code := ""
	var rooms = null
	var said := ""
	var fires := true

	func _init(server: String) -> void:
		link.server = server
		link.keep(true)

	func act(delta: float) -> void:
		for message in link.poll(delta):
			match message.type:
				"joined":
					id = int(message.id)
				"token":
					code = message.token
				"rooms":
					rooms = message.rooms
				"say":
					said = message.text
				"room":
					room = message.state
					if room.phase == "shop" and not room.shop.ready.has(float(id)):
						link.send({"type": "ready"})
					if room.phase == "playing" and room.turn != null and int(room.turn.player) == id and room.turn.time > 0 and fires:
						link.send({"type": "fire"})


## Online games on a server of its own: created, joined, lost and found again, played to the end, and left.
func _online() -> void:
	var other := Other.new(main.link.server)
	var acting := func(): other.act(root.get_process_delta_time())
	process_frame.connect(acting)
	var menu: Menu = main.menu
	await _click(_button("Online games"))
	await _until(func(): return menu.connected and menu.games != null and other.link.connected, "the server answers", 5)
	await _picture("online-empty")
	var written: LineEdit = menu.list.find_child("name", true, false)
	written.text = "Jo"
	written.text_changed.emit("Jo")
	var typed: LineEdit = menu.list.find_child("code", true, false)
	typed.grab_focus()
	typed.text = "zzz zzz"
	typed.text_changed.emit("zzz zzz")
	await _key(KEY_ENTER)
	await _until(func(): return menu.telling.text.begins_with("There is no game"), "a wrong code is told", 3)
	menu.show_games([])
	_check(typed.text == "zzz zzz" and typed.has_focus(), "what is written stays when the list comes")

	await _click(_button("create"))
	await _wait(0.1)
	await _click(_button("more Who can join"))
	_check(menu.setup.public, "anyone can join")
	menu.setup.settings.merge({"rounds": 1, "cash": 10000, "maxPlayers": 4, "teams": "standard", "maxWind": 0}, true)
	menu.connected = false
	menu.make()
	_check(menu.telling.text == "Connecting to the server…" and _button("start").disabled, "a page without the server tells so")
	menu.connected = true
	menu.make()
	await _wait(0.1)
	await _picture("online-new")
	var start := _button("start")
	start.pressed.emit()
	_check(start.disabled, "a game is asked for once")
	start.pressed.emit()
	await _until(func(): return menu.page == "lobby" and menu.room_code.length() == 6, "the lobby is open", 5)
	await _wait(0.3)
	_check(_button("start").disabled, "a game of one does not start")
	other.link.send({"type": "list"})
	await _until(func(): return other.rooms != null and other.rooms.size() == 1 and other.rooms[0].host == "Jo", "the others see the game", 3)
	other.link.send({"type": "join", "token": menu.room_code, "name": "Kim", "tank": "car"})
	await _until(func(): return menu.room.players.size() == 2 and not _button("start").disabled, "another joins", 3)
	await _picture("lobby")
	await _click(_button("mute 1"))
	await _until(func(): return menu.room.players[1].name == "Player 2", "the host mutes", 3)
	await _click(_button("mute 1"))
	await _until(func(): return menu.room.players[1].name == "Kim", "and unmutes", 3)
	await _click(_button("start"))

	var player: Player = main.player
	await _until(func(): return player.shop.visible and not menu.visible, "the shop is open", 5)
	await _click(_button("buy missile"))
	await _until(func(): return player.count("missile") == 5, "the server sells Missiles", 3)
	await _click(player.shop.done)
	await _until(func(): return main.room.phase == "playing", "the round begins", 5)
	await _my_turn()
	await _click(player.parts.say)
	var saying: LineEdit = player.sheet_list.find_child("saying", true, false)
	_check(saying != null and saying.has_focus(), "there is a field to say something in")
	saying.text = "Hello"
	await _key(KEY_ENTER)
	await _until(func(): return other.said == "Hello" and not player.is_open(), "the others see it", 3)
	await _key(KEY_ESCAPE)
	_check(not main.paused and Engine.time_scale == 1.0, "nobody pauses the game of the others")
	await _picture("online-menu")
	await _key(KEY_ESCAPE)
	await _picture("online-round")
	main.link.socket.close(-1)
	await _until(func(): return player.offline and not player.can_use(), "the connection is lost", 3)
	await _picture("online-lost")
	await _until(func(): return not player.offline and main.link.connected, "it is found again", 5)
	await _my_turn()
	_check(player.count("missile") == 5, "with everything the player had")
	await _key(KEY_SPACE)
	await _until(func(): return not main.field.shots.is_empty(), "the shot is fired", 4)
	await _kill_all()
	await _until(func(): return main.room.phase == "finished", "the game is over", 25)
	await _wait(0.3)
	await _picture("online-finished")
	await _click(_button("Play again"))
	await _until(func(): return main.room.phase == "shop" and main.room.round == 0 and player.shop.visible, "the next game begins in the same room", 5)
	await _key(KEY_ESCAPE)
	_check(_button_or_null("Reassign players") == null, "nobody turns over the tanks of others")
	await _click(_button("Mute players"))
	await _wait(0.2)
	_check(player.sheet_kind == "mute", "the players can be muted in the shop too")
	await _key(KEY_ESCAPE)
	await _key(KEY_ESCAPE)
	await _click(_button("Leave the game"))
	await _click(_button("Leave"))
	_check(menu.visible and menu.page == "online" and not main.online and menu.seat.is_empty(), "the game is left for the online games")

	# As one who joins the game of another
	other.link.send({"type": "leave"})
	other.room = {}
	other.fires = false
	await _wait(0.2)
	other.link.send({"type": "create", "mode": "online", "name": "Kim", "public": true, "tank": "tank",
		"settings": menu.hello.online.merged({"rounds": 1, "turns": "live", "maxPlayers": 3}, true)})
	await _until(func(): return menu.games != null and menu.games.size() == 1, "the list tells of a new game", 8)
	await _picture("online-list")
	await _click(_button("join " + menu.games[0].token))
	await _until(func(): return menu.page == "lobby" and menu.room.players.size() == 2, "a click joins it", 4)
	_check(_button("start").disabled, "only the host starts it")
	await _picture("lobby-guest")
	await _click(_button("mute 0"))
	_check(menu.room.players[0].name == "Player 1" and other.room.players[0].name == "Kim", "a guest mutes on this computer alone")
	other.link.send({"type": "start"})
	await _until(func(): return main.room.phase == "playing" and player.can_use(), "the live round begins", 5)
	_check(main.field.names[0] == "Player 1", "the name is hidden on the field too")
	other.link.send({"type": "leave"})
	await _until(func(): return main.room.phase == "finished", "it ends when nobody else is left", 25)
	await _wait(0.3)
	await _picture("online-won")
	await _click(_button("Leave the game"))
	_check(menu.page == "online" and main.room.is_empty(), "and is left")
	process_frame.disconnect(acting)
	await _watch(other)


## A game of two others is watched with its code: from its lobby to the next game of the room, over a lost connection.
func _watch(host: Other) -> void:
	var menu: Menu = main.menu
	var player: Player = main.player
	var guest := Other.new(main.link.server)
	process_frame.connect(func(): host.act(root.get_process_delta_time()); guest.act(root.get_process_delta_time()))
	host.room = {}
	host.code = ""
	host.fires = true
	host.link.send({"type": "create", "mode": "online", "name": "Kim", "public": false, "tank": "tank",
		"settings": menu.hello.online.merged({"rounds": 1, "cash": 10000, "maxPlayers": 3}, true)})
	await _until(func(): return host.code != "" and guest.link.connected and menu.connected, "a private game is made", 5)
	var typed: LineEdit = menu.list.find_child("code", true, false)
	typed.text = host.code
	typed.text_changed.emit(host.code)
	await _click(_button("watch"))
	await _until(func(): return main.watched == host.code and main.room.get("phase") == "lobby", "its lobby is watched", 3)
	_check(not menu.visible and main.board.visible and int(main.room.spectators) == 1, "with the code for the players")
	await _wait(0.2)
	await _picture("watch-lobby")
	guest.link.send({"type": "join", "token": host.code, "name": "Lee"})
	await _until(func(): return main.room.players.size() == 2, "another joins it", 3)
	host.link.send({"type": "start"})
	await _until(func(): return main.room.phase == "playing" and main.field.visible, "the round is seen", 8)
	_check(not player.can_use() and not player.shop.visible and player.parts.menu.is_visible_in_tree(), "there is nothing to play with")
	for each in [KEY_SPACE, KEY_LEFT, KEY_TAB, KEY_I, KEY_R]:
		await _key(each)
	await _pad(JOY_BUTTON_A)
	_check(not player.is_open(), "the keys of a player do nothing")
	await _until(func(): return not main.field.shots.is_empty(), "a shot is seen", 8)
	await _picture("watch-round")
	main.link.socket.close(-1)
	await _until(func(): return player.offline, "the connection is lost", 3)
	await _until(func(): return not player.offline and int(main.room.get("spectators", 0)) == 1, "and the game is watched again", 6)
	await _pad(JOY_BUTTON_START)
	_check(player.sheet_kind == "menu" and _button_or_null("Mass kill") == null and not main.paused, "the menu has nothing of the game")
	await _picture("watch-menu")
	await _key(KEY_ESCAPE)
	host.link.send({"type": "massKill"})
	await _until(func(): return main.room.phase == "finished", "the end is seen", 25)
	await _wait(0.3)
	await _picture("watch-finished")
	host.link.send({"type": "lobby"})
	await _until(func(): return main.room.phase == "lobby", "the room is followed into its next game", 3)
	await _click(player.parts.menu)
	await _click(_button("Stop watching"))
	_check(menu.visible and menu.page == "online" and main.watched == "" and main.room.is_empty(), "watching ends in the online games")
	await _until(func(): return int(host.room.get("spectators", 0)) == 0, "and the players are told", 3)
	await _until(func(): return menu.connected, "the page is there", 3)
	await _click(_button("watch"))
	await _until(func(): return main.watched != "", "it is watched again", 3)
	guest.link.send({"type": "leave"})
	host.link.send({"type": "leave"})
	await _until(func(): return main.watched == "" and menu.visible, "a game that ends sends its watchers back", 8)
	_check(menu.telling.text == "That game has ended.", "and tells why")
	await _hotseat(host, guest)


## A hotseat game with this as its screen: two join as phones do, and one of them is taken out and joins again.
func _hotseat(one: Other, two: Other) -> void:
	var menu: Menu = main.menu
	for each in [one, two]:
		each.room = {}
	await _key(KEY_ESCAPE)
	await _click(_button("Hotseat game"))
	await _until(func(): return menu.connected and not _button("start").disabled, "a hotseat game can be opened", 6)
	_check(_button_or_null("less Your tank") == null, "nobody chooses a tank here")
	menu.setup.settings.merge({"rounds": 1, "cash": 0, "maxWind": 0, "maxPlayers": 4}, true)
	await _picture("hotseat-setup")
	await _click(_button("start"))
	await _until(func(): return main.code.length() == 6 and main.room.get("settings", {}).get("rounds") == 1, "the room has the chosen settings", 4)
	await _wait(0.2)
	_check(not menu.visible and _button("Start the game").disabled, "the game waits for its players")
	one.link.send({"type": "join", "token": main.code, "name": "Kim"})
	two.link.send({"type": "join", "token": main.code, "name": "Lee"})
	await _until(func(): return main.room.players.size() == 2, "two phones join", 3)
	await _wait(0.1)
	await _picture("hotseat-lobby")
	await _click(_button("remove 1"))
	await _until(func(): return main.room.players.size() == 1, "one of them is taken out", 3)
	two.link.send({"type": "join", "token": main.code, "name": "Lee"})
	await _until(func(): return main.room.players.size() == 2, "and joins again", 3)
	await _wait(0.1)
	_check(_focus() == "Start the game", "the game can be started at once")
	await _pad(JOY_BUTTON_A)
	await _until(func(): return main.room.phase == "playing" and main.field.visible, "A starts the game", 5)
	await _until(func(): return not main.field.shots.is_empty(), "a phone fires", 8)
	await _picture("hotseat-round")
	main.link.socket.close(-1)
	await _until(func(): return main.player.offline, "the connection is lost", 3)
	await _until(func(): return not main.player.offline and main.room.phase == "playing", "and it is the screen again", 6)
	# The program is closed and started again
	main.free()
	main = load("res://main.tscn").instantiate()
	root.add_child(main)
	menu = main.menu
	await _until(func(): return not menu.hello.is_empty(), "the rules have started again", 10)
	await _click(_button("Hotseat game"))
	await _until(func(): return menu.connected and not _button("return").disabled, "the game can be returned to", 6)
	await _wait(0.1)
	await _picture("hotseat-return")
	await _click(_button("return"))
	await _until(func(): return main.room.get("phase") == "playing" and main.field.visible and main.code.length() == 6, "and is where it was", 5)
	_check(main.room.players.size() == 2 and main.room.settings.rounds == 1, "with its players and its settings")
	await _key(KEY_ESCAPE)
	_check(_button_or_null("Stop watching") == null and not main.paused, "the menu is that of the host")
	await _click(_button("Mass kill"))
	await _click(_button("Kill them all"))
	await _until(func(): return main.room.phase == "finished", "the game is over", 25)
	await _wait(0.3)
	await _picture("hotseat-finished")
	await _click(_button("New game"))
	await _until(func(): return main.room.phase == "lobby", "a new game begins in its lobby", 4)
	await _key(KEY_ESCAPE)
	await _click(_button("end"))
	await _click(_button("End it"))
	_check(menu.visible and menu.page == "home" and main.hosting.is_empty() and main.room.is_empty(), "the game is ended")
	main._keep_hosting({"room": "gone", "hostKey": "none"})

	# A server that was started again knows nothing of the game
	await _click(_button("Hotseat game"))
	await _until(func(): return menu.connected and not _button("start").disabled, "another can be opened", 6)
	await _click(_button("return"))
	await _until(func(): return menu.host_seat.is_empty(), "one that is gone cannot be returned to", 3)
	await _wait(0.1)
	_check(menu.telling.text == "That game has ended." and _button_or_null("return") == null, "and it is told")
	await _click(_button("start"))
	await _until(func(): return not main.hosting.is_empty() and main.code.length() == 6, "and is", 4)
	main._refused({"type": "error", "code": "no-room", "re": "rejoin"})
	await _until(func(): return menu.page == "hotseat" and not menu.connected, "a game that is gone goes back to its settings", 3)
	await _until(func(): return menu.connected, "with the server there again", 6)
	await _wait(0.1)
	_check(menu.telling.text == "This game has ended." and not _button("start").disabled, "and it is still told why")


## A whole game: the shop, the inventory, the results and what comes after them.
func _game() -> void:
	main.menu.setup.more = {"seed": 11}
	main.menu.setup.settings.merge({"cash": 25000, "rounds": 2, "maxPlayers": 4}, true)
	main.menu.open("solo")
	await process_frame
	await _key(KEY_ENTER)
	# With cash the shop is open before the first round
	await _until(func(): return main.player.shop.visible, "the shop is open", 5)
	await _wait(0.2)
	await _click(_button("buy missile"))
	await _until(func(): return main.player.count("missile") == 5, "a click buys Missiles", 2)
	_check(main.player.backdrop.visible and not main.player.backdrop.film.paused and main.menu.backdrop.film.paused, "the battle goes on behind the shop too")
	Settings.values.quality = "low"
	await _until(func(): return main.player.backdrop.film.paused, "and stands still when the graphics are made low there", 1)
	Settings.values.quality = "auto"
	await _until(func(): return not main.player.backdrop.film.paused, "and goes on again after that", 1)
	await _picture("shop")
	await _paused("the clock of the shop", func(): return main._seconds())
	var shop: Shop = main.player.shop
	_check(shop.pages.all(func(each): return each.rows.all(func(item): return Arsenal.items.has(item.id) and Arsenal.icon(item.id) != null)),
		"everything that is sold has an icon and a text")
	await _click(_button("about missile"))
	_check(shop.told_of == "missile" and shop.about.is_visible_in_tree() and not shop.done.is_visible_in_tree(), "the name tells what a weapon does")
	await _picture("about")
	_check(Demo.shown == null, "the scene waits for its button in the shop")
	await _click(_button("scene"))
	await _scene("missile")
	await _picture("shop-scene")
	await _key(KEY_PAUSE)
	await _wait(0.2)
	_check(main.paused and Demo.shown == null, "the scene stops with the game")
	await _key(KEY_ESCAPE)
	await _until(func(): return Demo.shown != null, "and plays again after it", 2)
	await _key(KEY_DOWN)
	_check(_focus() in ["back to the shop", "scene"], "the text is scrolled, and the button keeps the focus")
	await _pad(JOY_BUTTON_RIGHT_SHOULDER)
	_check(shop.told_of == "baby-nuke" and shop.page == 0, "RB tells of the next one")
	await _pad(JOY_BUTTON_B)
	_check(shop.told_of == "" and _focus() == "about baby-nuke" and not main.player.is_open(), "B goes back to the shop")
	await _pad(JOY_BUTTON_RIGHT_SHOULDER)
	_check(main.player.shop.page == 1, "RB turns the page of the shop")
	_button("buy contact-trigger").grab_focus()
	await _pad(JOY_BUTTON_A)
	await _until(func(): return main.player.count("contact-trigger") == 25, "A buys Contact Triggers", 2)
	_check(_focus() == "buy contact-trigger", "the focus stays where it was")
	_button("buy horz-guidance").grab_focus()
	await _key(KEY_ENTER)
	await _until(func(): return main.player.count("horz-guidance") == 5, "a guidance system is bought", 2)
	await _click(main.player.shop.done)
	await _until(func(): return main.room.phase == "playing", "the round begins", 5)
	await _wait(0.3)
	await _key(KEY_TAB)
	_check(main.player.weapons.selected == "missile", "Tab chooses the next weapon")
	await _click(main.player.parts.weapon)
	await _picture("weapons")
	await _click(_button("baby-missile"))
	_check(main.player.weapons.selected == "baby-missile" and not main.player.is_open(), "a click chooses a weapon")
	await _pad(JOY_BUTTON_A)
	_check(main.player.sheet_kind == "inventory", "A opens the inventory")
	await _click(_button("contact-trigger"))
	_check(main.player.contact, "the Contact Trigger is armed")
	await _picture("inventory")
	await _pad(JOY_BUTTON_B)
	await _key(KEY_G)
	_check(main.player.guidance == "horz-guidance" and main.player.target == null, "G chooses the guidance")
	await _mouse(Vector2(900, 400))
	_check(main.player.target != null, "a click chooses its target")
	await _my_turn()
	await _key(KEY_ENTER)
	await _until(func(): return main.player.count("horz-guidance") == 4, "the shot uses it", 3)
	_check(main.player.count("contact-trigger") == 24 and main.player.guidance == "", "and the Contact Trigger")
	await _until(func(): return main.field.shots.is_empty() and main.field.is_quiet(), "the shot is over", 15)
	await _kill_all()
	await _until(func(): return main.board.visible, "the result of the round is shown", 15)
	await _picture("result")
	await _until(func(): return main.player.shop.visible, "the shop is open again", 20)
	_check(_focus_is(main.player.shop.done), "Ready has the focus")
	await _key(KEY_ENTER)
	await _until(func(): return main.room.phase == "playing", "the last round begins", 5)
	await _kill_all()
	await _until(func(): return main.room.phase == "finished", "the game is over", 20)
	await _wait(0.3)
	await _picture("finished")
	_check(_focus() != "" and main.board.visible, "Play again has the focus")
	await _pad(JOY_BUTTON_A)
	await _until(func(): return main.room.phase in ["shop", "playing"] and main.room.round <= 1, "Play again starts a new game", 5)
	await _key(KEY_ESCAPE)
	await _click(_button("Leave the game"))
	_check(_focus() == "Stay", "leaving is asked first")
	await _click(_button("Leave"))
	_check(main.menu.visible and main.room.is_empty(), "the game is left for the menu")


## The game stands still while its menu is open, and goes on after it.
func _paused(what: String, seen: Callable) -> void:
	await _key(KEY_PAUSE)
	_check(main.paused and main.player.sheet_kind == "menu" and _focus() == "Continue", "the Pause key opens the menu")
	# What was on its way when the game was paused
	await _wait(0.2)
	var before = seen.call()
	before = before.duplicate(true) if before is Array else before
	await _picture("paused-1")
	await _wait(1.5)
	await _picture("paused-2")
	_check(seen.call() == before, "%s stands still" % what)
	await _key(KEY_ESCAPE)
	_check(not main.paused and Engine.time_scale > 0.0 and not main.player.is_open(), "Escape lets the game go on")
	await _until(func(): return seen.call() != before, "%s goes on" % what, 12)


func _kill_all() -> void:
	await _wait(0.3)
	main.player.tell("A notice that is as long as the longest: Walls: wraparound")
	await process_frame
	await process_frame
	var notice: Rect2 = main.player.notice.get_global_rect()
	_check(notice.position.y >= main.player.bar.get_global_rect().end.y and notice.end.y < 110 and notice.position.x > main.status.get_global_rect().position.x + main.status.get_minimum_size().x,
		"a notice is between the bar and the field, beside the round and the wind")
	await _key(KEY_F1)
	await _picture("system")
	await _click(_button("Mass kill"))
	await _click(_button("Kill them all"))


func _check(right: bool, what: String) -> void:
	checked += 1
	if not right:
		failed += 1
		printerr("Not so: ", what)


func _until(done: Callable, what: String, seconds: float) -> void:
	var end := Time.get_ticks_msec() + seconds * 1000.0
	while not done.call() and Time.get_ticks_msec() < end:
		await process_frame
	_check(done.call(), what)
	# What comes after it would only wait too
	if not done.call():
		_finish()
		await _wait(5.0)


## Whether the menu has this text.
func _tells(text: String) -> bool:
	return main.menu.find_children("*", "Label", true, false).any(func(each): return each.text == text and text != "" and not each.is_queued_for_deletion())


func _wait(seconds: float) -> void:
	# Also while the game is paused
	await create_timer(seconds, true, false, true).timeout


func _is_gold(id: String) -> bool:
	return _button(id).has_theme_color_override("font_color")


func _my_turn() -> void:
	await _until(func(): return main.player.can_use() or main.player.energy <= 0 or not main.result.is_empty(), "the turn comes", 25)


func _on_screen(control: Control) -> bool:
	return Rect2(0, 0, 1280, 720).encloses(control.get_global_transform_with_canvas() * Rect2(Vector2.ZERO, control.size))


func _button_or_null(id: String) -> Button:
	for each in main.find_children("*", "Button", true, false):
		if each.name == id.validate_node_name() and each.is_visible_in_tree():
			return each
	return null


func _button(id: String) -> Button:
	var found := _button_or_null(id)
	if found != null:
		return found
	printerr("There is no button ", id)
	failed += 1
	return Button.new()


func _focus() -> String:
	var focused := root.gui_get_focus_owner()
	return "" if focused == null else String(focused.name)


func _focus_is(control: Control) -> bool:
	return root.gui_get_focus_owner() == control


func _send(event: InputEvent) -> void:
	Input.parse_input_event(event)
	await process_frame
	await process_frame


func _key(code: Key) -> void:
	for down in [true, false]:
		var event := InputEventKey.new()
		event.keycode = code
		event.pressed = down
		await _send(event)


func _pad(button: JoyButton) -> void:
	for down in [true, false]:
		var event := InputEventJoypadButton.new()
		event.button_index = button
		event.pressed = down
		event.pressure = 1.0 if down else 0.0
		await _send(event)


func _axis(axis: JoyAxis, far: float, seconds: float) -> void:
	for value in [far, 0.0]:
		var event := InputEventJoypadMotion.new()
		event.axis = axis
		event.axis_value = value
		await _send(event)
		if value != 0.0:
			await _wait(seconds)


func _click(control: Control) -> void:
	await _mouse(control.get_global_transform_with_canvas() * (control.size / 2.0))


## A press of a button of the mouse at a place of the picture of 1280 by 720.
func _mouse(at: Vector2, button := MOUSE_BUTTON_LEFT) -> void:
	var place := root.get_final_transform() * at
	var move := InputEventMouseMotion.new()
	move.position = place
	await _send(move)
	for down in [true, false]:
		var event := InputEventMouseButton.new()
		event.button_index = button
		event.pressed = down
		event.position = place
		await _send(event)


func _picture(name: String) -> void:
	if pictures == "":
		return
	await _wait(0.15)
	await RenderingServer.frame_post_draw
	Look.seen(root).save_png(pictures.path_join(name + ".png"))
