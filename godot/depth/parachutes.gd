class_name Parachutes
extends Node3D
## The parachutes over the tanks that fall slowly: canopies with every other gore in the colour of the player, as in the
## flat field and as large, made by code and lit as the tanks are. One unfolds as its tank begins to fall, and
## when that has landed it sinks behind it and is gone.

const PIXEL := 0.01
## How wide and how high a canopy is, and how high over the tank its hem hangs, in pixels of the field: as in _draw_parachute.
const HALF := 17.0
const HIGH := 9.0
const HANGS := 12.0
const GORES := 12
## In how many seconds it unfolds, and sinks when it is no longer needed.
const OPENS := 0.25
const SINKS := 0.45
const CORD := Color(0.82, 0.82, 0.84)

## By the id of the player: the model, how long it has been open, and how long ago its tank landed, or less than nothing.
var open := {}
## The shapes by the colour of the player: they are made once.
static var made := {}


func clear() -> void:
	for id in open:
		open[id].model.queue_free()
	open.clear()


## Called for each frame, when it is known where the tanks are.
func follow(field: DepthField, delta: float) -> void:
	var hangs := {}
	for tank in field.tanks:
		var id := int(tank.id)
		if not field.falls.get(id, {}).has("parachute") or field.wrecks.is_wreck(id):
			continue
		hangs[id] = true
		if not open.has(id) or open[id].landed >= 0.0:
			if open.has(id):
				open[id].model.queue_free()
			open[id] = {"model": make(Field.COLORS[id % Field.COLORS.size()]), "age": 0.0, "landed": -1.0, "foot": Vector2.ZERO}
			add_child(open[id].model)
		open[id].foot = field.shown_at(tank)
	for id in open.keys():
		var one: Dictionary = open[id]
		one.age += delta
		if not hangs.has(id):
			one.landed = maxf(0.0, one.landed) + delta
			if one.landed >= SINKS:
				one.model.queue_free()
				open.erase(id)
				continue
		var top: Vector2 = one.foot - Vector2(0, Field.TANK_HEIGHT)
		_pose(one, field.place(top))
		Models.shade(one.model, field.light_left(top - Vector2(0, HANGS)))


## It swings from where its cords are fixed. The one that has landed falls together, behind its tank, so as not to hide it.
static func _pose(one: Dictionary, at: Vector3) -> void:
	var opened := smoothstep(0.0, OPENS, one.age)
	var sinks := clampf(one.landed / SINKS, 0.0, 1.0)
	var swings := sin(one.age * 3.8)
	one.model.position = at + Vector3(0, -8.0, -16.0) * PIXEL * sinks
	one.model.rotation = Vector3(0.05 * sin(one.age * 2.9 + 1.0), 0.0, 0.07 * swings + 0.5 * sinks)
	one.model.scale = Vector3(lerpf(0.35, 1.0, opened), lerpf(0.75, 1.0, opened) * lerpf(1.0, 0.12, sinks * sinks), lerpf(0.35, 1.0, opened))


static func make(color: Color) -> Node3D:
	if not made.has(color):
		made[color] = [_canopy(color), _cords()]
	var model := Node3D.new()
	var cloth := Models.paint(Color.WHITE, 0.0, 0.85)
	cloth.vertex_color_use_as_albedo = true
	cloth.vertex_color_is_srgb = true
	cloth.cull_mode = BaseMaterial3D.CULL_DISABLED
	# The sun is behind the field, and shines through it
	cloth.backlight_enabled = true
	cloth.backlight = color.darkened(0.6)
	Models._add(model, made[color][0], cloth, Vector3.ZERO)
	Models._add(model, made[color][1], Models.paint(CORD, 0.0, 0.8, false), Vector3.ZERO)
	return model


## A place on the canopy, in pixels over the tank: how far round it, from gore to gore, and how far up from the hem, from 0
## to 1. The cloth bulges between the seams, and its hem arches up there.
static func _on(round_at: float, up: float) -> Vector3:
	var between := sin(fposmod(round_at, 1.0) * PI)
	var p := up * PI / 2.0
	var r := HALF * cos(p) * lerpf(0.95, 1.0, between)
	var way := Vector2.from_angle(TAU * round_at / GORES)
	return Vector3(way.x * r, HANGS + HIGH * sin(p) + 1.6 * between * pow(1.0 - up, 2.0), way.y * r)


static func _canopy(color: Color) -> ArrayMesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for gore in GORES:
		# Smooth within a gore, with an edge at each seam
		tool.set_smooth_group(gore)
		tool.set_color(color if gore % 2 == 0 else Color(0.88, 0.88, 0.86))
		for i in 6:
			for k in 6:
				var a := gore + i / 6.0
				# The last bit of a gore is just before its seam, where the next begins
				var b := gore + (i + 1) / 6.0 - (0.0001 if i == 5 else 0.0)
				var corners := [_on(a, k / 6.0), _on(b, k / 6.0), _on(b, (k + 1) / 6.0), _on(a, (k + 1) / 6.0)]
				for c in [0, 1, 2, 0, 2, 3]:
					tool.add_vertex(corners[c] * PIXEL)
	tool.generate_normals()
	return tool.commit()


static func _cords() -> ArrayMesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	# From every other seam, or they would be a tangle
	for i in range(0, GORES, 2):
		var to := _on(i, 0.0)
		var from := Vector3(signf(to.x) * 5.0 if absf(to.x) > 1.0 else 0.0, 0.0, clampf(to.z, -4.0, 4.0))
		var way := (to - from).normalized()
		var aside := way.cross(Vector3.BACK).normalized() * 0.26
		var other := way.cross(aside).normalized() * 0.26
		var ring := [aside, -aside * 0.5 + other * 0.87, -aside * 0.5 - other * 0.87]
		for k in 3:
			var a: Vector3 = ring[k]
			var b: Vector3 = ring[(k + 1) % 3]
			for p in [from + a, to + a, to + b, from + a, to + b, from + b]:
				tool.add_vertex(p * PIXEL)
	tool.generate_normals()
	return tool.commit()
