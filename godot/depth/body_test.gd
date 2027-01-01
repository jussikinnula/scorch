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
			for k in range(0, column.size(), 2):
				whole = whole and (column[k + 1] <= 525 or column[k] >= 676)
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
	_test_ledge()
	_test_foot()
	_test_sinks()
	_test_splinters()
	_test_ragged()
	_test_cliff()
	_test_overhang()
	_test_liquid()
	_test_tunnel()
	print("%d of the checks of the body failed" % failed if failed > 0 else "The body is dug as it should")
	quit(1 if failed > 0 else 0)


## A tunnel right under the ground, and one straight down from it: what is over it is thin but stands, so the ground behind it does too. It slid down, and
## the sky was seen through the tunnel.
func _test_tunnel() -> void:
	var front := Terrain.new()
	front.height = 720
	for x in 1280:
		front.columns.append(PackedInt32Array([400, 720]))
		front.burnt.append(PackedInt32Array())
	var body := Body.new(front, 5)
	var before := body.slices.map(Body.tops)
	var changes := range(500, 700, 3).map(func(x): return {"op": "carve", "x": x, "y": 412, "r": 7})
	changes.append_array(range(395, 600, 3).map(func(y): return {"op": "carve", "x": 900, "y": y, "r": 7}))
	for each in changes:
		front.apply(each)
	body.change(changes, front)
	body.stop()
	var slid := 0
	for i in range(Body.IN_FRONT, Body.DEEP.size()):
		var after := Body.tops(body.slices[i])
		for x in after.size():
			if after[x] > before[i][x]:
				slid += 1
	_check(slid == 0, "the ground stands behind a tunnel, but not in %d columns" % slid)


## A crater in the side of a high cliff: what hung over it falls, and slides down behind the plane of play as well. It stood
## there as needles.
func _test_overhang() -> void:
	var front := Terrain.new()
	front.height = 720
	for x in 1280:
		front.columns.append(PackedInt32Array([200 if x < 600 else 640, 720]))
		front.burnt.append(PackedInt32Array())
	var body := Body.new(front, 5)
	var changes := [{"op": "carve", "x": 600, "y": 600, "r": 80}, {"op": "settle"}]
	for each in changes:
		front.apply(each)
	body.change(changes, front)
	body.stop()
	var needles := 0
	var apart := 0
	var fell := 0
	for i in range(Body.IN_FRONT, Body.DEEP.size()):
		var slice := body.slices[i]
		for x in range(Body.BESIDE, Body.BESIDE + 1280):
			var top := slice._ground_at(x)
			if top < int(body.now[x - Body.BESIDE] - Body.STEP + Body.STEEP * Body.DEEP[i]):
				needles += 1
			if slice.falling.has(x):
				fell += 1
				var run: Dictionary = slice.falling[x].runs[0]
				if run.top + run.falls != top:
					apart += 1
	_check(needles == 0, "no needles stand behind a crater under a cliff, but %d columns do" % needles)
	_check(fell > 0 and apart == 0, "what is seen falling lands where the ground is, but in %d of %d columns" % [apart, fell])


## Liquid Dirt that is poured into a crater a little at a time, as the server tells it: what is behind the plane of play fills
## with it. It filled first, and stood there over an empty crater.
func _test_liquid() -> void:
	var front := Terrain.new()
	front.height = 720
	for x in 1280:
		front.columns.append(PackedInt32Array([400, 720]))
		front.burnt.append(PackedInt32Array())
	var body := Body.new(front, 5)
	var tell := func(change: Dictionary) -> void:
		front.falling.clear()
		front.apply(change)
		body.change([change], front)
		body.stop()
	tell.call({"op": "carve", "x": 640, "y": 400, "r": 70})
	var over := 0
	var hollow := 0
	for i in 60:
		tell.call({"op": "pour", "x": 640, "amount": 200})
		for k in range(Body.IN_FRONT, Body.DEEP.size()):
			for x in range(560, 721, 4):
				# What was there before, with its slope away from a crater, may stand higher than the liquid
				if body.slices[k]._ground_at(Body.BESIDE + x) < mini(front._ground_at(x), int(body.first[k][Body.BESIDE + x])) - 1:
					over += 1
	for i in Body.IN_FRONT:
		for x in range(560, 721, 4):
			# It is as it was before the crater, or higher
			if body.slices[i]._ground_at(Body.BESIDE + x) > body.first[i][Body.BESIDE + x] + 4:
				hollow += 1
	_check(front._ground_at(640) < 400, "the crater is filled")
	_check(over == 0, "liquid dirt stands no higher behind than where it is played on, but in %d places" % over)
	_check(hollow == 0, "and it fills the crater in front too, but for %d places" % hollow)


