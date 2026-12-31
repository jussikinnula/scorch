class_name Body
extends RefCounted
## The dirt around the plane of play: slices that stand in front of it and behind it, each a Terrain of its own. The server
## tells of the plane of play only, so what the land is like beside it is worked out here, and dug by the same changes: an
## explosion is a ball, and digs a smaller circle the further behind a slice is. In front everything is dug through to the
## viewer, so that nothing there hides what is played on. It is only seen, and nothing in the game is decided by it.
##
## The slices are dug by other threads, so that a large crater does not hold up a frame.

## Where the slices are, from the viewer inwards. The plane of play, 0, is between them, and is the Terrain of the game.
const DEEP: Array[int] = [320, 250, 190, 140, 100, 65, 38, 18, -12, -24, -36, -48, -60, -72, -84, -96, -110, -125, -145, -170, -205, -250]
const IN_FRONT := 8
## How low the foot of the slopes in front is, in heights of the field: there the eye sees it under the picture.
const FOOT := 0.93
## So far under the field the slopes in front are told.
const UNDER := 400
## How many columns more there are at each side of the field, which are seen behind it.
const BESIDE := 200
## The land behind the last slice is only seen: how far it is told, and in how many rows and columns.
const BEYOND := 1500.0
const ROWS := 40
const COLUMNS := 200
## How far under the top of the field the eye is taken to be, see depth_field.gd.
const FROM := 40.0
## Behind a crater the ground slides until it is no steeper than this, and no higher over the plane of play. So nothing is
## left standing there that could be taken for the ground that is played on.
const STEP := 10.0
const STEEP := 0.18
## The ground curves down behind the plane of play, as on the back of a hill: by this for each pixel behind, squared. So it
## goes out of sight by itself, and is not a wall that is cut off.
const CURVE := 0.0019
const SLIVER := 12
## What a digger or a sandhog has dug is lower or narrower than this. The ground over such a tunnel stands, however thin it
## is, and so does what is behind a shaft.
const TUNNEL := 24
## How many threads work on it. They hold each other up: with 24 the land took 98 ms to make, with 4 of them 24 ms.
const THREADS := 4
## How far the edge of what slides behind the plane of play is rounded off, to each side.
const ROUNDED := 8

var slices: Array[Terrain] = []
## How high each column was at the start of the round, in the plane of play and in each slice.
var level := PackedFloat32Array()
var first: Array[PackedFloat32Array] = []
var pictures: Array[Image] = []
## How high the land behind the slices is.
var beyond: Image
var waiting: Array = []
## How high the plane of play is where it has been dug, for what slides behind it, and 0 far from there.
var now := PackedFloat32Array()
var ahead := PackedFloat32Array()
## How high the plane of play was after the last change.
var stood := PackedFloat32Array()
var working: Array = []
var task := -1
## The plane of play after the changes that are worked on, from which the slopes in front are made.
var played: Array[PackedInt32Array] = []
var shown: Array[PackedInt32Array] = []
## How high the ground of the plane was before what falls now, or nothing when nothing does.
var hung := PackedFloat32Array()
var shown_hung := PackedFloat32Array()
var noise := FastNoiseLite.new()
## The ground, the ceiling and the ground before what falls now, without what is narrow: worked out by the first thread that
## lays a slope, for all of them.
var broad := {}
## Whether what slides behind has been rounded off, by the first thread that needs it.
var rounded := false
var one_at_a_time := Mutex.new()


func _init(front: Terrain, seed: int) -> void:
	level = tops(front)
	stood = level
	noise.seed = seed & 0xffff
	noise.fractal_type = FastNoiseLite.FRACTAL_RIDGED
	noise.fractal_octaves = 4
	noise.fractal_gain = 0.38
	noise.frequency = 0.0021
	slices.resize(DEEP.size())
	first.resize(DEEP.size())
	pictures.resize(DEEP.size())
	var width := front.columns.size() + 2 * BESIDE
	var rows: Array[PackedFloat32Array] = []
	rows.resize(ROWS)
	# The slices are the longer work, so they go first
	var make := func(i: int) -> void:
		if i < DEEP.size():
			_shape(i, front, width)
		else:
			rows[i - DEEP.size()] = _row(i - DEEP.size(), width, front.height)
	WorkerThreadPool.wait_for_group_task_completion(WorkerThreadPool.add_group_task(make, DEEP.size() + ROWS, THREADS, true))
	var heights := PackedFloat32Array()
	for row in rows:
		heights.append_array(row)
	beyond = Image.create_from_data(COLUMNS, ROWS, false, Image.FORMAT_RF, heights.to_byte_array())


