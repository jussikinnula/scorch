class_name Beams
extends Node2D
## The beams: the red one of a Laser, forked lightning, and the wide blue one that a destroyed tank goes up in. What dirt
## a beam has gone through glows after it. How long each is shown is that of the web game. The Laser and the glowing dirt
## are panes of their own behind the rest (shaders/beam.gdshader).

const LASER_TIME := 0.45
const LIGHTNING_TIME := 0.45
const DEATH_TIME := 2.0
const GLOWS := 1.1
## How long a Laser takes to reach the edge of the field, and how long before its end it starts to thin.
const COMES := 0.07
const THINS := 0.23
## How far the pane reaches beside a beam, how many ways through dirt and how many tanks it can tell, as the shader knows.
const ROOM := 40.0
const PARTS := 16
const TANKS := 10
## How many sparks a tank that a Laser goes through throws.
const SPARKS := 18

var beams: Array[Dictionary] = []


func add(from: Vector2, to: Vector2, weapon: String) -> void:
	var beam := {"from": from, "to": to, "weapon": weapon, "age": 0.0, "time": DEATH_TIME if weapon == "death-beam" else LASER_TIME, "bolts": []}
	if weapon == "lightning":
		beam.time = LIGHTNING_TIME
		beam.bolts.append(_bolt(from, to, 0.16))
		for i in 4:
			var main: PackedVector2Array = beam.bolts[0]
			var start: Vector2 = main[randi_range(main.size() / 6, main.size() * 3 / 4)]
			var reach := (to.y - start.y) * randf_range(0.3, 0.65)
			beam.bolts.append(_bolt(start, start + Vector2(randf_range(-0.8, 0.8) * reach, reach), 0.2))
	else:
		_lay_pane(beam)
	beams.append(beam)


func clear() -> void:
	for beam in beams:
		if beam.has("pane"):
			beam.pane.queue_free()
	beams.clear()
	queue_redraw()


## Where it goes through the dirt and the tanks is worked out once: a beam is gone before what it does changes them.
func _lay_pane(beam: Dictionary) -> void:
	var field: Field = get_parent()
	var pane := ColorRect.new()
	beam.length = length_in(beam.from, beam.to, field.size)
	beam.tanks = _crossed(beam, field.tanks) if beam.weapon != "death-beam" else []
	var parts := crossings(beam.from, beam.to, field.terrain, beam.length)
	parts = parts.slice(0, PARTS)
	pane.size = Vector2(beam.length, 0) + Vector2.ONE * ROOM * 2.0
	pane.pivot_offset = Vector2.ONE * ROOM
	pane.position = beam.from - Vector2.ONE * ROOM
	pane.rotation = (beam.to - beam.from).angle()
	pane.show_behind_parent = true
	pane.mouse_filter = Control.MOUSE_FILTER_IGNORE
	pane.material = field._paint(load("res://shaders/beam.gdshader"))
	var alongs := PackedFloat32Array(beam.tanks.slice(0, TANKS).map(func(each): return each.along))
	var told := {"box": pane.size, "part_count": parts.size(), "tank_count": alongs.size(),
		"plasma": beam.weapon == "death-beam", "aside": 9.0 if beam.weapon == "death-beam" else 0.0, "rock": 5.0 if beam.weapon == "death-beam" else 3.5}
	parts.resize(PARTS)
	alongs.resize(TANKS)
	told.merge({"parts": parts, "tanks": alongs})
	for each in told:
		pane.material.set_shader_parameter(each, told[each])
	beam.pane = pane
	add_child(pane)
	_tell_pane(beam)


func _tell_pane(beam: Dictionary) -> void:
	var is_now := death_at(beam.age) if beam.weapon == "death-beam" else laser_at(beam.age)
	var told := {"reached": beam.length * is_now.x, "wide": is_now.y, "level": is_now.z, "heat": heat_at(beam.age, beam.time), "age": beam.age}
	for each in told:
		beam.pane.material.set_shader_parameter(each, told[each])


