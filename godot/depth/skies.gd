extends SceneTree
## Saves pictures of single player games under each sky, with the field with depth and the flat one at the same moment. Run with:
## godot --path godot --script depth/skies.gd --resolution 1280x720 -- --to=<folder> --skies=plain,storm --seed=3

var main: Node


func _initialize() -> void:
	_run.call_deferred()


func _run() -> void:
	var to := "."
	var skies := PackedStringArray(["plain", "shaded", "sunset", "stars", "storm", "cavern", "black"])
	var seed := 3
	var shots := 2
	for argument in OS.get_cmdline_user_args():
		if argument.begins_with("--to="):
			to = argument.trim_prefix("--to=")
		elif argument.begins_with("--skies="):
			skies = argument.trim_prefix("--skies=").split(",")
		elif argument.begins_with("--seed="):
			seed = int(argument.trim_prefix("--seed="))
	Settings.keep = false
	main = load("res://main.tscn").instantiate()
	root.add_child(main)
	AudioServer.set_bus_mute(0, true)
	while main.menu.hello.is_empty():
		await process_frame
	for sky in skies:
		var chosen: Dictionary = main.menu.setup.duplicate(true)
		chosen.settings.merge({"sky": sky, "maxPlayers": 5, "cash": 0, "rounds": 1}, true)
		chosen.more = {"seed": seed}
		main._start_solo(chosen)
		while main.room.get("phase") != "playing" or main.field.terrain == null:
			await process_frame
		await create_timer(1.0).timeout
		await _both(to, sky + "-1")
		for i in shots:
			while not main.player.can_use() and main.player.energy > 0 and main.result.is_empty():
				await process_frame
			main.player.fire()
			await create_timer(0.3).timeout
			while not main.field.is_quiet():
				await process_frame
		await _both(to, sky + "-2")
		main._leave()
		await create_timer(0.3).timeout
	quit()


func _both(to: String, name: String) -> void:
	while not main.field.is_quiet():
		await process_frame
	for look in ["depth", "flat"]:
		Settings.values.depth = look == "depth"
		for i in 8:
			await process_frame
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png(to.path_join("%s-%s.png" % [name, look]))
	Settings.values.depth = true
	for i in 3:
		await process_frame