## How high the land is in a row behind the last slice.
func _row(row: int, width: int, height: int) -> PackedFloat32Array:
	var land := _land(lerpf(-DEEP[-1], BEYOND, pow(row / (ROWS - 1.0), 1.6)), width, height)
	var heights := PackedFloat32Array()
	for i in COLUMNS:
		heights.append(land[roundi(i * (width - 1) / (COLUMNS - 1.0))])
	return heights


func _shape(i: int, front: Terrain, width: int) -> void:
	if DEEP[i] > 0:
		var made := Terrain.new()
		made.height = front.height
		made.ceiling = front.ceiling
		made.burnt.resize(width)
		slices[i] = made
		_lay(i, front.columns, PackedFloat32Array())
		first[i] = tops(made)
		_paint(i)
		return
	var land := _land(-DEEP[i], width, front.height)
	var slice := Terrain.new()
	slice.height = front.height
	slice.ceiling = front.ceiling
	slice.burnt.resize(width)
	for x in width:
		var column := front.columns[clampi(x - BESIDE, 0, front.columns.size() - 1)].duplicate()
		var hangs := front._ceiling_of(column)
		if column.size() > hangs:
			column[hangs] = clampi(roundi(land[x]), column[hangs - 1] + 1 if hangs > 0 else 0, column[hangs + 1] - 1)
		elif DEEP[i] < 0 and land[x] < front.height - 2:
			column.append_array([roundi(land[x]), front.height])
		slice.columns.append(column)
	slices[i] = slice
	first[i] = tops(slice)
	_paint(i)


## How high the land is so far behind the plane of play. It goes on from the ground there, but the further it is the more it
## is a land of its own: what is steep in the plane of play wears down to slopes, and ridges and valleys rise from it.
func _land(behind: float, width: int, height: int) -> PackedFloat32Array:
	var land := PackedFloat32Array()
	land.resize(width)
	for x in width:
		land[x] = level[clampi(x - BESIDE, 0, level.size() - 1)]
	for i in 3:
		land = _worn(land, int(behind * 0.22))
	var high := 0.2 * clampf(behind - 18.0, 0.0, 400.0)
	# The eye is high, and would see level ground rise to the horizon: so the land goes down, and the sky stays open
	var lowest := FROM + (height * 0.98 - FROM) * (1500.0 + behind) / 1500.0
	for x in width:
		var ridge := noise.get_noise_2d(x, behind * 1.25)
		land[x] = maxf(minf(land[x] + CURVE * behind * behind, lowest) - ridge * high, 40.0)
		if behind <= -DEEP[-1]:
			land[x] = minf(land[x], height - 4.0)
	return land


## In front the land comes down to the viewer, and goes out at the bottom of the picture before the last slice: so it is not
## cut, but where the ground is dug. What is steep in the plane of play wears down to slopes, with spurs and gullies.
func _slope(land: PackedFloat32Array, z: float, height: int, foot_at := FOOT) -> PackedFloat32Array:
	var far: float = DEEP[0]
	var part := z / far
	var reach := int(4.0 + z * 0.2)
	var lower := land.duplicate()
	var last := land.size() - 1
	# Half of it here and half by what is worn below, so that the slope begins at the edge of a cliff and the upright sides
	# of the ledge of a tank are not ragged walls
	for dx: int in [-reach / 2, -reach / 4, reach / 4, reach / 2]:
		for x in land.size():
			lower[x] = maxf(lower[x], land[clampi(x + dx, 0, last)])
	for i in 3:
		lower = _worn(lower, reach / 2)
	# Level at first and then a slope
	var down := part * part / (part + 0.10) * 1.10
	for x in land.size():
		var foot := maxf(height * foot_at, lower[x] + far * 0.5)
		var spur := noise.get_noise_2d(x * 1.6, z * 0.9 + 400.0)
		var y := lerpf(lower[x], foot, down) - spur * 70.0 * part * (1.0 - 0.5 * part)
		# It never stands before the ground that is played on
		lower[x] = clampf(maxf(y, land[x] + z * 0.12), 0.0, height + UNDER - 1.0)
	return lower