## The same of the beam that a destroyed tank goes up in, which flickers a little.
static func death_at(age: float) -> Vector3:
	var left := clampf((DEATH_TIME - age) / 0.42, 0.0, 1.0)
	return Vector3(minf(1.0, age / 0.12), left * (0.95 + 0.05 * sin(age * 60.0)), 1.0 - pow(1.0 - left, 2.0))


## How a Laser is at an age: how much of its way it has come, how wide and how bright it is, each from 0 to 1 (laserAt).
static func laser_at(age: float) -> Vector3:
	if age >= LASER_TIME:
		return Vector3(1, 0, 0)
	var ends := clampf((age - LASER_TIME + THINS) / THINS, 0.0, 1.0)
	var swells := 1.0 + 0.18 * exp(-pow((age - COMES) / 0.07, 2.0))
	return Vector3(pow(minf(1.0, age / COMES), 0.6), swells * pow(1.0 - ends, 1.4) + 0.05 * (1.0 - ends), 1.0 - ends * ends)


## How hot the dirt on the way of a beam is, from 0 to 1 (dirtHeat).
static func heat_at(age: float, time: float) -> float:
	return smoothstep(0.0, 0.12, age) * pow(1.0 - smoothstep(time * 0.6, time + GLOWS, age), 1.3)


## How far a beam goes before it is out of the field.
static func length_in(from: Vector2, to: Vector2, size: Vector2) -> float:
	var way := (to - from).normalized()
	var far := from.distance_to(to)
	for axis in 2:
		if way[axis] != 0.0:
			far = minf(far, ((size[axis] + 24.0 if way[axis] > 0.0 else -24.0) - from[axis]) / way[axis])
	return maxf(0.0, far)


## From how far to how far along it a beam is in dirt.
static func crossings(from: Vector2, to: Vector2, terrain: Terrain, length: float) -> PackedVector2Array:
	var way := (to - from).normalized()
	var parts := PackedVector2Array()
	var began := -1.0
	for step in range(0, int(length) + 2, 2):
		var at := from + way * step
		var x := roundi(at.x)
		var inside := false
		if x >= 0 and x < terrain.columns.size():
			var column := terrain.columns[x]
			for run in range(0, column.size() - 1, 2):
				inside = inside or (at.y >= column[run] and at.y < column[run + 1])
		if inside and began < 0.0:
			began = step
		elif not inside and began >= 0.0:
			parts.append(Vector2(began, step))
			began = -1.0
	if began >= 0.0:
		parts.append(Vector2(began, length))
	return parts


## The tanks whose bodies a beam goes through, but the one that fired it: how far along it, and where.
static func _crossed(beam: Dictionary, all: Array) -> Array:
	var found := []
	for tank in all:
		var half: float = tank.get("width", Field.TANK_WIDTH) / 2.0
		var body := Rect2(tank.x - half, tank.y - Field.TANK_HEIGHT, half * 2.0, Field.TANK_HEIGHT)
		var way: Vector2 = (beam.to - beam.from).normalized()
		var from: Vector2 = beam.from + way * 6.0
		if body.has_point(from):
			continue
		var inside := Geometry2D.intersect_polyline_with_polygon(PackedVector2Array([from, beam.to]), PackedVector2Array([
			body.position, Vector2(body.end.x, body.position.y), body.end, Vector2(body.position.x, body.end.y)]))
		if not inside.is_empty():
			var at: Vector2 = (inside[0][0] + inside[0][-1]) / 2.0
			found.append({"along": beam.from.distance_to(at), "at": at})
	return found


## A line that is broken in the middle again and again, each time by less.
static func _bolt(from: Vector2, to: Vector2, stray: float) -> PackedVector2Array:
	var points := PackedVector2Array([from, to])
	for level in 6:
		var next := PackedVector2Array([points[0]])
		for i in range(1, points.size()):
			var way := points[i] - points[i - 1]
			next.append(points[i - 1] + way * 0.5 + way.orthogonal() * randf_range(-stray, stray))
			next.append(points[i])
		points = next
	return points


