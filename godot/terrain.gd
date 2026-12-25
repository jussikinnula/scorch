class_name Terrain
## The changes of the dirt, as in shared/sim/terrain.ts: the server tells them, and every screen makes the same ones to
## its own copy, so the result must be the same to the pixel. godot/terrain_test.gd checks it.
##
## The dirt is column by column from the left. A column is pairs of y, from the top down: dirt from the first
## (inclusive) to the second (exclusive) of each pair. Only whole numbers are used.

const POUR_REACH := 8
const SCORCH_REACH := 6

var height := 0
var ceiling := false
var columns: Array[PackedInt32Array] = []
var burnt: Array[PackedInt32Array] = []
## The dirt that the last changes let fall, for showing it: by the column, its runs from the top down as they were,
## each with how far it falls and the burnt dirt in it.
var falling := {}


## The terrain of a field as the server tells it: JSON has only floats, so its numbers are made whole.
static func from_json(terrain: Array, marks: Array, field_height: int, has_ceiling: bool) -> Terrain:
	var made := Terrain.new()
	made.height = field_height
	made.ceiling = has_ceiling
	for x in terrain.size():
		made.columns.append(PackedInt32Array(terrain[x]))
		made.burnt.append(PackedInt32Array(marks[x]) if x < marks.size() else PackedInt32Array())
	return made


func apply(change: Dictionary) -> void:
	match change.op:
		"carve":
			_carve(columns, int(change.x), int(change.y), int(change.r))
			_carve(burnt, int(change.x), int(change.y), int(change.r))
		"fill":
			_fill(int(change.x), int(change.y), int(change.r))
		"pour":
			_pour(int(change.x), int(change.amount))
		"scorch":
			_scorch(int(change.x), PackedInt32Array(change.depths))
		"settle":
			_remember_falling()
			_settle_burnt()
			_settle()


## How many numbers of a column are its ceiling.
func _ceiling_of(column: PackedInt32Array) -> int:
	return 2 if ceiling and column.size() >= 2 and column[0] == 0 else 0


func _ground_at(x: int) -> int:
	var from := _ceiling_of(columns[x])
	return columns[x][from] if columns[x].size() > from else height


static func _cut(column: PackedInt32Array, from: int, to: int) -> PackedInt32Array:
	var cut := PackedInt32Array()
	for i in range(0, column.size() - 1, 2):
		if column[i] < from:
			cut.append(column[i])
			cut.append(mini(column[i + 1], from))
		if column[i + 1] > to:
			cut.append(maxi(column[i], to))
			cut.append(column[i + 1])
	return cut


static func _joined(column: PackedInt32Array, from: int, to: int) -> PackedInt32Array:
	var filled := PackedInt32Array()
	var top := from
	var bottom := to
	var placed := false
	for i in range(0, column.size() - 1, 2):
		var run_top := column[i]
		var run_bottom := column[i + 1]
		if run_bottom < top:
			filled.append(run_top)
			filled.append(run_bottom)
		elif run_top > bottom:
			if not placed:
				filled.append(top)
				filled.append(bottom)
			placed = true
			filled.append(run_top)
			filled.append(run_bottom)
		else:
			top = mini(top, run_top)
			bottom = maxi(bottom, run_bottom)
	if not placed:
		filled.append(top)
		filled.append(bottom)
	return filled


static func _carve(target: Array[PackedInt32Array], x: int, y: int, r: int) -> void:
	# A negative index would count from the end here, so the columns are kept to those there are
	for column in range(maxi(0, x - r), mini(target.size(), x + r + 1)):
		var dx := column - x
		var half := floori(sqrt(r * r - dx * dx))
		target[column] = _cut(target[column], y - half, y + half + 1)


func _fill(x: int, y: int, r: int) -> void:
	for column in range(maxi(0, x - r), mini(columns.size(), x + r + 1)):
		var dx := column - x
		var half := floori(sqrt(r * r - dx * dx))
		var from := maxi(0, y - half)
		var to := mini(height, y + half + 1)
		if from < to:
			columns[column] = _joined(columns[column], from, to)


## Whether the surface goes down that way within the reach, with nothing higher than this column before that.
static func _goes_down(tops: PackedInt32Array, from: int, way: int, reach: int) -> bool:
	for k in range(1, reach + 1):
		var next := from + way * k
		if next < 0 or next >= tops.size():
			return true
		if tops[next] < tops[from]:
			return false
		if tops[next] > tops[from]:
			return true
	return false