## Lays a slice in front anew, from the plane of play as it is now: so a crater runs down the slope as a hollow, and what has
## slid is no wall of splinters. What is open under the ground, as a tunnel, is open to the viewer.
func _lay(i: int, plane: Array[PackedInt32Array], before: PackedFloat32Array) -> void:
	var slice := slices[i]
	var high := slice.height
	var z := float(DEEP[i])
	var width := plane.size() + 2 * BESIDE
	one_at_a_time.lock()
	if broad.is_empty():
		broad = _broad(slice, plane, before)
	one_at_a_time.unlock()
	var ground := _slope(broad.ground, z, high)
	# The ceiling of a cavern goes up to the viewer in the same way
	var roof: PackedFloat32Array = _slope(broad.roof, z, high, 1.1) if broad.hangs else broad.roof
	# While dirt falls in the plane of play, the slope in front sinks with it
	var sinks := PackedFloat32Array() if before.is_empty() else _slope(broad.before, z, high)
	var wider := int(z / 15.0)
	slice.columns.clear()
	for x in width:
		var column := plane[clampi(x - BESIDE, 0, plane.size() - 1)]
		var made := PackedInt32Array()
		var from := slice._ceiling_of(column)
		if from > 0 and roof[x] < high - 1.0:
			made.append_array([0, roundi(high - roof[x])])
		var top := roundi(ground[x])
		for k in range(from + 1, column.size() - 1, 2):
			# A gap in the plane of play
			var over := column[k] - wider
			var under := column[k + 1] + wider
			if over > top:
				made.append_array([top, over])
			top = maxi(top, under)
		# It goes on under the picture, or there would be a step where it goes out of it
		made.append_array([top, high + UNDER])
		slice.columns.append(made)
		if not sinks.is_empty() and roundi(sinks[x]) < top:
			var stands := roundi(sinks[x])
			slice.falling[x] = {"hung": made.slice(0, slice._ceiling_of(made)), "runs": [{"top": stands, "bottom": high + UNDER, "falls": top - stands}]}


## The plane of play as the slopes in front are laid from it. What a digger or a sandhog leaves is ragged in the game itself:
## teeth with slits between them. A slope from the bottom of the slits would leave each tooth standing before it as a wall, so
## it goes on over them. It hides nothing: where the plane has no dirt, what is in front of it is not seen (dirt.gdshader).
static func _broad(like: Terrain, plane: Array[PackedInt32Array], before: PackedFloat32Array) -> Dictionary:
	var high := like.height
	var ground := PackedFloat32Array()
	var roof := PackedFloat32Array()
	var hangs := false
	for column in plane:
		var from := like._ceiling_of(column)
		ground.append(column[from] if column.size() > from else high)
		roof.append(high - column[from - 1] if from > 0 else high)
		hangs = hangs or from > 0
	return {"ground": _wider(_filled(ground)), "roof": _wider(_filled(roof) if hangs else roof), "hangs": hangs,
		"before": _wider(_filled(before))}


## What is narrower than a tunnel is filled: the highest within that width, and then the lowest of those. What is wider, as
## the round bottom of a crater, is left as it is.
static func _filled(land: PackedFloat32Array) -> PackedFloat32Array:
	var filled := land.duplicate()
	for by in [1, 2, 4, 8, 8]:
		for x in filled.size() - by:
			filled[x] = minf(filled[x], filled[x + by])
	for by in [1, 2, 4, 8, 8]:
		for x in range(filled.size() - 1, by - 1, -1):
			filled[x] = maxf(filled[x], filled[x - by])
	return filled


## With the columns beside the field, which are as its first and its last.
static func _wider(land: PackedFloat32Array) -> PackedFloat32Array:
	if land.is_empty():
		return land
	var left := PackedFloat32Array()
	var right := PackedFloat32Array()
	left.resize(BESIDE)
	right.resize(BESIDE)
	left.fill(land[0])
	right.fill(land[-1])
	return left + land + right


## The mean of each place and those beside it.
static func _worn(land: PackedFloat32Array, reach: int) -> PackedFloat32Array:
	if reach < 1:
		return land
	var last := land.size() - 1
	var made := PackedFloat32Array()
	made.resize(land.size())
	var sum := 0.0
	for x in range(-reach, reach + 1):
		sum += land[clampi(x, 0, last)]
	for x in land.size():
		made[x] = sum / (2 * reach + 1)
		sum += land[mini(x + reach + 1, last)] - land[maxi(x - reach, 0)]
	return made


