extends SceneTree
## Napalm runs down the slopes in front under its pool only, hides nothing of what is played on, and goes out. Run with:
## godot --headless --path godot --script depth/streams_test.gd

var failed := 0


func _init() -> void:
	var front := Terrain.new()
	front.height = 720
	for x in 1280:
		front.columns.append(PackedInt32Array([roundi(380 + 120 * sin(x / 130.0)), 720]))
		front.burnt.append(PackedInt32Array())
	var body := Body.new(front, 5)
	var streams := Streams.new()
	streams.start(Vector2(1280, 720), Vector3(640, 40, 1500))
	var around := SlopeFires.new()
	around.start(Vector2(1280, 720), Field.SKIES.plain, 1.0, ShaderMaterial.new())
	streams.change(front, {})
	_check(streams.come.count(0.0) == 1280, "nothing has run down before there is a pool")

	var pool := Napalm.new()
	pool.id = 1
	pool.tell(300, range(200).map(func(_i): return 6))
	var burns := {1: pool}
	pool.age = 0.05
	streams.follow(burns, body, front)
	var laid: Array = streams.pools[1]
	_check(laid.size() > 40, "flames are laid down the slope: %d" % laid.size())
	_check(laid.all(func(one): return one.column >= 300 and one.column < 500), "all of them under the pool")
	_check(laid.all(func(one): return one.at.y < Streams.reach(one.column)), "none further than its stream comes")
	_check(_over(laid, front) == 0, "none can come up over the ground that is played on, but for %d" % _over(laid, front))
	_check(streams.multimesh.visible_instance_count == 0, "none burns before the Napalm has come to it")
	front.apply({"op": "scorch", "x": 300, "depths": pool.depths})
	streams.change(front, burns)
	_check(is_equal_approx(streams.come[400], 0.05 * Streams.RUNS), "nor is the ground burnt further than it has come")
	_check(streams.come[250] == 0.0 and streams.come[550] == 0.0, "nor beside the pool")
	pool.age = 0.8
	around.begin(0.0)
	streams.follow(burns, body, front, around)
	around.finish(ShaderMaterial.new())
	_check(around.shines and around.bright_at(Vector2(400, 40)) > around.bright_at(Vector2(700, 40)), "the ground is lit around the flames, and not far from them")
	_test_second(front, streams.come[400])
	_check(streams.multimesh.visible_instance_count > 20, "they burn a moment later: %d" % streams.multimesh.visible_instance_count)

	# The land changes, and they are laid anew on it
	front.apply({"op": "carve", "x": 400, "y": 420, "r": 60})
	body.change([{"op": "carve", "x": 400, "y": 420, "r": 60}], front)
	body.stop()
	streams.settle()
	streams.follow(burns, body, front)
	_check(streams.pools[1] != laid and _over(streams.pools[1], front) == 0, "they follow the ground when it is dug")
	pool.age = pool.told + Napalm.BURN_TIME + Napalm.DIES + 2.0
	streams.follow(burns, body, front)
	_check(streams.multimesh.visible_instance_count == 0, "they go out with the pool")
	around.begin(0.0)
	streams.follow(burns, body, front, around)
	around.finish(ShaderMaterial.new())
	_check(around.puffs > 0 and not around.shines, "and smoke on, but light nothing")
	pool.age += Napalm.SMOKES + Fires.PUFF_LIFE
	around.begin(0.0)
	streams.follow(burns, body, front, around)
	_check(around.puffs == 0, "and not for ever")

	# As wide as the field there is still a flame everywhere
	var wide := Napalm.new()
	wide.id = 2
	wide.age = 0.05
	wide.tell(0, range(1280).map(func(_i): return 6))
	streams.follow({2: wide}, body, front)
	_check(streams.pools[2].size() <= Streams.MOST, "a pool over all of the field has a place for each flame: %d" % streams.pools[2].size())
	streams.free()
	around.free()
	print("%d of the checks of the streams failed" % failed if failed > 0 else "Napalm runs down the slopes as it should")
	quit(1 if failed > 0 else 0)


## Ground that has burnt stays black when a second pool comes to it, and beside it the new streams run down from the top.
func _test_second(before: Terrain, came: float) -> void:
	var front := Terrain.new()
	front.height = before.height
	front.columns = before.columns.duplicate(true)
	front.burnt = before.burnt.duplicate(true)
	var body := Body.new(front, 5)
	var streams := Streams.new()
	streams.start(Vector2(1280, 720), Vector3(640, 40, 1500))
	streams.change(front, {})
	_check(streams.come[400] >= came and streams.come[400] > 146.0, "what had burnt before the round was joined is black all the way")
	var second := Napalm.new()
	second.id = 7
	second.tell(450, range(200).map(func(_i): return 6))
	second.age = 0.1
	var burns := {7: second}
	streams.follow(burns, body, front)
	front.apply({"op": "scorch", "x": 450, "depths": second.depths})
	streams.change(front, burns)
	_check(streams.come[470] > 146.0, "burnt ground stays black under a second pool")
	_check(is_equal_approx(streams.come[600], 0.1 * Streams.RUNS), "and what it burns anew is burnt as far as it has come")
	# And an older pool goes on when there is a newer one
	var third := Napalm.new()
	third.id = 8
	third.tell(900, range(50).map(func(_i): return 6))
	burns[8] = third
	second.age = 0.5
	streams.follow(burns, body, front)
	_check(is_equal_approx(streams.come[600], 0.5 * Streams.RUNS), "an older pool runs on beside a newer one")
	front.apply({"op": "carve", "x": 400, "y": front._ground_at(400), "r": 40})
	streams.change(front, burns)
	_check(streams.come[400] == 0.0, "where the ground is dug it is clean again")
	streams.free()


## How many flames, as high as each may be, are seen over the ground of the plane of play.
func _over(laid: Array, front: Terrain) -> int:
	var found := 0
	for one in laid:
		var nearer: float = 1500.0 / (1500.0 - one.at.y)
		var x := clampi(roundi(640 + (one.at.x - 640) * nearer), 0, 1279)
		found += int(40 + (one.y - one.room - 40) * nearer < front._ground_at(x) - 0.5)
	return found


func _check(right: bool, what: String) -> void:
	if not right:
		failed += 1
		printerr("Not so: ", what)
