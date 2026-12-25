class_name Funky
## The arcs of the bombs that a Funky Bomb throws. The server tells each of them at one or two places, as they are in
## the air for a moment: the way between is worked out from how they fly, as funkyArc in client/components/Field.tsx.
## funky_test.gd compares the two. The numbers are those of shared/sim/shots.ts.

const ORIGINAL_SCALE := 2.0
const ORIGINAL_STEP := 0.0375
const DT := 1.0 / 60.0
## How many steps such a bomb flies between two tellings.
const TELLING := 72
const DEFAULT_GRAVITY := 0.2
const VISCOSITY_PER_STEP := 36.0
const TUNNEL_DEPTH := 20.0
const FIT := 3.0


static func _gravity(field: Dictionary) -> float:
	return field.get("gravity", DEFAULT_GRAVITY) * ORIGINAL_SCALE / (ORIGINAL_STEP * ORIGINAL_STEP)


static func _haste(field: Dictionary) -> float:
	return sqrt(field.get("gravity", DEFAULT_GRAVITY) / DEFAULT_GRAVITY)


static func _up(field: Dictionary, y: float) -> float:
	return maxf(2.0, 8.55 - 0.0184 * maxf(0.0, field.height - y) / ORIGINAL_SCALE) * ORIGINAL_SCALE * _haste(field) / ORIGINAL_STEP


static func _aside(field: Dictionary) -> float:
	return 640.0 / 360.0 * ORIGINAL_SCALE / ORIGINAL_STEP * _haste(field)


static func _keeps(field: Dictionary) -> float:
	var viscosity: float = field.get("viscosity", 0.0)
	return pow(VISCOSITY_PER_STEP / (VISCOSITY_PER_STEP + viscosity), DT / ORIGINAL_STEP) if viscosity > 0.0 else 1.0


## How near a place comes to a way from a step of it on, and at which step: (distance, step).
static func _nearest(way: PackedVector2Array, point: Vector2, start: int, until: int) -> Vector2:
	var best := Vector2(INF, start)
	for k in range(maxi(start, 0), mini(until, way.size() - 1)):
		var piece := way[k + 1] - way[k]
		var along := clampf((point - way[k]).dot(piece) / maxf(piece.length_squared(), 1e-12), 0.0, 1.0)
		var distance := (way[k] + piece * along).distance_to(point)
		if distance < best.x:
			best = Vector2(distance, k + along)
	return best


## How near a way comes to the places one after another and to where the bomb went off, or nothing when it does not.
static func _along(way: PackedVector2Array, middle: PackedVector2Array, end: Vector2, start := 0) -> Dictionary:
	var dug := TUNNEL_DEPTH + FIT
	var step := float(start)
	var worst := 0.0
	var first := -1.0
	for point in middle:
		var near := _nearest(way, point, int(step), way.size())
		if near.x > (dug if point.distance_to(end) <= dug else FIT):
			return {}
		worst = maxf(worst, near.x)
		step = near.y
		if first < 0.0:
			first = near.y
	var last := _nearest(way, end, int(step), way.size())
	if last.x > dug or last.y <= start:
		return {}
	return {"worst": worst, "first": first if first >= 0.0 else last.y, "step": last.y, "off": last.x}


