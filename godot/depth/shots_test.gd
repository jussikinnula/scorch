extends SceneTree
## Each weapon has a model in the field with depth, as large as its shape in the flat field and unlike the others. Run with:
## godot --headless --path godot --script depth/shots_test.gd

var failed := 0


func _init() -> void:
	var shapes: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://shapes.json"))
	var weapons: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://weapons.json"))
	var dot := Shots.make("tracer")
	var plain := _told(dot)
	dot.free()
	for weapon in weapons:
		var shot := Shots.make(Shots.name_of(weapon))
		_check(_faces(shot) > 0, "%s has a model" % weapon)
		# The tracers are points of light, and what has no shape does not fly
		_check(shapes.has(weapon) == (_told(shot) != plain), "%s has a shape of its own when it has one in the flat field" % weapon)
		shot.free()
	var seen := {}
	for name in shapes:
		if not shapes[name] is Dictionary:
			continue
		var shape: Dictionary = shapes[name]
		var shot := Shots.make(name)
		var told := _told(shot)
		_check(not seen.has(told), "%s is not the same as %s" % [name, seen.get(told, "")])
		seen[told] = name
		_check(_inside_out(shot) == 0, "%s is seen from outside" % name)
		# From the picture of the flat field: from its point backwards, ahead and to each side
		var place: Array = shape.places[0]
		var back: float = shape.point[0] / shapes.scale - 1.0
		var ahead: float = (place[2] - shape.point[0]) / shapes.scale - 1.0
		var box := _box(shot)
		_check(box.position.x > -back - 0.6 and box.position.x < -back * 0.7, "%s is as long: %.1f of %.1f" % [name, -box.position.x, back])
		_check(box.end.x < ahead + 0.2, "%s does not reach further ahead: %.1f of %.1f" % [name, box.end.x, ahead])
		_check(box.end.y > shape.half * 0.6 and maxf(box.end.y, -box.position.y) < shape.half + 0.6, "%s is as high: %.1f of %.1f" % [name, box.end.y, shape.half])
		shot.free()
	_check(seen.size() > 30, "there are shapes: %d" % seen.size())
	_check(Shots.name_of("funky-bomb", 5) == "part|1" and Shots.name_of("mirv", -1, true) == "mirv|warhead", "bombs and warheads have their own")
	_test_ways()
	# Or the engine tells that they were left
	Shots.made.clear()
	Shots._material = null
	print("%d of the checks of the shots failed" % failed if failed > 0 else "The shots have their shapes")
	quit(1 if failed > 0 else 0)


## The nose goes where the shot flies, and what has an upper side has it up both to the right and to the left.
func _test_ways() -> void:
	var frog := Shots.make("leap-frog")
	for angle in [0.0, -0.5, 0.5, PI, PI - 0.5, PI + 0.5]:
		Shots.turn(frog, angle, 0.75, 0.0)
		var nose := frog.basis * Vector3.RIGHT
		_check(nose.distance_to(Vector3(cos(angle), -sin(angle), 0) * 0.75) < 0.001, "its nose is ahead at %.1f" % angle)
		_check((frog.basis * Vector3.UP).y > 0.5, "it is not on its back at %.1f" % angle)
	frog.free()
	var digger := Shots.make("digger")
	Shots.turn(digger, 0.0, 0.75, 0.0)
	var before: Basis = digger.get_node("drill").basis
	Shots.turn(digger, 0.0, 0.75, 0.035)
	_check(not before.is_equal_approx(digger.get_node("drill").basis), "a drill turns")
	digger.free()


static func _arrays(shot: Node3D) -> Array:
	return shot.get_children().map(func(piece): return piece.mesh.surface_get_arrays(0))


static func _faces(shot: Node3D) -> int:
	return _arrays(shot).reduce(func(sum, each): return sum + each[Mesh.ARRAY_INDEX].size() / 3, 0)


## What a model is, as one number: its corners and their colours.
static func _told(shot: Node3D) -> int:
	return hash(_arrays(shot).map(func(each): return [each[Mesh.ARRAY_VERTEX], each[Mesh.ARRAY_COLOR]]))


static func _box(shot: Node3D) -> AABB:
	var box: AABB = shot.get_child(0).mesh.get_aabb()
	for piece in shot.get_children():
		box = box.merge(piece.mesh.get_aabb())
	return AABB(box.position / Models.PIXEL, box.size / Models.PIXEL)


## How many of its triangles go around the wrong way, and are seen only from inside: the engine takes the clock as outside.
static func _inside_out(shot: Node3D) -> int:
	var wrong := 0
	for each in _arrays(shot):
		var points: PackedVector3Array = each[Mesh.ARRAY_VERTEX]
		var ways: PackedVector3Array = each[Mesh.ARRAY_NORMAL]
		var corners: PackedInt32Array = each[Mesh.ARRAY_INDEX]
		for i in range(0, corners.size(), 3):
			var a := points[corners[i]] / Models.PIXEL
			var over := (points[corners[i + 1]] / Models.PIXEL - a).cross(points[corners[i + 2]] / Models.PIXEL - a)
			var way := ways[corners[i]] + ways[corners[i + 1]] + ways[corners[i + 2]]
			wrong += 1 if over.length() > 0.0001 and over.dot(way) > 0.0 else 0
	return wrong


func _check(right: bool, what: String) -> void:
	if not right:
		failed += 1
		printerr("Not so: ", what)
