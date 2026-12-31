extends SceneTree
## When a tank is shown through the dirt: when some of it or of its gun is in the ground of the plane of play, and not when
## it stands on it. How that looks is checked by buried_test.gd. Run with:
## godot --headless --path godot --script depth/tanks_test.gd

var failed := 0


func _init() -> void:
	var land := Terrain.new()
	land.height = 720
	for x in 1280:
		# Level ground, and a cliff at 640
		land.columns.append(PackedInt32Array([400 if x < 640 else 300, 720]))
		land.burnt.append(PackedInt32Array())
	for type: String in Tanks.WIDTHS:
		var wide: float = Tanks.WIDTHS[type]
		for angle in [0, 45, 90, 135, 180]:
			_check(not Tanks.is_covered(land, Vector2(300, 400), type, wide, angle), "a %s that stands on the ground is not buried, with its gun at %d" % [type, angle])
		_check(Tanks.is_covered(land, Vector2(639.0 - wide / 2.0, 400), type, wide, 0), "the gun of a %s that points into a cliff is in the dirt" % type)
		_check(not Tanks.is_covered(land, Vector2(639.0 - wide / 2.0, 400), type, wide, 180), "and when it points away from it, it is not")
		_check(not Tanks.is_covered(land, Vector2(5, 400), type, wide, 180), "a %s at the edge of the field is not buried" % type)
	land.apply({"op": "fill", "x": 300, "y": 400, "r": 40})
	_check(Tanks.is_covered(land, Vector2(300, 400), "tank", 28.0, 45), "a tank in a ball of dirt is buried")

	var tank := Tanks.make("tank", 28.0, Color.RED, true, 1.0)
	var shapes := tank.find_children("*", "MeshInstance3D", true, false)
	Tanks.show_through(tank, true, Color.RED)
	_check(shapes.size() > 0 and shapes.all(func(each): return each.material_overlay != null), "all of a tank that is buried is shown through the dirt")
	Tanks.show_through(tank, false, Color.RED)
	_check(shapes.all(func(each): return each.material_overlay == null), "and none of it when it is dug out")
	tank.free()
	print("%d of the checks of the tanks failed" % failed if failed > 0 else "The tanks are shown through the dirt when they should")
	quit(1 if failed > 0 else 0)


func _check(right: bool, what: String) -> void:
	if not right:
		failed += 1
		printerr("Not so: ", what)
