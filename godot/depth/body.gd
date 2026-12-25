class_name Body
extends RefCounted
## The dirt behind the plane of play: slices that stand behind each other, each a Terrain of its own. The server tells of
## the plane of play only, so what happens behind it is worked out here from the same changes: an explosion is a ball,
## and digs a smaller circle the further behind a slice is. The rest is the same in every slice. It is only seen, and
## nothing in the game is decided by it.
##
## The slices are dug by other threads, so that a large crater does not hold up a frame.

const SLICES := 16
const APART := 10
## How much higher or lower the ground may be at the back, and how far it goes down at the edge there.
const WAVES := 26.0
const DROPS := 46.0
## Behind a crater the ground slides until it is no steeper than this, and no higher over the plane of play. So nothing is
## left standing there that could be taken for the ground that is played on.
const STEP := 14.0
const STEEP := 0.45
const SLIVER := 12

var slices: Array[Terrain] = []
## How high each column was at the start of the round, in the plane of play and then in each slice.
var first: Array[PackedFloat32Array] = []
var pictures: Array[Image] = []
var waiting: Array = []
## How high the plane of play is where it has been dug, for what slides behind it, and 0 far from there.
var now := PackedFloat32Array()
var ahead := PackedFloat32Array()
var working: Array = []
var task := -1


func _init(front: Terrain, seed: int) -> void:
	first.append(tops(front))
	var noise := FastNoiseLite.new()
	noise.seed = seed & 0xffff
	noise.frequency = 0.007
	for i in SLICES:
		var far := (i + 1.0) / SLICES
		var slice := Terrain.new()
		slice.height = front.height
		slice.ceiling = front.ceiling
		slice.burnt.resize(front.columns.size())
		for x in front.columns.size():
			var column := front.columns[x].duplicate()
			var hangs := front._ceiling_of(column)
			if column.size() > hangs:
				# Flat behind a tank, where it stands, and then waves of its own
				var wave := noise.get_noise_2d(x, i * 9.0) * WAVES * smoothstep(0.15, 0.7, far)
				var drop := DROPS * pow(maxf(0.0, far - 0.55) / 0.45, 2.0)
				column[hangs] = clampi(column[hangs] + roundi(wave + drop), column[hangs - 1] + 1 if hangs > 0 else 0, column[hangs + 1] - 1)
			slice.columns.append(column)
		slices.append(slice)
		first.append(tops(slice))
	pictures.resize(SLICES)
	for i in SLICES:
		_paint(i)


static func tops(terrain: Terrain) -> PackedFloat32Array:
	var found := PackedFloat32Array()
	for x in terrain.columns.size():
		found.append(terrain._ground_at(x))
	return found


## A change as it is in a slice that is so far behind, or nothing when it does not come that far.
static func behind(change: Dictionary, far: int) -> Dictionary:
	match change.op:
		"carve", "fill":
			var r := int(change.r)
			if r <= far:
				return {}
			return {"op": change.op, "x": change.x, "y": change.y, "r": floori(sqrt(r * r - far * far))}
		"scorch":
			# What is burnt is told by the plane of play for all of them
			return {}
	return change


func change(changes: Array, front: Terrain) -> void:
	waiting.append_array(changes)
	# A thin sliver that hangs over a crater until it falls does not count
	ahead = PackedFloat32Array()
	for column in front.columns:
		var top := front.height
		for i in range(front._ceiling_of(column), column.size() - 1, 2):
			if column[i + 1] - column[i] >= SLIVER:
				top = column[i]
				break
		ahead.append(top)
	# The sides of a crater slide as well, no steeper than a pixel for a pixel
	for x in ahead.size():
		if ahead[x] <= first[0][x]:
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
	task = WorkerThreadPool.add_group_task(_dig, SLICES, -1, true)


func _dig(i: int) -> void:
	slices[i].falling.clear()
	for each in working:
		var here := behind(each, (i + 1) * APART)
		if not here.is_empty():
			slices[i].apply(here)
	_slide(i)
	_paint(i)


func _slide(i: int) -> void:
	var slice := slices[i]
	var high := STEP + STEEP * (i + 1) * APART
	for x in slice.columns.size():
		var limit := int(now[x] - high)
		var from := slice._ceiling_of(slice.columns[x])
		if slice.columns[x].size() > from and slice.columns[x][from] < limit and not slice.falling.has(x):
			slice.columns[x] = slice.columns[x].slice(0, from) + Terrain._cut(slice.columns[x].slice(from), 0, limit)


func _paint(i: int) -> void:
	pictures[i] = picture(slices[i], first[i + 1])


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