## The ledge of a tank on a slope has upright sides in the plane of play. In front of it the ground slopes, or ragged walls
## would stand there.
func _test_ledge() -> void:
	var front := Terrain.new()
	front.height = 720
	for x in 1280:
		front.columns.append(PackedInt32Array([300 + x / 4 if x < 600 or x > 640 else 400, 720]))
		front.burnt.append(PackedInt32Array())
	var body := Body.new(front, 5)
	_check(absi(front._ground_at(600) - front._ground_at(599)) > 40, "the ledge has an upright side")
	for i in Body.IN_FRONT:
		var steepest := 0
		for x in range(500, 740):
			steepest = maxi(steepest, absi(body.slices[i]._ground_at(Body.BESIDE + x) - body.slices[i]._ground_at(Body.BESIDE + x - 1)))
		_check(steepest <= 24, "the ground slopes %d in front of a ledge, by %d at most" % [Body.DEEP[i], steepest])


## The slopes in front go out of the picture at its bottom before the last slice, however high the land is, or it would be
## seen cut off there.
func _test_foot() -> void:
	var eye := DepthField.EYE
	for land in [60, 300, 500, 700]:
		var front := Terrain.new()
		front.height = 720
		for x in 1280:
			front.columns.append(PackedInt32Array([land, 720]))
			front.burnt.append(PackedInt32Array())
		var body := Body.new(front, 5)
		var highest: int = Array(Body.tops(body.slices[0])).min()
		var seen := eye.y + (highest - eye.y) * eye.z / (eye.z - Body.DEEP[0])
		_check(seen > 720, "land at %d goes out of the picture before it ends, which is at %d" % [land, seen])


## While dirt falls in the plane of play the slope in front sinks with it, and comes to where it lies then.
func _test_sinks() -> void:
	var front := Terrain.new()
	front.height = 720
	for x in 1280:
		front.columns.append(PackedInt32Array([300, 720]))
		front.burnt.append(PackedInt32Array())
	var body := Body.new(front, 5)
	var stood := body.slices[Body.IN_FRONT - 1]._ground_at(Body.BESIDE + 640)
	var dig := {"op": "carve", "x": 640, "y": 500, "r": 80}
	front.apply(dig)
	body.change([dig], front)
	body.stop()
	front.falling.clear()
	front.apply({"op": "settle"})
	body.change([{"op": "settle"}], front)
	body.stop()
	# The last of them is the foot, which stays
	for i in range(1, Body.IN_FRONT):
		var slice := body.slices[i]
		var right := slice.falling.has(Body.BESIDE + 640)
		if right:
			var run: Dictionary = slice.falling[Body.BESIDE + 640].runs[0]
			right = run.falls > 0 and run.top + run.falls == slice._ground_at(Body.BESIDE + 640)
			if i == Body.IN_FRONT - 1:
				right = right and absi(run.top - stood) <= 1
		_check(right, "the slope %d in front sinks with the dirt that falls" % Body.DEEP[i])


