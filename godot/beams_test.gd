extends SceneTree
## Checks where a beam goes through the dirt and the tanks and how it burns out, as client/components/laserBeam.test.ts does
## in the web game. Run with: godot --headless --path godot --script beams_test.gd

var checked := 0
var failed := 0


func _initialize() -> void:
	_run.call_deferred()


func _check(right: bool, what: String) -> void:
	checked += 1
	if not right:
		failed += 1
	print("passed  " if right else "FAILED  ", what)


func _run() -> void:
	var terrain := Terrain.new()
	terrain.height = 720
	for x in 1280:
		terrain.columns.append(PackedInt32Array([300, 720] if x >= 400 and x < 600 else [600, 720]))
	var from := Vector2(100, 500)
	_check(is_equal_approx(Beams.length_in(from, Vector2(3000, 500), Vector2(1280, 720)), 1204.0), "a beam ends a little past the edge of the field")
	var parts := Beams.crossings(from, Vector2(3000, 500), terrain, 1204.0)
	_check(parts.size() == 1 and absf(parts[0].x - 300) <= 2.0 and absf(parts[0].y - 500) <= 2.0, "it goes through a hill once")
	_check(Beams.crossings(from, Vector2(100, 0), terrain, 500.0).is_empty(), "up in the air it goes through no dirt")

	var start := Beams.laser_at(0.0)
	var burns := Beams.laser_at(0.15)
	_check(start.x == 0.0 and burns.x == 1.0 and burns.y >= 1.0 and burns.z == 1.0, "it shoots out and burns")
	_check(Beams.laser_at(0.4).y < 0.2 and Beams.laser_at(Beams.LASER_TIME).z == 0.0, "it thins and goes out")
	_check(Beams.heat_at(0.2, Beams.LASER_TIME) > 0.9 and Beams.heat_at(0.8, Beams.LASER_TIME) > 0.05, "the dirt is still hot after it")
	_check(Beams.heat_at(Beams.LASER_TIME + Beams.GLOWS, Beams.LASER_TIME) == 0.0, "and cools")

	var field := Field.new()
	field.dirt_shader = load("res://shaders/dirt.gdshader")
	field.sounds.silent = true
	root.add_child(field)
	var tank := {"energy": 100, "angle": 0, "width": 28.0, "shield": 0, "shieldMax": 0}
	var tanks := [[0, 100, 506], [1, 800, 506], [2, 900, 400]].map(func(each): return tank.merged({"id": each[0], "x": each[1], "y": each[2]}))
	field.start({"width": 1280, "height": 720, "terrain": terrain.columns.map(func(each): return Array(each)), "tanks": tanks, "wind": 0, "scenery": {"sky": "plain", "seed": 3}})
	field.beam(from + Vector2(18, 0), Vector2(3000, 500), "laser")
	var beam: Dictionary = field.beams.beams[0]
	_check(beam.tanks.size() == 1 and absf(beam.tanks[0].at.x - 800) < 1.0, "it strikes the tank on its way, and not the one that fired it")
	field.beam(Vector2(500, -40), Vector2(500, 720), "death-beam")
	field.beam(Vector2(700, 0), Vector2(700, 600), "lightning")
	_check(field.beams.get_child_count() == 2, "a Laser and the beam of a destroyed tank have a pane, and lightning has none")
	for i in 80:
		field.beams._process(0.05)
	await process_frame
	_check(field.beams.beams.is_empty() and field.beams.get_child_count() == 0, "they are gone when the dirt has cooled")
	field.beam(from, Vector2(3000, 500), "laser")
	field.beams.clear()
	await process_frame
	_check(field.beams.beams.is_empty() and field.beams.get_child_count() == 0, "and as a new round begins")
	print("%d checked, %d failed" % [checked, failed])
	quit(1 if failed > 0 else 0)
