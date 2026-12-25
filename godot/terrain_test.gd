extends SceneTree
## Makes the changes of shared/sim/fixtures/terrain.json and compares the dirt with what shared/sim/terrain.ts made of
## it. Run with: godot --headless --path godot --script terrain_test.gd

const TerrainScript := preload("res://terrain.gd")


func _init() -> void:
	var path := ProjectSettings.globalize_path("res://").path_join("../shared/sim/fixtures/terrain.json")
	var fixtures = JSON.parse_string(FileAccess.get_file_as_string(path))
	if fixtures == null:
		printerr("The fixtures were not read from ", path)
		quit(1)
		return
	var checked := 0
	var failed := 0
	for each in fixtures.cases:
		var terrain = TerrainScript.from_json(each.start, [], int(fixtures.height), each.ceiling)
		for i in each.steps.size():
			var step: Dictionary = each.steps[i]
			terrain.apply(step.op)
			checked += 1
			var wrong := _first_difference(terrain.columns, step.terrain)
			var wrong_burnt := _first_difference(terrain.burnt, step.burnt)
			if wrong >= 0 or wrong_burnt >= 0:
				failed += 1
				printerr("%s, step %d (%s): dirt differs at %d, burnt at %d" % [each.name, i, step.op.op, wrong, wrong_burnt])
				break
	print("%d changes checked, %d cases failed" % [checked, failed])
	quit(1 if failed > 0 or checked == 0 else 0)


## The first column that is not as it should be, or -1.
func _first_difference(columns: Array, expected: Array) -> int:
	if columns.size() != expected.size():
		return 0
	for x in columns.size():
		if columns[x] != PackedInt32Array(expected[x]):
			return x
	return -1