func _pour(x: int, amount: int) -> void:
	var tops := PackedInt32Array()
	for column in columns.size():
		tops.append(_ground_at(column))
	var before := tops.duplicate()
	var start := clampi(x, 0, tops.size() - 1)
	for pixel in amount:
		var at := start
		var way := 1 if pixel % 2 == 0 else -1
		var gone := false
		for step in 2 * tops.size():
			if not _goes_down(tops, at, way, POUR_REACH):
				if not _goes_down(tops, at, -way, POUR_REACH):
					break
				way = -way
			at += way
			if at < 0 or at >= tops.size():
				gone = true
				break
		if not gone and tops[at] > 0:
			tops[at] -= 1
	for column in tops.size():
		if tops[column] < before[column]:
			columns[column] = _joined(columns[column], tops[column], before[column])


## What of a range of y is in the dirt of a column, as pairs.
static func _in_dirt(column: PackedInt32Array, from: int, to: int) -> PackedInt32Array:
	var inside := PackedInt32Array()
	for i in range(0, column.size() - 1, 2):
		var top := maxi(from, column[i])
		var bottom := mini(to, column[i + 1])
		if top < bottom:
			inside.append(top)
			inside.append(bottom)
	return inside


func _scorch(x: int, depths: PackedInt32Array) -> void:
	for column in range(maxi(0, x - SCORCH_REACH), mini(columns.size(), x + depths.size() + SCORCH_REACH)):
		if columns[column].is_empty():
			continue
		var marked := burnt[column]
		for lies in range(maxi(0, column - SCORCH_REACH), mini(columns.size(), column + SCORCH_REACH + 1)):
			var depth := depths[lies - x] if lies >= x and lies - x < depths.size() else 0
			var from := _ceiling_of(columns[lies])
			if depth <= 0 or columns[lies].size() <= from:
				continue
			var ground := columns[lies][from]
			var inside := _in_dirt(columns[column], ground - depth - SCORCH_REACH, ground + SCORCH_REACH)
			for i in range(0, inside.size(), 2):
				marked = _joined(marked, inside[i], inside[i + 1])
		burnt[column] = marked


## Of each column whose dirt is about to fall: its runs, how far each falls and the marks in it.
func _remember_falling() -> void:
	for x in columns.size():
		var column := columns[x]
		var hangs := _ceiling_of(column)
		var runs: Array[Dictionary] = []
		var lands := height
		for i in range(column.size() - 2, hangs - 1, -2):
			lands -= column[i + 1] - column[i]
			runs.push_front({"top": column[i], "bottom": column[i + 1], "falls": lands - column[i],
				"marks": _in_dirt(burnt[x], column[i], column[i + 1])})
		if not runs.is_empty() and runs[0].falls > 0:
			falling[x] = {"hung": column.slice(0, hangs), "runs": runs}


## A column while its dirt has come down so far: its dirt, and the burnt dirt.
func fallen(x: int, down: int) -> Array[PackedInt32Array]:
	var dirt: PackedInt32Array = falling[x].hung.duplicate()
	var marks := _in_dirt(burnt[x], 0, dirt[1]) if dirt.size() == 2 else PackedInt32Array()
	for run in falling[x].runs:
		var moved := mini(run.falls, down)
		dirt.append(run.top + moved)
		dirt.append(run.bottom + moved)
		for y in run.marks:
			marks.append(y + moved)
	return [dirt, marks]


## Moves the marks down with the dirt they are in: called before the dirt is settled.
func _settle_burnt() -> void:
	for x in burnt.size():
		var marks := burnt[x]
		if marks.is_empty():
			continue
		var hangs := _ceiling_of(columns[x])
		var hung := columns[x].slice(0, hangs)
		var column := columns[x].slice(hangs)
		var moved := PackedInt32Array()
		for i in range(0, marks.size() - 1, 2):
			var inside := _in_dirt(hung, marks[i], marks[i + 1])
			for k in range(0, inside.size(), 2):
				moved = _joined(moved, inside[k], inside[k + 1])
		for i in range(0, marks.size() - 1, 2):
			var inside := _in_dirt(column, marks[i], marks[i + 1])
			for k in range(0, inside.size(), 2):
				# A pixel of dirt lands as high over the bottom as there is dirt at it and under it
				var from := height
				for j in range(0, column.size() - 1, 2):
					from -= maxi(0, column[j + 1] - maxi(inside[k], column[j]))
				moved = _joined(moved, from, from + inside[k + 1] - inside[k])
		burnt[x] = moved


func _settle() -> void:
	for x in columns.size():
		var hangs := _ceiling_of(columns[x])
		var hung := columns[x].slice(0, hangs)
		var column := columns[x].slice(hangs)
		if column.is_empty() or (column.size() == 2 and column[1] == height):
			continue
		var dirt := 0
		for i in range(0, column.size() - 1, 2):
			dirt += column[i + 1] - column[i]
		if dirt <= 0:
			columns[x] = hung
		elif hangs > 0 and height - dirt <= hung[1]:
			# A pile that reaches the ceiling joins it
			columns[x] = PackedInt32Array([0, height])
		else:
			hung.append(height - dirt)
			hung.append(height)
			columns[x] = hung
