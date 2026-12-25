class_name Beams
extends Node2D
## The beams: the red one of a Laser, forked lightning, and the wide blue one that a destroyed tank goes up in. What dirt
## a beam has gone through glows after it. How long each is shown is that of the web game.

const LASER_TIME := 0.45
const LIGHTNING_TIME := 0.45
const DEATH_TIME := 2.0
const GLOWS := 1.1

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
	beams.append(beam)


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
				made.append({"at": Vector4(beam.from.x, beam.from.y, 260, 3.0 * strong), "color": Color(1.0, 0.12, 0.1)})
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
			"death-beam":
				_draw_death(beam, left)
			_:
				_draw_laser(beam, left)


func _draw_laser(beam: Dictionary, left: float) -> void:
	var to: Vector2 = beam.from.lerp(beam.to, minf(1.0, beam.age / 0.07))
	_draw_glow(beam, Color(4.0, 0.9, 0.2), 4.0)
	if left <= 0.0:
		return
	draw_line(beam.from, to, Color(3.0, 0.15, 0.25, 0.14 * left), 26.0, true)
	draw_line(beam.from, to, Color(5.0, 0.3, 0.35, 0.4 * left), 9.0 * left, true)
	draw_line(beam.from, to, Color(9.0, 6.0, 6.0, left), 2.0 * left, true)
	draw_circle(beam.from, 7.0 * left, Color(6.0, 1.2, 1.0, 0.7 * left), true, -1.0, true)


## A tube of plasma with a white thread in it and two strands that wind around it.
func _draw_death(beam: Dictionary, left: float) -> void:
	var to: Vector2 = beam.from.lerp(beam.to, minf(1.0, beam.age / 0.12))
	_draw_glow(beam, Color(1.0, 1.4, 5.0), 9.0)
	if left <= 0.0:
		return
	var flicker := 0.9 + 0.1 * sin(beam.age * 60.0)
	draw_line(beam.from, to, Color(0.05, 0.2, 1.6, 0.16 * left), 40.0 * left, true)
	draw_line(beam.from, to, Color(0.05, 0.3, 2.2, 0.75 * left * flicker), 16.0 * left, true)
	draw_line(beam.from, to, Color(1.6, 2.2, 4.0, left), 3.5 * left * flicker, true)
	for phase in [0.0, PI]:
		var strand := PackedVector2Array()
		for y in range(int(beam.from.y), int(to.y), 6):
			strand.append(Vector2(beam.from.x + sin(y / 108.0 * TAU + beam.age * TAU + phase) * 13.5 * left, y))
		if strand.size() > 1:
			draw_polyline(strand, Color(0.3, 1.0, 3.6, 0.8 * left), 1.5, true)


## The dirt beside the way of the beam is hot, and cools.
func _draw_glow(beam: Dictionary, color: Color, wide: float) -> void:
	var heat := clampf(1.0 - (beam.age - beam.time * 0.5) / (beam.time * 0.5 + GLOWS), 0.0, 1.0)
	var terrain: Terrain = get_parent().terrain
	var steps := int(beam.from.distance_to(beam.to) / 5.0)
	var side: Vector2 = (beam.to - beam.from).normalized().orthogonal() * wide
	for i in steps:
		var at: Vector2 = beam.from.lerp(beam.to, float(i) / steps)
		for edge in [at + side, at - side]:
			var x := int(edge.x)
			if x < 0 or x >= terrain.columns.size() or edge.y < 0:
				continue
			var column: PackedInt32Array = terrain.columns[x]
			for run in range(0, column.size(), 2):
				if edge.y >= column[run] and edge.y < column[run + 1]:
					draw_circle(edge, 3.0, Color(color.r, color.g, color.b, 0.5 * heat * heat))
					break
