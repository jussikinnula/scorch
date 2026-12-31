extends SceneTree
## Checks that the field is whole in a window of any shape, flat and with depth, and that what is in 3D is at the same
## places of it as what is drawn over it and clicked at. Run with:
## godot --headless --path godot --script window_test.gd

const SHAPES := [Vector2i(1280, 720), Vector2i(1280, 800), Vector2i(1024, 768), Vector2i(1720, 720), Vector2i(2560, 720)]

var failed := 0


func _initialize() -> void:
	for made in [Field.new(), DepthField.new()]:
		await _check_field(made)
	print("%d failed" % failed)
	quit(1 if failed > 0 else 0)


func _check_field(field: Field) -> void:
	var kind := "with depth" if field is DepthField else "flat"
	field.dirt_shader = load("res://shaders/dirt.gdshader")
	root.add_child(field)
	await process_frame
	field.sounds.mute(true)
	field.start({"width": 1280, "height": 720, "wind": 0, "terrain": range(1280).map(func(_x): return [500, 720]),
		"tanks": [{"id": 0, "x": 640, "y": 500, "angle": 60, "energy": 100, "shield": 0, "shieldMax": 100}]})
	for shape in SHAPES:
		root.size = shape
		await process_frame
		await process_frame
		var told := "%s in a window of %d x %d" % [kind, shape.x, shape.y]
		var window := root.get_visible_rect()
		var there: Rect2 = field.get_global_transform_with_canvas() * Rect2(Vector2.ZERO, field.size)
		_check(absf(window.size.aspect() - Vector2(shape).aspect()) < 0.01, "the window has no bars, %s" % told)
		_check(window.grow(0.1).encloses(there), "all of the field is seen, %s" % told)
		_check(absf(there.end.y - window.end.y) < 0.1, "it is as low as it goes, %s" % told)
		_check(absf(there.get_center().x - window.get_center().x) < 0.1, "it is in the middle, %s" % told)
		_check(field.point_at(there.position + Vector2(300, 200)).distance_to(Vector2(300, 200)) < 0.1, "a click is where it is seen, %s" % told)
		var land := Rect2(field.dirt.polygon[0], field.dirt.polygon[2] - field.dirt.polygon[0])
		_check(land.encloses(field.seen()), "the land and the sky fill the window, %s" % told)
		if field is DepthField:
			for point in [Vector2.ZERO, Vector2(1280, 720), Vector2(320, 500)]:
				_check(field.camera.unproject_position(field.place(point)).distance_to(there.position + point) < 0.5, "the depth is in its place at %s, %s" % [point, told])
	field.queue_free()
	await process_frame


func _check(right: bool, what: String) -> void:
	if not right:
		failed += 1
		printerr("FAILED: ", what)