static func tops(terrain: Terrain) -> PackedFloat32Array:
	var found := PackedFloat32Array()
	for x in terrain.columns.size():
		found.append(terrain._ground_at(x))
	return found


## A change as it is in a slice at such a depth behind the plane of play, or nothing when it does not come that far.
static func at_depth(change: Dictionary, z: int) -> Dictionary:
	match change.op:
		"carve", "fill":
			var r := int(change.r)
			if r <= absi(z):
				return {}
			return {"op": change.op, "x": change.x + BESIDE, "y": change.y, "r": floori(sqrt(r * r - z * z))}
		"pour":
			# Only as a round that is on its way is restored: see _risen
			return {"op": "pour", "x": change.x + BESIDE, "amount": change.amount}
		"scorch":
			# What is burnt is told by the plane of play for all of them
			return {}
	return change


## Liquid Dirt lies as high beside the plane of play as in it. Poured into each slice by itself it would fill the shallower
## hollows behind first, and stand there over what is played on: so of what is poured only how much the plane of play has
## risen is told to the slices, and how high it is now.
func _risen(changes: Array, now_at: PackedFloat32Array) -> Array:
	var told := []
	var poured := false
	for each in changes:
		if each.op != "pour":
			told.append(each)
		elif not poured:
			poured = true
			var by := PackedFloat32Array()
			for x in now_at.size():
				by.append(maxf(0.0, stood[x] - now_at[x]))
			told.append({"op": "rise", "by": by, "to": now_at})
	return told


## Raises a slice with the plane of play, but no higher than that is.
func _rise(i: int, change: Dictionary) -> void:
	var slice := slices[i]
	var z := DEEP[i]
	var last: int = change.by.size() - 1
	var lower := CURVE * z * z
	for x in slice.columns.size():
		var at := clampi(x - BESIDE, 0, last)
		var by: float = change.by[at]
		var highest: float = change.to[at]
		# Beside the field it thins out
		by *= 1.0 - absf(x - BESIDE - at) / BESIDE
		if by < 0.5:
			continue
		var ground := slice._ground_at(x)
		var risen := maxi(ground - roundi(by), ceili(highest + lower))
		if risen < ground:
			slice.columns[x] = Terrain._joined(slice.columns[x], risen, ground)


## A round that is restored has all its changes at once: how much each of them raised the ground is not known then.
func change(changes: Array, front: Terrain, restores := false) -> void:
	played = front.columns.duplicate()
	var now_at := tops(front)
	hung = PackedFloat32Array()
	if not front.falling.is_empty():
		hung = now_at.duplicate()
		for x: int in front.falling:
			var fall: Dictionary = front.falling[x]
			if not fall.runs.is_empty():
				hung[x] = minf(hung[x], fall.runs[0].top)
	waiting.append_array(changes if restores else _risen(changes, now_at))
	stood = now_at
	# A thin sliver that hangs over a crater until it falls does not count
	ahead = PackedFloat32Array()
	for column in front.columns:
		var top := front.height
		for i in range(front._ceiling_of(column), column.size() - 1, 2):
			if column[i + 1] - column[i] >= SLIVER or i + 2 < column.size() and column[i + 2] - column[i + 1] < TUNNEL:
				top = column[i]
				break
		ahead.append(top)
	# A shaft is filled
	var filled := _filled(ahead)
	for x in ahead.size():
		if ahead[x] - filled[x] > STEP:
			ahead[x] = filled[x]
	# The sides of a crater slide as well, no steeper than a pixel for a pixel
	for x in ahead.size():
		if ahead[x] <= level[x]:
			ahead[x] = 0.0
	for x in range(1, ahead.size()):
		ahead[x] = maxf(ahead[x], ahead[x - 1] - 1.0)
	for x in range(ahead.size() - 2, -1, -1):
		ahead[x] = maxf(ahead[x], ahead[x + 1] - 1.0)
	_begin()


func _begin() -> void:
	if task >= 0 or waiting.is_empty():
		return
	working = waiting
	waiting = []
	now = ahead
	shown = played
	shown_hung = hung
	broad = {}
	rounded = false
	task = WorkerThreadPool.add_group_task(_dig, DEEP.size(), THREADS, true)