## The arc from where the bomb was thrown through the places it was told at, to the last of them. Empty when they are not
## on the way of such a bomb: it went off a wall, for example.
static func arc(told: PackedVector2Array, field: Dictionary) -> PackedVector2Array:
	if told.size() < 2:
		return PackedVector2Array()
	var from := told[0]
	var end := told[-1]
	var middle := told.slice(1, -1)
	var keeps := _keeps(field)
	var gravity := _gravity(field)
	# How high it is after each step, and how far aside for each pixel a second: the same for every bomb from here
	var heights := PackedFloat64Array([from.y])
	var aside := PackedFloat64Array([0.0])
	var bottom: float = field.height
	for i in range(1, told.size()):
		bottom = maxf(bottom, told[i].y)
	bottom += TUNNEL_DEPTH
	var vy := -_up(field, from.y)
	var speed := 1.0
	var top := from.y
	while (vy <= 0.0 or heights[-1] <= bottom) and heights.size() < 20000:
		speed *= keeps
		vy = vy * keeps + gravity * DT
		heights.append(heights[-1] + vy * DT)
		aside.append(aside[-1] + speed * DT)
		top = minf(top, heights[-1])
	var chosen := {}
	for i in range(1, told.size()):
		for k in _steps_at(heights, told[i].y, top):
			if k <= 0.0:
				continue
			var whole := int(k)
			var vx: float = (told[i].x - from.x) / lerpf(aside[whole], aside[mini(whole + 1, aside.size() - 1)], k - whole)
			if absf(vx) > _aside(field) + 1.0:
				continue
			var way := PackedVector2Array()
			for step in heights.size():
				way.append(Vector2(from.x + vx * aside[step], heights[step]))
			var found := _along(way, middle, end)
			if found.is_empty():
				continue
			found.late = found.first > TELLING + 1
			if not chosen.is_empty():
				var better: bool = not found.late if found.late != chosen.late else \
					found.worst < chosen.worst if found.worst != chosen.worst else found.off < chosen.off
				if not better:
					continue
			chosen = found
			chosen.way = way.slice(0, int(found.step) + 1)
	if chosen.is_empty():
		return _dug_out(told, field)
	var points: PackedVector2Array = chosen.way
	if points[-1] != end:
		points.append(end)
	return points


## The steps at which it is at a height, on its way up and on its way down. A little over the top is the top.
static func _steps_at(heights: PackedFloat64Array, y: float, top: float) -> PackedFloat64Array:
	var found := PackedFloat64Array()
	if y < top:
		if top - y <= FIT:
			found.append(heights.find(top))
		return found
	for k in heights.size() - 1:
		var a := heights[k]
		var b := heights[k + 1]
		if a != b and (a - y) * (b - y) <= 0.0 and b != y:
			found.append(k + (y - a) / (b - a))
	return found


## The way of a bomb that dug itself out of the dirt first: how it flew is found from two places it was told at.
static func _dug_out(told: PackedVector2Array, field: Dictionary) -> PackedVector2Array:
	var from := told[0]
	var end := told[-1]
	var middle := told.slice(1, -1)
	var keeps := _keeps(field)
	var gravity := _gravity(field)
	var bottom: float = field.height
	for i in range(1, told.size()):
		bottom = maxf(bottom, told[i].y)
	bottom += TUNNEL_DEPTH
	var out := 2.0 * TUNNEL_DEPTH + FIT
	var worst := INF
	var points := PackedVector2Array()
	for index in middle.size() - 1:
		var place := middle[index]
		for tellings in range(1, 5):
			var across := 0.0
			var fall := 0.0
			var pulled := 0.0
			for k in range(1, tellings * TELLING + 1):
				pulled = pulled * keeps + gravity * DT
				across += pow(keeps, k) * DT
				fall += pulled * DT
			var vx := (middle[index + 1].x - place.x) / across
			var vy := (middle[index + 1].y - place.y - fall) / across
			if absf(vx) > _aside(field) + 1.0:
				continue
			var x := float(place.x)
			var y := float(place.y)
			var back := PackedVector2Array()
			var speed := Vector2(vx, vy)
			while not (speed.y < 0.0 and y > from.y + out) and back.size() < 20000:
				x -= speed.x * DT
				y -= speed.y * DT
				speed = Vector2(speed.x / keeps, (speed.y - gravity * DT) / keeps)
				back.append(Vector2(x, y))
			back.reverse()
			var placed := back.size()
			var way := back
			way.append(place)
			x = place.x
			y = place.y
			while (vy <= 0.0 or y <= bottom) and way.size() < 40000:
				vx *= keeps
				vy = vy * keeps + gravity * DT
				x += vx * DT
				y += vy * DT
				way.append(Vector2(x, y))
			var start := _nearest(way, from, 0, placed)
			if start.x > out:
				continue
			var found := _along(way, middle.slice(index), end, placed)
			if found.is_empty() or found.worst >= worst:
				continue
			worst = found.worst
			points = PackedVector2Array([from])
			points.append_array(way.slice(ceili(start.y), int(found.step) + 1))
			points.append(end)
	return points
