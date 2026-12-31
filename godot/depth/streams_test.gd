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
	_check(streams.running({}) == Streams.NOWHERE, "nothing runs before there is a pool")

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
	_check(streams.running(burns) == Vector3(300, 500, 0.05 * Streams.RUNS), "nor is the ground burnt further than it has come")
	pool.age = 0.8
	streams.follow(burns, body, front)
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

	# As wide as the field there is still a flame everywhere
	var wide := Napalm.new()
	wide.id = 2
	wide.age = 0.05
	wide.tell(0, range(1280).map(func(_i): return 6))
	streams.follow({2: wide}, body, front)
	_check(streams.pools[2].size() <= Streams.MOST, "a pool over all of the field has a place for each flame: %d" % streams.pools[2].size())
	streams.free()
	print("%d of the checks of the streams failed" % failed if failed > 0 else "Napalm runs down the slopes as it should")
	quit(1 if failed > 0 else 0)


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