## Many narrow tunnels that fall in leave the plane of play ragged. The slopes in front are not: they were a row of splinters.
func _test_splinters() -> void:
	var front := Terrain.new()
	front.height = 720
	for x in 1280:
		front.columns.append(PackedInt32Array([300 + (90 if x > 500 and x < 700 and x % 20 < 14 else 0), 720]))
		front.burnt.append(PackedInt32Array())
	var body := Body.new(front, 5)
	for i in Body.IN_FRONT - 2:
		var steepest := 0
		for x in range(400, 800):
			steepest = maxi(steepest, absi(body.slices[i]._ground_at(Body.BESIDE + x) - body.slices[i]._ground_at(Body.BESIDE + x - 1)))
		_check(steepest <= 12, "no splinters stand %d in front of ragged ground, where it goes %d at most" % [Body.DEEP[i], steepest])


## The tunnels of a digger or a sandhog fall in, and leave teeth with narrow slits between them, which are the dirt of the
## game. The slope in front goes on over the slits: from their bottoms it left each tooth standing alone before it. The
## ground behind slides without ribs.
func _test_ragged() -> void:
	var front := Terrain.new()
	front.height = 720
	for x in 1280:
		front.columns.append(PackedInt32Array([300, 720]))
		front.burnt.append(PackedInt32Array())
	var body := Body.new(front, 5)
	# Tunnels straight down, some deeper than others, whose dirt has fallen in
	var changes: Array = []
	for i in 14:
		for y in range(320, 390 + i * 37 % 50, 4):
			changes.append({"op": "carve", "x": 500 + i * 15, "y": y, "r": 4})
	changes.append({"op": "settle"})
	for each in changes:
		front.apply(each)
	body.change(changes, front)
	body.stop()
	var tooth := front._ground_at(507)
	_check(tooth == 300 and front._ground_at(500) > 360, "the plane of play is ragged, as the game has it")
	var nearest := body.slices[Body.IN_FRONT - 1]
	var lowest := 0
	for i in range(1, 13):
		lowest = maxi(lowest, nearest._ground_at(Body.BESIDE + 507 + i * 15 - 15))
	_check(lowest - tooth <= 12, "the slope in front begins at the teeth, and not %d under them" % (lowest - tooth))
	# A crater is wider than a slit, and the slope goes down into it as before
	var crater := {"op": "carve", "x": 1000, "y": 300, "r": 60}
	front.falling.clear()
	front.apply(crater)
	body.change([crater], front)
	body.stop()
	_check(nearest._ground_at(Body.BESIDE + 1000) >= 350, "a crater is still a hollow in the slope")
	# Where so much has fallen in that all of the ground is lower, by more here and by less there
	for x in range(200, 440):
		front.columns[x] = PackedInt32Array([365 if x % 40 < 26 else 340, 720])
	front.falling.clear()
	body.change([{"op": "settle"}], front)
	body.stop()
	var behind := body.slices[Body.IN_FRONT]
	var ribs := 0
	for x in range(230, 400):
		ribs = maxi(ribs, absi(behind._ground_at(Body.BESIDE + x + 12) - 2 * behind._ground_at(Body.BESIDE + x) + behind._ground_at(Body.BESIDE + x - 12)))
	_check(ribs <= 6, "the ground behind has no ribs, but some of %d" % ribs)


## In front of a cliff the slope begins at the cliff itself. Where it begins further in, a flat strip of the plane of play is
## left at the edge, which looks like a post.
func _test_cliff() -> void:
	var front := Terrain.new()
	front.height = 720
	for x in 1280:
		front.columns.append(PackedInt32Array([600 if x < 640 else 300, 720]))
		front.burnt.append(PackedInt32Array())
	var body := Body.new(front, 5)
	var nearest := body.slices[Body.IN_FRONT - 1]
	var here := nearest._ground_at(Body.BESIDE + 642)
	_check(here < 560, "the slope in front of a cliff begins at its edge, and is at %d there" % here)


func _check(right: bool, what: String) -> void:
	if not right:
		failed += 1
		printerr("Not so: ", what)