func _dig(i: int) -> void:
	slices[i].falling.clear()
	if DEEP[i] > 0:
		_lay(i, shown, shown_hung)
		_paint(i)
		return
	for each in working:
		var here := at_depth(each, DEEP[i])
		if here.get("op") == "rise":
			_rise(i, here)
		elif not here.is_empty():
			slices[i].apply(here)
	one_at_a_time.lock()
	if not rounded:
		now = _rounded(now)
		rounded = true
	one_at_a_time.unlock()
	_slide(i)
	_paint(i)


## What slides behind ragged ground does not slide in ribs: each place is as low as the mean of the lowest near it, which is
## never higher than it was.
static func _rounded(low: PackedFloat32Array) -> PackedFloat32Array:
	var lowest := low.duplicate()
	for by in [1, 2, 4, ROUNDED - 7]:
		for x in lowest.size() - by:
			lowest[x] = maxf(lowest[x], lowest[x + by])
		for x in range(lowest.size() - 1, by - 1, -1):
			lowest[x] = maxf(lowest[x], lowest[x - by])
	return _worn(lowest, ROUNDED)


func _slide(i: int) -> void:
	var slice := slices[i]
	var high := STEP - STEEP * DEEP[i]
	for x in range(BESIDE, BESIDE + now.size()):
		var limit := int(now[x - BESIDE] - high)
		var from := slice._ceiling_of(slice.columns[x])
		if slice.columns[x].size() <= from or slice.columns[x][from] >= limit:
			continue
		if slice.falling.has(x):
			_slide_falling(slice, x, limit - slice.columns[x][from])
		slice.columns[x] = slice.columns[x].slice(0, from) + Terrain._cut(slice.columns[x].slice(from), 0, limit)


## The column is as it will lie, and what is seen of it is still on its way: as much is taken from the top of that.
static func _slide_falling(slice: Terrain, x: int, much: int) -> void:
	var runs: Array = slice.falling[x].runs
	while much > 0 and not runs.is_empty():
		var taken := mini(much, runs[0].bottom - runs[0].top)
		runs[0].top += taken
		much -= taken
		if runs[0].top >= runs[0].bottom:
			runs.pop_front()
	if runs.is_empty():
		slice.falling.erase(x)


func _paint(i: int) -> void:
	pictures[i] = picture(slices[i], first[i])


## Whether the slices have changed since the last time.
func finished() -> bool:
	if task < 0 or not WorkerThreadPool.is_group_task_completed(task):
		return false
	WorkerThreadPool.wait_for_group_task_completion(task)
	task = -1
	return true


func stop() -> void:
	if task >= 0:
		WorkerThreadPool.wait_for_group_task_completion(task)
	task = -1
	waiting = []


## The slices as a texture of layers, which have to be of one size.
func texture() -> Texture2DArray:
	var rows := 1
	for each in pictures:
		rows = maxi(rows, each.get_height())
	var layers: Array[Image] = []
	for each in pictures:
		if each.get_height() < rows:
			each = each.duplicate()
			each.crop(each.get_width(), rows)
		layers.append(each)
	var made := Texture2DArray.new()
	made.create_from_images(layers)
	return made


## A terrain as a picture: a column of the field is a column of it, and a run a pixel. While dirt falls, it has the runs
## as they were, each with how far it falls: so nothing is worked out or sent again until it lies still.
static func picture(terrain: Terrain, start: PackedFloat32Array) -> Image:
	var width := terrain.columns.size()
	var rows := 1
	for column in terrain.columns:
		rows = maxi(rows, column.size() / 2)
	for each in terrain.falling.values():
		rows = maxi(rows, each.hung.size() / 2 + each.runs.size())
	var values := PackedFloat32Array()
	values.resize(width * rows * 4)
	for x in width:
		var at := x * 4
		values[at + 3] = start[x]
		if terrain.falling.has(x):
			var fall: Dictionary = terrain.falling[x]
			for i in range(0, fall.hung.size() - 1, 2):
				values[at] = fall.hung[i]
				values[at + 1] = fall.hung[i + 1]
				at += width * 4
			for run in fall.runs:
				values[at] = run.top
				values[at + 1] = run.bottom
				values[at + 2] = run.falls
				at += width * 4
			continue
		var column := terrain.columns[x]
		for i in range(0, column.size() - 1, 2):
			values[at] = column[i]
			values[at + 1] = column[i + 1]
			at += width * 4
	return Image.create_from_data(width, rows, false, Image.FORMAT_RGBAF, values.to_byte_array())
