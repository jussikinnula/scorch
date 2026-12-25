extends SceneTree
## Compares the arcs of funky.gd with those of the web game (client/components/fixtures/funky-arcs.json). Run with:
## godot --headless --path godot --script funky_test.gd

const FunkyScript := preload("res://funky.gd")


func _init() -> void:
	var path := ProjectSettings.globalize_path("res://").path_join("../client/components/fixtures/funky-arcs.json")
	var cases = JSON.parse_string(FileAccess.get_file_as_string(path))
	if cases == null:
		printerr("The arcs were not read from ", path)
		quit(1)
		return
	var failed := 0
	for each in cases:
		var told := PackedVector2Array(each.told.map(func(place): return Vector2(place[0], place[1])))
		var points: PackedVector2Array = FunkyScript.arc(told, each.field)
		var off := 0.0
		if points.size() == int(each.length):
			for i in each.some.size():
				off = maxf(off, points[i * 7].distance_to(Vector2(each.some[i][0], each.some[i][1])))
		else:
			off = INF
		if off > 0.05:
			failed += 1
			printerr("Off by %.2f, %d points and not %d: %s" % [off, points.size(), each.length, each.told])
	print("%d arcs checked, %d failed" % [cases.size(), failed])
	quit(1 if failed > 0 or cases.is_empty() else 0)
