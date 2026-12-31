extends SceneTree
## The trees and stones on the slopes in front hide nothing of what is played on, and go with the ground. Run with:
## godot --headless --path godot --script depth/growth_test.gd

var failed := 0


func _init() -> void:
	var front := Terrain.new()
	front.height = 720
	for x in 1280:
		front.columns.append(PackedInt32Array([roundi(380 + 120 * sin(x / 130.0)), 720]))
		front.burnt.append(PackedInt32Array())
	var body := Body.new(front, 5)
	var scenery := {"sky": "plain", "seed": 16, "form": "rolling"}
	var growth := _grown(body, front, scenery)
	var trees := growth.all.filter(func(one): return not one.tree.is_empty()).size()
	_check(trees > 10 and growth.all.size() - trees > 20, "trees and stones grow on the slopes: %d and %d" % [trees, growth.all.size() - trees])
	_check(_before_sky(growth, front) == 0, "none is seen before the sky")
	var again := _grown(body, front, scenery)
	_check(again.all.map(func(one): return one.at) == growth.all.map(func(one): return one.at), "the same grow in the same round")

	# A crater, and then the dirt over it falls
	for each in [{"op": "carve", "x": 500, "y": 420, "r": 110}, {"op": "carve", "x": 900, "y": 560, "r": 60}, {"op": "settle"}]:
		front.falling.clear()
		front.apply(each)
		body.change([each], front)
		body.stop()
		growth.settle(body, front)
		_check(_before_sky(growth, front) == 0, "and none after a change, %s" % each.op)
	var gone := growth.all.filter(func(one): return one.gone).size()
	_check(gone > 0 and gone < growth.all.size() / 2, "some go with the ground, and the rest stay: %d of %d" % [gone, growth.all.size()])
	var off := 0
	for one in growth.all:
		if not one.gone and absf(one.y - Growth.ground_at(body, one.at)) > 1.0 and one.y < Growth.ground_at(body, one.at):
			off += 1
	_check(off == 0, "those that stay stand on the ground, but for %d" % off)
	growth.follow(4.0)
	_check(growth.all.any(func(one): return not one.gone and one.shown < one.y - 0.1), "some sink with the dirt")
	growth.follow(INF)
	var hangs := 0
	for one in growth.all:
		if not one.gone:
			hangs += 1 if absf(one.shown - one.y) > 0.1 else 0
	_check(hangs == 0, "and none hangs in the air when the dirt lies still, but for %d" % hangs)
	_test_blasts(body, front, scenery)
	growth.free()
	again.free()
	print("%d of the checks of the growth failed" % failed if failed > 0 else "What grows on the slopes is as it should")
	quit(1 if failed > 0 else 0)


func _grown(body: Body, front: Terrain, scenery: Dictionary) -> Growth:
	var growth := Growth.new()
	growth.start(body, front, scenery, Vector2(1280, 720), Vector3(640, 40, 1500), Color.GRAY, null)
	return growth


## An explosion throws what is in it, a nuke lights the trees around it, and what only makes dirt does neither.
func _test_blasts(body: Body, front: Terrain, scenery: Dictionary) -> void:
	var growth := _grown(body, front, scenery)
	var tree: Dictionary = growth.all.filter(func(one): return not one.tree.is_empty())[0]
	var at := Vector2(tree.at.x, tree.y)
	growth.explode(at, tree.at.y + 40.0, "ton-of-dirt", "dirt")
	_check(growth.all.all(func(one): return not one.gone and one.fire < 0.0), "a ball of dirt throws and lights nothing")
	growth.explode(at, tree.at.y / 1.6, "nuke", "blast")
	_check(not tree.gone and tree.fire >= 0.0, "a tree beside a nuke burns")
	_check(growth.all.all(func(one): return one.fire < 0.0 or not one.tree.is_empty()), "stones do not burn")
	var around := SlopeFires.new()
	around.start(Vector2(1280, 720), Field.SKIES.plain, 1.0, ShaderMaterial.new())
	for i in 20:
		growth.go_on(0.1)
	around.begin(0.0)
	growth.tell_fires(around)
	around.finish(ShaderMaterial.new())
	_check(around.shines and around.bright_at(tree.at) > 0.0, "it lights the ground at its foot")
	_check(around.puffs > 0, "and smokes")
	for i in 80:
		growth.go_on(0.1)
	around.begin(0.0)
	growth.tell_fires(around)
	around.finish(ShaderMaterial.new())
	_check(around.puffs > 0 and not around.shines, "it smokes on when the fire has gone out, but lights nothing")
	_check(tree.charred and not tree.gone and tree.fire < 0.0, "it is charred when the fire has gone out, and stands")
	for i in 100:
		growth.go_on(0.1)
	around.begin(0.0)
	growth.tell_fires(around)
	_check(around.puffs == 0, "and not for ever")
	around.free()
	growth.explode(at, tree.at.y + 40.0, "missile", "blast")
	_check(tree.gone and not tree.thrown.is_empty(), "an explosion throws a tree that is in it")
	for i in 20:
		growth.go_on(0.1)
	_check(growth.all.all(func(one): return one.thrown.is_empty()), "nothing flies for long")
	growth.free()


## How many are seen where the plane of play has no dirt, by the corners of each.
func _before_sky(growth: Growth, front: Terrain) -> int:
	var found := 0
	for one in growth.all:
		if one.gone:
			continue
		for x in [one.at.x - one.half, one.at.x, one.at.x + one.half]:
			for up in [0.0, 0.5, 1.0]:
				var seen := growth.seen_at(x, one.y - one.high * up, one.at.y)
				if seen.x < 0 or seen.x >= 1280 or seen.y >= 720:
					continue
				var column := front.columns[int(seen.x)]
				var dirt := false
				for i in range(0, column.size() - 1, 2):
					dirt = dirt or seen.y >= column[i] and seen.y < column[i + 1]
				found += 0 if dirt else 1
	return found


func _check(right: bool, what: String) -> void:
	if not right:
		failed += 1
		printerr("Not so: ", what)
