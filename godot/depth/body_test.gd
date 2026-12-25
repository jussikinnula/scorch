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
	_check(body.slices[0].columns[100][0] == 400, "the ground is flat where a tank stands")

	# A ball: each slice is dug as wide as the ball is there, and not at all past its end
	var dig := {"op": "carve", "x": 640, "y": 600, "r": 75}
	front.apply(dig)
	body.change([dig], front)
	body.stop()
	var whole := true
	for i in Body.SLICES:
		var far := (i + 1) * Body.APART
		var column := body.slices[i].columns[640]
		if far >= 75:
			whole = whole and column.size() == 2
			continue
		var half := floori(sqrt(75.0 * 75.0 - far * far))
		whole = whole and column.size() == 4 and column[1] == 600 - half and column[2] == 600 + half + 1
	_check(whole, "an explosion digs a ball behind the plane of play")
	_check(body.slices[0].columns[640 + 76].size() == 2, "nothing is dug beside it")

	# While it falls the picture has where the dirt was and how far it goes, and that comes to where it lands
	front.falling.clear()
	front.apply({"op": "settle"})
	body.change([{"op": "settle"}], front)
	body.stop()
	var picture := Body.picture(front, body.first[0])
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
	for i in Body.SLICES:
		low = low and body.slices[i].columns[300][0] >= int(front.columns[300][0] - Body.STEP - Body.STEEP * (i + 1) * Body.APART)
	_check(low, "nothing stands high behind a crater")
	_check(body.slices[15].columns[1000][0] < 480, "the ground far from it stays")
	print("%d of the checks of the body failed" % failed if failed > 0 else "The body is dug as it should")
	quit(1 if failed > 0 else 0)


func _check(right: bool, what: String) -> void:
	if not right:
		failed += 1
		printerr("Not so: ", what)
