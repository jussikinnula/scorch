extends SceneTree
## Digs a field with depth and checks what is behind the plane of play. Run with:
## godot --headless --path godot --script depth/body_test.gd
##
## The plane of play itself is the Terrain of the flat field, which terrain_test.gd checks.

var failed := 0


func _init() -> void:
	var front := Terrain.new()
	front.height = 720
	for x in 1280:
		front.columns.append(PackedInt32Array([400, 720]))
		front.burnt.append(PackedInt32Array())
	var body := Body.new(front, 5)
	var aside := Body.BESIDE
	var behind := Body.IN_FRONT
	_check(body.slices[behind].columns[aside + 100][0] == 400, "the ground is flat where a tank stands")
	var hidden := false
	for i in Body.IN_FRONT:
		for column in body.slices[i].columns:
			hidden = hidden or column[0] < 400
	_check(not hidden, "the land in front is no higher than the plane of play")
	_check(absf(body.beyond.get_pixel(100, 0).r - body.slices[-1].columns[roundi(100 * (1280 + 2 * aside - 1) / (Body.COLUMNS - 1.0))][0]) <= 1.0,
		"the land goes on from the last slice")

	var far_off: int = body.slices[-1].columns[aside + 1000][0]
	_check(far_off > 400, "the ground curves down behind")

	# A ball: each slice is dug as wide as the ball is there, and not at all past its end. In front it is open.
	var dig := {"op": "carve", "x": 640, "y": 600, "r": 75}
	front.apply(dig)
	body.change([dig], front)
	body.stop()
	var whole := true
	for i in Body.DEEP.size():
		var far := absi(Body.DEEP[i])
		var column := body.slices[i].columns[aside + 640]
		if i < Body.IN_FRONT:
			whole = whole and column.size() == 4 and column[1] <= 525 and column[2] >= 676
			continue
		if far >= 75:
			whole = whole and column.size() == 2
			continue
		var half := floori(sqrt(75.0 * 75.0 - far * far))
		whole = whole and column.size() == 4 and column[1] == 600 - half and column[2] == 600 + half + 1
	_check(whole, "an explosion digs a ball behind the plane of play")
	_check(body.slices[behind].columns[aside + 640 + 76].size() == 2, "nothing is dug beside it")

	# While it falls the picture has where the dirt was and how far it goes, and that comes to where it lands
	front.falling.clear()
	front.apply({"op": "settle"})
	body.change([{"op": "settle"}], front)
	body.stop()
	var picture := Body.picture(front, body.level)
	var run := picture.get_pixel(640, 0)
	_check(run.b > 0.0 and int(run.r + run.b) == front.columns[640][0], "the dirt falls as far as it does in the game")
	_check(int(run.a) == 400, "the picture knows how high the ground was")

	# What would stand high over a crater behind it slides down
	var crater := {"op": "carve", "x": 300, "y": 400, "r": 150}
	front.falling.clear()
	front.apply(crater)
	body.change([crater], front)
	body.stop()
	var low := true
	for i in range(behind, Body.DEEP.size()):
		low = low and body.slices[i].columns[aside + 300][0] >= int(front.columns[300][0] - Body.STEP + Body.STEEP * Body.DEEP[i])
	_check(low, "nothing stands high behind a crater")
	_check(body.slices[-1].columns[aside + 1000][0] == far_off, "the ground far from it stays")
	print("%d of the checks of the body failed" % failed if failed > 0 else "The body is dug as it should")
	quit(1 if failed > 0 else 0)


func _check(right: bool, what: String) -> void:
	if not right:
		failed += 1
		printerr("Not so: ", what)
