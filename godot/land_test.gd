extends SceneTree
## Checks that the lands, the trees, the ends of the tanks, the auroras and the snow of a round are those of the web game,
## against the examples in land.json, which a test of it writes (client/components/godotLand.test.ts). And what happens to
## the trees and the wrecks of a round. Run with:
## godot --headless --path godot --script land_test.gd

var checked := 0
var failed := 0


## Hears what the engine tells of what is drawn, which stops nothing and would only be seen in the log.
class Errors extends Logger:
	var told: Array[String] = []

	func _log_error(_function: String, _file: String, _line: int, code: String, rationale: String, _editor: bool, _type: int, _traces: Array[ScriptBacktrace]) -> void:
		told.append(rationale if rationale != "" else code)


func _initialize() -> void:
	_run.call_deferred()


func _check(right: bool, what: String) -> void:
	checked += 1
	if not right:
		failed += 1
		printerr("Not so: ", what)


## The land of godotLand.test.ts.
static func _land_at(x: int) -> int:
	return 420 - 3 * (x - 600) if x >= 600 and x < 660 else 450 - absi(x % 400 - 200) / 4


## A field with depth that is started again before it was drawn, as in a scene of a weapon.
func _twice() -> void:
	var errors := Errors.new()
	OS.add_logger(errors)
	var field := DepthField.new()
	field.dirt_shader = load("res://shaders/dirt.gdshader")
	root.add_child(field)
	field.sounds.mute(true)
	var with_trees: Array = Land.told.rounds.filter(func(each): return each.trees.size() > 1 and each.scenery.sky != "cavern")
	for time in 2:
		field.start({"width": 1280, "height": 720, "wind": 0, "terrain": range(1280).map(func(x): return [_land_at(x), 720]), "scenery": with_trees[0].scenery, "tanks": []})
	_check(field.plants.size() > 1, "the field that is started twice has trees")
	for i in 5:
		await process_frame
	OS.remove_logger(errors)
	_check(errors.told.is_empty(), "nothing is wrong when a field is started twice: %s" % [errors.told])
	field.queue_free()
	await process_frame


func _run() -> void:
	var rows := []
	for x in 1280:
		rows.append([_land_at(x), 720])
	var terrain := Terrain.from_json(rows, [], 720, false)
	var tanks := [{"x": 200, "width": 28.0}, {"x": 900, "width": 28.0}]
	for round in Land.told.rounds:
		var scenery: Dictionary = round.scenery
		var name := "round %s %d" % [scenery.sky, scenery.seed]
		_check(Land.dirt_of(scenery) == round.dirt and Land.land_of(scenery) == round.land, "the land of " + name)
		var planted := Land.plant(scenery, 1280.0)
		_check(planted.wanted == round.wanted and planted.trees.size() == round.places, "how many trees there are in " + name)
		terrain.ceiling = scenery.sky == "cavern"
		var trees := Land.site(planted, terrain, scenery, tanks)
		_check(trees.size() == round.trees.size(), "how many of them stand in %s: %d, not %d" % [name, trees.size(), round.trees.size()])
		for i in mini(trees.size(), round.trees.size()):
			for part in trees[i]:
				var same: bool = trees[i][part] == round.trees[i][part] if part == "kind" else absf(trees[i][part] - round.trees[i][part]) < 0.0001
				_check(same, "the %s of a tree in %s" % [part, name])
		for i in 4:
			_check(Land.end_of(int(scenery.seed), [0, 1, 2, 7][i]) == round.ends[i], "how tank %d ends in %s" % [i, name])
		_check(Land.aurora_of(int(scenery.seed)) == (round.aurora if round.aurora != null else ""), "the aurora of " + name)
	for each in Land.told.snow:
		var now := Land.snow(int(each.seed), each.seconds, each.wind)
		for part in now:
			_check(absf(now[part] - each[part]) < 0.0001, "the %s of the snow at %s" % [part, each.seconds])
	_happens()
	await _twice()
	print("%d things of the land checked, %d failed" % [checked, failed])
	quit(1 if failed > 0 else 0)


## A round with a tree of each kind that is asked for, on flat land.
func _begin(field: Field, kinds: Array, tanks := []) -> void:
	var land := []
	for x in 1280:
		land.append([400, 720])
	field.start({"width": 1280, "height": 720, "terrain": land, "tanks": tanks, "wind": 0, "scenery": {"sky": "plain", "seed": 2}})
	field.trees.all.clear()
	for i in kinds.size():
		var shape: Dictionary = Land.told.shapes[kinds[i]]
		field.trees.all.append({"tree": {"kind": kinds[i], "x": 300 + i * 200, "base": 400, "size": 1.0, "flip": 1, "seed": 5}, "base": 400.0, "state": "standing",
			"charred": false, "fire": -1.0, "shook": INF, "shake": 0.0, "flying": {}, "buried": 0.0, "speed": 0.0, "high": shape.high, "half": shape.half})


func _wait(field: Field, seconds: float) -> void:
	for i in ceili(seconds * 20.0):
		field._process(0.05)


