extends SceneTree
## A parachute follows its tank and goes away, and the rain and the snow fall in the rounds of the flat field, fewer with low
## graphics. Run with: godot --headless --path godot --script depth/air_test.gd

const SCENERY := {"sky": "plain", "seed": 16, "form": "rolling"}
const STEP := 1.0 / 60.0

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
	Settings.keep = false
	var field := DepthField.new()
	field.dirt_shader = load("res://shaders/dirt.gdshader")
	field.sounds.silent = true
	root.add_child(field)
	# The time goes on only by the steps of this test
	field.set_process(false)
	_test_parachutes(field)
	_test_weather(field)
	field.free()
	print("%d checked, %d failed" % [checked, failed])
	quit(1 if failed > 0 else 0)


func _start(field: DepthField, scenery: Dictionary) -> Array:
	var tank := {"y": 400, "energy": 100, "angle": 60, "width": 28.0, "shield": 0, "shieldMax": 0}
	var tanks := [[0, 300], [1, 700]].map(func(each): return tank.merged({"id": each[0], "x": each[1]}))
	field.start({"width": 1280, "height": 720, "terrain": range(1280).map(func(_x): return [400, 720]), "tanks": tanks, "wind": 40, "scenery": scenery})
	field._process(STEP)
	return tanks


func _test_parachutes(field: DepthField) -> void:
	var now := _start(field, SCENERY).duplicate(true)
	_check(field.parachutes.open.is_empty(), "no tank that stands has a parachute")
	var changes := []
	for tank in now:
		changes.append({"op": "carve", "x": tank.x, "y": 440, "r": 90})
		tank.y = 530
	field.change(changes, now, [1])
	field._process(STEP)
	_check(field.parachutes.open.keys() == [1], "one opens over the tank that falls with it, and none over the other")
	var hung := true
	var fell := 0.0
	var steps := 0
	while field.falls[1].has("parachute") and steps < 600:
		var model: Node3D = field.parachutes.open[1].model
		hung = hung and model.position.is_equal_approx(field.place(field.shown_at(now[1]) - Vector2(0, Field.TANK_HEIGHT)))
		fell = maxf(fell, field.shown_at(now[1]).y)
		field._process(STEP)
		steps += 1
	_check(hung and fell > 500.0, "it stays over its tank all the way down, to %d" % fell)
	_check(field.falls[1].y == 530.0, "and the tank lands where the game says")
	var lies: Node3D = field.parachutes.open[1].model
	_check(lies.position.z < 0.0, "then it sinks behind the tank")
	for i in ceili(Parachutes.SINKS / STEP) + 2:
		field._process(STEP)
	_check(field.parachutes.open.is_empty() and lies.is_queued_for_deletion(), "and is gone")

	var again := now.duplicate(true)
	again[0].y = 700
	field.change([{"op": "carve", "x": 300, "y": 620, "r": 85}], again, [0])
	field._process(STEP)
	_check(field.parachutes.open.has(0), "the next one opens for the other tank")
	_start(field, SCENERY)
	_check(field.parachutes.open.is_empty(), "and none is left when a new round begins")

	var made := Parachutes.make(Color.RED)
	var canopy := (made.get_child(0) as MeshInstance3D).mesh.get_aabb()
	made.free()
	_check(absf(canopy.size.x / DepthField.PIXEL - 34.0) < 1.0 and canopy.end.y / DepthField.PIXEL < 22.0, "it is as large as the flat one, and under the name of the tank")


func _test_weather(field: DepthField) -> void:
	_start(field, SCENERY)
	_check(field.drops.kind == "" and not field.drops.ahead.visible, "nothing falls on a day without weather")
	_start(field, SCENERY.merged({"sky": "storm"}, true))
	for i in 120:
		field.weather._process(STEP)
		field._process(STEP)
	_check(field.drops.kind == "rain" and field.drops.ahead.visible and field.drops.behind.visible, "it rains in a storm, in front of the land and behind it")
	_check(not field.weather.visible, "and the flat rain is not drawn over it")
	_check(field.drops.gone.y > 600.0 and field.drops.gone.x > 0.0, "it falls, and goes with the wind")
	var drawn := {}
	for level in ["high", "medium", "low"]:
		field._look_as(level)
		field.drops.follow(field, STEP)
		drawn[level] = field.drops.ahead.multimesh.visible_instance_count + field.drops.behind.multimesh.visible_instance_count
	_check(drawn.high > drawn.medium and drawn.medium > drawn.low and drawn.low > 0 and drawn.low < drawn.high / 2, "less is drawn with lower graphics: %s" % drawn)
	_check(Drops.count(3000, "high", Vector2(2560, 720)) == 2 * Drops.count(3000, "high", Vector2(1280, 720)), "a wider window has more, and as thick")

	var wrong := 0
	var snowy := 0
	for seed in 20:
		var scenery := {"sky": "plain", "seed": seed, "mountain": "snow"}
		_start(field, scenery)
		wrong += 0 if field.drops.kind == field.weather.kind else 1
		snowy += 1 if field.drops.kind == "snow" else 0
	_check(wrong == 0 and snowy > 0 and snowy < 20, "it snows in the same rounds as in the flat field: %d of 20" % snowy)

	for is_ahead in [true, false]:
		field.drops.kind = "snow"
		var all := field.drops._scatter(is_ahead)
		var right := true
		for i in all.instance_count:
			var z := all.get_instance_custom_data(i).b
			right = right and (z >= 0.0 and z <= Drops.NEAREST if is_ahead else z <= 0.0 and z >= Drops.FURTHEST)
		_check(right and all.instance_count > 0, "%d flakes are %s the plane of play" % [all.instance_count, "in front of" if is_ahead else "behind"])