func _process(delta: float) -> void:
	if beams.is_empty():
		return
	for beam in beams:
		beam.age += delta
		if beam.has("pane"):
			if beam.age >= beam.time + GLOWS:
				beam.pane.queue_free()
			else:
				_tell_pane(beam)
	beams = beams.filter(func(beam): return beam.age < beam.time + (0.0 if beam.weapon == "lightning" else GLOWS))
	queue_redraw()


## How much of a beam is left, from 1 to 0, and how much of a strike of lightning, which flickers.
static func _left(beam: Dictionary) -> float:
	var left := clampf((beam.time - beam.age) / minf(beam.time, 0.42), 0.0, 1.0)
	return left * (0.55 + 0.45 * absf(sin(beam.age * 40.0))) if beam.weapon == "lightning" else left


func flash() -> float:
	var most := 0.0
	for beam in beams:
		if beam.weapon == "lightning":
			most = maxf(most, _left(beam) * 0.8)
	return most


func lights() -> Array[Dictionary]:
	var made: Array[Dictionary] = []
	for beam in beams:
		var strong := _left(beam)
		if strong <= 0.0:
			continue
		match beam.weapon:
			"lightning":
				made.append({"at": Vector4(beam.to.x, beam.to.y - 20, 560, 7.0 * strong), "color": Color(0.62, 0.72, 1.0)})
				made.append({"at": Vector4(beam.to.x, beam.to.y * 0.4, 700, 2.5 * strong), "color": Color(0.62, 0.72, 1.0)})
			"death-beam":
				for share in [0.35, 0.7, 0.95]:
					var at: Vector2 = beam.from.lerp(beam.to, share)
					made.append({"at": Vector4(at.x, at.y, 300, 1.5 * strong), "color": Color(0.12, 0.3, 1.0)})
			_:
				made.append({"at": Vector4(beam.from.x, beam.from.y, 220, 1.1 * strong), "color": Color(1.0, 0.12, 0.1)})
	return made


func _draw() -> void:
	for beam in beams:
		var left := _left(beam)
		match beam.weapon:
			"lightning":
				for i in beam.bolts.size():
					var thin := 1.0 if i == 0 else 0.45
					draw_polyline(beam.bolts[i], Color(1.2, 1.6, 4.0, 0.22 * left * thin), 9.0 * thin, true)
					draw_polyline(beam.bolts[i], Color(6.0, 6.8, 9.0, left * thin), 2.2 * thin, true)
			"laser":
				_draw_sparks(beam)


## The sparks of the tanks it goes through, each a short streak that falls: mostly on along the beam and up.
func _draw_sparks(beam: Dictionary) -> void:
	var way: Vector2 = (beam.to - beam.from).normalized()
	for tank in beam.tanks:
		var random := RandomNumberGenerator.new()
		random.seed = int(tank.at.x * 131 + tank.at.y * 17)
		for k in SPARKS:
			var began := k * LASER_TIME / SPARKS
			var turn := (random.randf() - 0.5) * 2.4
			var speed := way.rotated(turn) * (70.0 + 120.0 * random.randf()) + Vector2(0, -60)
			var life := 0.22 + 0.32 * random.randf()
			var thick := 0.7 + 0.7 * random.randf()
			var time: float = beam.age - began
			if time < 0.0 or time >= life:
				continue
			var left := 1.0 - time / life
			var at: Vector2 = tank.at + speed * time + Vector2(0, 160.0 * time * time)
			var color := Color(2.2, 0.5 + 0.9 * left, 0.08 + 0.4 * left * left, minf(1.0, left * 2.0))
			draw_line(at, at - (speed + Vector2(0, 320.0 * time)) * 0.03, color, thick, true)