func _happens() -> void:
	var field := Field.new()
	field.dirt_shader = load("res://shaders/dirt.gdshader")
	root.add_child(field)
	field.set_process(false)
	field.sounds.silent = true
	var trees := field.trees

	_begin(field, ["oak", "oak", "bush"])
	field.explode(Vector2(300, 395), 20.0, "missile", -1)
	_check(trees.all[0].state == "gone" and trees.all[0].flying.whole, "a tree in an explosion is blown away whole")
	field.explode(Vector2(500, 420), 20.0, "missile", -1)
	_check(trees.all[1].state == "snapped" and not trees.all[1].flying.whole, "a tree beside one snaps")
	field.explode(Vector2(700, 400 - trees.all[2].high / 2.0 + 24.0), 20.0, "missile", -1)
	_check(trees.all[2].state == "gone", "a bush does not snap, it goes whole")
	_wait(field, 2.0)
	_check(trees.all.all(func(one): return one.flying.is_empty()), "what flies is gone in a while")

	_begin(field, ["oak", "oak"])
	for weapon in ["riot-bomb", "dirt-ball", "liquid-dirt", "baby-digger"]:
		field.explode(Vector2(300, 395), 20.0, weapon, -1)
	_check(trees.all[0].state == "standing", "what only moves dirt breaks no tree")
	field.explode(Vector2(540, 395), 20.0, "missile", -1)
	_check(trees.all[1].state == "standing" and trees.all[1].shake > 0.0, "a tree further off shakes")

	_begin(field, ["oak", "oak"])
	field.burn(1, 290, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3], "napalm")
	_check(trees.all[0].fire >= 0.0 and trees.all[1].fire < 0.0, "Napalm lights the tree it reaches")
	_wait(field, 9.0)
	_check(field.fires.flames.is_empty(), "and the Napalm has gone out")
	_check(trees.all[0].charred and Trees.burnt(trees.all[0]) == 1.0 and not trees.all[1].charred, "which is charred when it has burnt")

	# Down into a hole and up from it
	_begin(field, [])
	field.change([{"op": "carve", "x": 700, "y": 420, "r": 60}], [], [])
	_wait(field, 3.0)
	field.burn(2, 560, range(560, 740).map(func(_x): return 4), "napalm")
	_wait(field, 0.6)
	var feet: Array = field.fires.flames.map(func(flame): return flame.foot)
	var alone := feet.filter(func(foot): return feet.filter(func(other): return foot.distance_to(other) < 12.0).size() < 3)
	_check(feet.size() > 60 and alone.is_empty(), "a pool of Napalm burns without gaps, also down a cliff: %d flames, %d alone" % [feet.size(), alone.size()])
	_check(field.burns[2].burns() and not field.is_quiet(), "the game waits for it while it burns")
	_wait(field, 0.6)
	_check(not field.burns[2].burns() and not field.fires.flames.is_empty(), "and not while it dies down")
	_wait(field, 2.0)
	_check(field.fires.flames.is_empty() and not field.fires.smokes.is_empty(), "then it only smokes")
	_wait(field, 8.0)
	_check(field.burns.is_empty() and field.fires.smokes.is_empty(), "and in the end nothing is left of it")

	_begin(field, ["oak", "oak"])
	field.change([{"op": "carve", "x": 300, "y": 410, "r": 30}], [], [])
	_wait(field, 3.0)
	_check(trees.all[0].state == "standing" and trees.all[0].base == field.terrain._ground_at(300) and trees.all[0].base > 420.0, "a tree falls with the ground under it")
	field.change([{"op": "fill", "x": 500, "y": 390, "r": 30}, {"op": "settle"}], [], [])
	_wait(field, 3.0)
	_check(trees.all[1].state == "gone", "dirt buries a tree")

	# Two tanks, of which one is destroyed: it burns, blows up and is a wreck
	var tank := func(id: int, x: int, energy: int) -> Dictionary: return {"id": id, "x": x, "y": 400, "energy": energy, "angle": 45, "width": 28.0, "shield": 0}
	_begin(field, ["oak"], [tank.call(0, 300, 100), tank.call(1, 800, 100), tank.call(2, 1000, 0)])
	_wait(field, 0.2)
	_check(trees.all[0].state == "gone", "a tank runs over a tree")
	var wrecks := field.wrecks
	_check(wrecks.is_wreck(2) and wrecks.dead[2].cold, "a tank that was destroyed before this screen came is a cold wreck")
	field.tanks[1].energy = 0
	_wait(field, 0.6)
	_check(wrecks.dead.has(1) and not wrecks.is_wreck(1) and field.fires.flames.size() == 2, "a tank that is destroyed burns first")
	_wait(field, 0.4)
	field.explode(Vector2(800, 394), 40.0, "missile", -1)
	_check(wrecks.is_wreck(1) and not wrecks.dead[1].bits.is_empty(), "its own explosion makes it a wreck, from which something flies")
	_wait(field, 5.0)
	_check(wrecks.dead[1].bits.all(func(bit): return bit.lies and bit.at.y <= 401.0 and bit.at.y > 390.0), "that lies on the ground after a while")
	_wait(field, 20.0)
	_check(field.fires.flames.is_empty() and field.fires.shines.is_empty(), "and the fire goes out")
	field.tanks[0].energy = 0
	_wait(field, 1.6)
	_check(wrecks.is_wreck(0), "one with no explosion to be seen blows up all the same")

	# What has happened goes with the change of the look
	var other := Field.new()
	other.dirt_shader = field.dirt_shader
	root.add_child(other)
	other.set_process(false)
	_begin(other, ["oak"], [])
	other.trees.take(trees)
	other.wrecks.take(wrecks)
	_check(other.trees.all[0].state == "gone" and other.wrecks.is_wreck(1), "the other field goes on with the same trees and wrecks")
	field.free()
	other.free()
