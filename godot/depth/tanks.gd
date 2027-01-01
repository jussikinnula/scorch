class_name Tanks
## The tanks as models, made by code after real ones: a T-34/85, a Tiger I for the heavy one, a Puma for the car, an
## Sd.Kfz. 251 for the half-track, the turret of a Panther on concrete for the bunker, and an anti-aircraft tank on the
## hull of a Panzer IV for the triple. The hovercraft is of our own. They have tracks of links around their wheels, a hull of sloped plates, and a turret that turns
## to the side it aims to. The hull stands a little askew, so that its front and its side are both seen, and is made
## shorter for that: what is seen of it is as wide as the tank is in the game. The gun turns in the plane of play, around the
## same point as the flat one, and is as long. The sizes are in pixels of the field, and x is forwards.

const PIXEL := 0.01
## How deep a tank is, and how far its front is turned to the viewer.
const DEPTH := 13.0
const ASKEW := 0.4
const TRACK := 3.3
## How wide each type is in the game (TANK_WIDTHS in shared/sim/field.ts), to have its shape ready.
const WIDTHS := {"tank": 28.0, "heavy": 34.0, "car": 34.0, "halftrack": 28.0, "hover": 28.0, "bunker": 22.0, "triple": 28.0}
## The height of the deck that the turret stands on.
const DECK := 7.6
## What the paint of the lower parts is darkened to by dust and shade.
const DIRT := Color(0.66, 0.58, 0.48)

## The shapes of each type and width, by what they are painted with: they are made once.
static var made := {}
static var camouflage: ImageTexture


## Shapes put together, one mesh for each paint.
class Parts:
	var groups := {}

	func add(paint: String, arrays: Array, at := Vector3.ZERO, turn := Basis.IDENTITY) -> void:
		var points: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
		var normals: PackedVector3Array = arrays[Mesh.ARRAY_NORMAL]
		var group: Array = groups.get_or_add(paint, [PackedVector3Array(), PackedVector3Array(), PackedInt32Array()])
		var from: int = group[0].size()
		for i in points.size():
			group[0].append(turn * points[i] + at * PIXEL)
			group[1].append((turn * normals[i]).normalized())
		if arrays[Mesh.ARRAY_INDEX] == null:
			for i in points.size():
				group[2].append(from + i)
		else:
			for i in arrays[Mesh.ARRAY_INDEX]:
				group[2].append(from + i)

	## With grounded the lower parts are dusty, and what faces down is darker.
	func arrays(grounded: bool) -> Dictionary:
		var all := {}
		for paint in groups:
			var colors := PackedColorArray()
			for i in groups[paint][0].size():
				var clean := smoothstep(1.0, DECK, groups[paint][0][i].y / PIXEL) if grounded else 1.0
				colors.append(DIRT.lerp(Color.WHITE, clean * clampf(1.0 + groups[paint][1][i].y * 0.6, 0.4, 1.0)))
			var arrays := []
			arrays.resize(Mesh.ARRAY_MAX)
			arrays[Mesh.ARRAY_VERTEX] = groups[paint][0]
			arrays[Mesh.ARRAY_NORMAL] = groups[paint][1]
			arrays[Mesh.ARRAY_COLOR] = colors
			arrays[Mesh.ARRAY_INDEX] = groups[paint][2]
			all[paint] = arrays
		return all

	func box(paint: String, size: Vector3, at: Vector3, turn := Basis.IDENTITY) -> void:
		add(paint, Tanks._box(size * PIXEL), at, turn)

	## A round bar, along z when it is not turned: the radius at both ends.
	func bar(paint: String, r: float, long: float, at: Vector3, way := Vector3.BACK, r_end := -1.0, sides := 18) -> void:
		add(paint, Tanks._bar(r * PIXEL, (r if r_end < 0.0 else r_end) * PIXEL, long * PIXEL, sides), at, Basis(Quaternion(Vector3.UP, way)))

	func ball(paint: String, size: Vector3, at: Vector3, half := false) -> void:
		add(paint, Tanks._ball(PIXEL, half), at, Basis.from_scale(size))

	## A side view with a depth.
	func plate(paint: String, outline: Array, deep: float, at := Vector3.ZERO, cut := 0.3) -> void:
		add(paint, Models.slab_arrays(PackedVector2Array(outline), deep, cut), at)

	## Rings above each other, from the lowest, with flat plates between them: each is its height and its outline from above,
	## one half of it (x forwards, z to the side), which is mirrored.
	func armour(paint: String, rings: Array, at := Vector3.ZERO) -> void:
		var whole: Array = []
		for ring in rings:
			var points := PackedVector3Array()
			for p in ring[1]:
				points.append(Vector3(p.x, ring[0], p.y) * PIXEL)
			for i in range(ring[1].size() - 1, -1, -1):
				points.append(Vector3(ring[1][i].x, ring[0], -ring[1][i].y) * PIXEL)
			whole.append(points)
		var count: int = whole[0].size()
		var tool := SurfaceTool.new()
		tool.begin(Mesh.PRIMITIVE_TRIANGLES)
		tool.set_smooth_group(-1)
		var face := func(a: Vector3, b: Vector3, c: Vector3, out: Vector3) -> void:
			var flip := (c - a).cross(b - a).dot(out) < 0.0
			for p in ([a, c, b] if flip else [a, b, c]):
				tool.add_vertex(p)
		for r in whole.size() - 1:
			var middle: Vector3 = (whole[r][0] + whole[r][count / 2]) / 2.0
			for i in count:
				var k := (i + 1) % count
				var out: Vector3 = (whole[r][i] + whole[r][k]) / 2.0 - Vector3(middle.x, whole[r][0].y, 0.0)
				face.call(whole[r][i], whole[r][k], whole[r + 1][k], out)
				face.call(whole[r][i], whole[r + 1][k], whole[r + 1][i], out)
		for i in range(1, count - 1):
			face.call(whole[-1][0], whole[-1][i], whole[-1][i + 1], Vector3.UP)
			face.call(whole[0][0], whole[0][i], whole[0][i + 1], Vector3.DOWN)
		tool.generate_normals()
		add(paint, tool.commit_to_arrays(), at)


## The shapes take up to a tenth of a second to make, so another thread makes them while the menu is open.
static var making := -1
## The camouflage as the thread has made it.
static var painted: Image


static func prepare() -> void:
	if making < 0 and made.is_empty():
		making = WorkerThreadPool.add_task(func():
			painted = _camouflage()
			for type in Field.TYPES:
				made["%s %s" % [type, WIDTHS[type]]] = _shapes(type, WIDTHS[type]))


static func _wait() -> void:
	if making >= 0:
		WorkerThreadPool.wait_for_task_completion(making)
		making = -1


static func make(type: String, wide: float, color: Color, alive: bool, faces: float) -> Node3D:
	_wait()
	var key := "%s %s" % [type, float(wide)]
	if not made.has(key):
		made[key] = _shapes(type, wide)
	var paints := _paints(color, alive)
	var tank := Node3D.new()
	for part in ["Hull", "Turret", "Gun"]:
		var node := Node3D.new()
		node.name = part
		tank.add_child(node)
		for paint in made[key][part]:
			var shape := MeshInstance3D.new()
			# The thread that draws makes the mesh, the first time a tank of its kind is seen
			if made[key][part][paint] is Array:
				var mesh := ArrayMesh.new()
				mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, made[key][part][paint])
				made[key][part][paint] = mesh
			shape.mesh = made[key][part][paint]
			shape.material_override = paints[paint]
			node.add_child(shape)
	tank.get_node("Hull").rotation.y = -ASKEW if faces > 0.0 else PI + ASKEW
	tank.get_node("Turret").position.y = _deck(type) * PIXEL
	tank.get_node("Gun").position.y = pivot(type) * PIXEL
	tank.set_meta("alive", alive)
	return tank


## What is left of a tank (Wrecks.RUINS): burnt out, blown open or fallen in, without its turret when that flew off.
static func wreck(type: String, wide: float, color: Color, look: String, turret: bool, angle: float, faces: float, own: int) -> Node3D:
	var ruin: Dictionary = Wrecks.RUINS[look]
	var tank := make(type, wide, Wrecks.burnt_color(color, ruin.burnt), false, faces)
	var hull: Node3D = tank.get_node("Hull")
	var way := -1.0 if angle > 90 else 1.0
	hull.scale.y = ruin.stands
	hull.rotation.z = {"burnt": 0.02, "open": -0.03, "heap": 0.09}[look] * faces
	var deck := _deck(type) * float(ruin.stands)
	var iron := _paints(Color(0.12, 0.1, 0.09), false)
	if turret:
		var tips := deg_to_rad(ruin.tip) * -way
		var at := Vector3(ruin.slid.x * way, deck - ruin.slid.y * 0.7, 0.8) * PIXEL
		tank.get_node("Turret").transform = Transform3D(Basis(Vector3.BACK, tips) * Basis(Vector3.UP, 0.0 if way > 0.0 else PI), at)
		tank.get_node("Gun").position = at + Basis(Vector3.BACK, tips) * Vector3(0, pivot(type) - _deck(type), 0) * PIXEL
		tank.get_node("Gun").rotation.z = -deg_to_rad(ruin.down) if way > 0.0 else PI + deg_to_rad(ruin.down)
		tank.get_node("Gun").scale.x = ruin.left
	else:
		for part in ["Turret", "Gun"]:
			tank.get_node(part).free()
	if turret and look == "burnt":
		return tank
	# The hole where it was torn, and the plates bent out around it
	var torn := Parts.new()
	torn.bar("rubber", 3.6, 0.5, Vector3(0, deck + 0.1, 0), Vector3.UP)
	for i in 9:
		var turn := TAU * (i + 0.6 * Land.chance(own, i, 1, 53)) / 9.0
		var high := 1.0 + 2.4 * Land.chance(own, i, 2, 53)
		var out := Vector3(cos(turn), 0, sin(turn))
		torn.box("coat", Vector3(2.2, high, 0.28), Vector3(0, deck + high * 0.35, 0) + out * 3.9,
			Basis(Vector3.UP, PI / 2.0 - turn) * Basis(Vector3.RIGHT, 0.5 * Land.chance(own, i, 3, 53)) * Basis(Vector3.BACK, 0.6 * (Land.chance(own, i, 4, 53) - 0.5)))
	_put(torn, tank, iron)
	return tank


static func _put(parts: Parts, to: Node3D, paints: Dictionary) -> void:
	var arrays := parts.arrays(false)
	for paint in arrays:
		var shape := MeshInstance3D.new()
		var mesh := ArrayMesh.new()
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays[paint])
		shape.mesh = mesh
		shape.material_override = paints[paint]
		to.add_child(shape)


## The turret with its gun, which flies from a tank and turns around its middle, or a torn plate.
static func bit(type: String, wide: float, color: Color, of: Dictionary) -> Node3D:
	var burnt := Wrecks.burnt_color(color, 0.8)
	if not of.turret:
		var made := Node3D.new()
		var plate := MeshInstance3D.new()
		plate.mesh = Models.slab(Wrecks.plate(of), 0.45, 0.1)
		plate.material_override = Models.paint(burnt.lightened(0.05), 0.3, 0.7, false)
		plate.material_override.cull_mode = BaseMaterial3D.CULL_DISABLED
		made.add_child(plate)
		return made
	var tank := make(type, wide, burnt, false, 1.0)
	tank.get_node("Hull").free()
	tank.get_node("Turret").position = Vector3(0, -2.4, 0) * PIXEL
	tank.get_node("Gun").position = Vector3(0, pivot(type) - _deck(type) - 2.4, 0) * PIXEL
	if of.way < 0.0:
		tank.get_node("Turret").rotation.y = PI
		tank.get_node("Gun").rotation.y = PI
	return tank


## The snow that has come to lie on a wreck, from 0 to 1: on what of it faces up.
static func snow_on(model: Node3D, lies: float) -> void:
	if absf(model.get_meta("snow", 0.0) - lies) < 0.03:
		return
	model.set_meta("snow", lies)
	var over: ShaderMaterial = model.get_meta("white") if model.has_meta("white") else null
	if over == null:
		over = ShaderMaterial.new()
		over.shader = load("res://depth/white.gdshader")
		model.set_meta("white", over)
		for each in model.find_children("*", "MeshInstance3D", true, false):
			each.material_overlay = over
	over.set_shader_parameter("lies", lies)


## Whether some of a tank or of its gun is in the dirt of the plane of play.
static func is_covered(terrain: Terrain, foot: Vector2, type: String, wide: float, angle: float) -> bool:
	var places: Array[Vector2] = []
	# Its feet are in the ground on any slope, so it is asked from over them
	for x in [-0.5, -0.25, 0.0, 0.25, 0.5]:
		places.append(foot + Vector2(wide * x, -DECK / 2.0))
	places.append(foot + Vector2(0, -Field.TANK_HEIGHT))
	for part in [0.5, 0.75, 1.0]:
		places.append(foot + Vector2(0, -pivot(type)) + Vector2.from_angle(-deg_to_rad(angle)) * Field.TURRET_LENGTH * part)
	for each in places:
		var x := floori(each.x)
		if x < 0 or x >= terrain.columns.size():
			continue
		var column := terrain.columns[x]
		for i in range(0, column.size() - 1, 2):
			if each.y >= column[i] and each.y < column[i + 1]:
				return true
	return false


## The original and the flat field draw a tank that is buried over the dirt, as any other. Here what the dirt hides of it is
## drawn faintly through that, in the colour of its player: it is found, but it is plain that it is buried.
static func show_through(tank: Node3D, covered: bool, color: Color) -> void:
	if tank.get_meta("covered", false) == covered:
		return
	tank.set_meta("covered", covered)
	var through: ShaderMaterial = null
	if covered:
		through = ShaderMaterial.new()
		through.shader = load("res://depth/buried.gdshader")
		# After all else that is seen through: smoke, flames and shields
		through.render_priority = Material.RENDER_PRIORITY_MAX - 2
		var last := through
		for edge in [true, false]:
			last.next_pass = ShaderMaterial.new()
			last.next_pass.shader = load("res://depth/buried_seen.gdshader")
			last.next_pass.render_priority = last.render_priority + 1
			last = last.next_pass
			last.set_shader_parameter("edge_only", edge)
			last.set_shader_parameter("color", color)
	for each in tank.find_children("*", "MeshInstance3D", true, false):
		each.material_overlay = through


## How high the gun turns, as in the flat field.
static func pivot(type: String) -> float:
	var body: Array = Field.TYPES.get(type, Field.TYPES.tank)
	return body[1] + body[4] * 0.35


static func _deck(type: String) -> float:
	return 5.0 if type == "bunker" else DECK


## The turret looks to the side the gun aims to, and turns through the front as the gun goes over the top.
static func aim(tank: Node3D, angle: float) -> void:
	tank.get_node("Gun").rotation.z = deg_to_rad(angle)
	if tank.get_meta("alive"):
		tank.get_node("Turret").rotation.y = -PI * smoothstep(78.0, 102.0, angle)


## Matt dark paint in a dull shade of the colour of the player, with patches of a darker one, as on a real tank. The bright
## colour is only on the bands that tell whose the tank is.
static func _paints(color: Color, alive: bool) -> Dictionary:
	if camouflage == null:
		camouflage = ImageTexture.create_from_image(painted if painted != null else _camouflage())
	var olive := Color(0.45, 0.45, 0.34)
	var coat := Color.from_hsv(color.h, color.s * 0.58, minf(color.v, 0.9) * 0.8).lerp(olive, 0.3) if alive else color
	var grey := Color(0.34, 0.34, 0.31) if alive else Color(0.13, 0.11, 0.1)
	var all := {
		"coat": _paint(coat, 0.05, 0.78, true), "dark": _paint(coat.lerp(grey, 0.35), 0.05, 0.8), "kit": _paint(grey, 0.25, 0.7),
		"track": _paint(Color(0.42, 0.37, 0.31), 0.4, 0.6), "rubber": _paint(Color(0.18, 0.175, 0.17), 0.0, 0.92),
		"steel": _paint(Color(0.4, 0.4, 0.41), 0.6, 0.45), "concrete": _paint(Color(0.6, 0.58, 0.53), 0.0, 0.95),
		"glass": _paint(Color(0.12, 0.2, 0.26), 0.6, 0.12), "lamp": _paint(Color(1.0, 0.94, 0.78), 0.0, 0.3), "glow": _paint(Color(0.35, 0.75, 1.0), 0.0, 0.4),
		"mark": _paint(color, 0.0, 0.7)
	}
	if alive:
		for each in [["coat", 0.12], ["dark", 0.08], ["lamp", 0.5], ["glow", 1.0], ["mark", 0.2]]:
			var paint: StandardMaterial3D = all[each[0]]
			paint.emission_enabled = true
			paint.emission = paint.albedo_color
			paint.emission_energy_multiplier = each[1]
	return all


## Patches with an edge, and worn spots in both.
static func _camouflage() -> Image:
	var patches := FastNoiseLite.new()
	patches.seed = 5
	patches.frequency = 0.017
	patches.fractal_octaves = 2
	var spots := FastNoiseLite.new()
	spots.frequency = 0.07
	var a := patches.get_seamless_image(256, 256)
	var b := spots.get_seamless_image(256, 256)
	var image := Image.create(256, 256, true, Image.FORMAT_RGB8)
	for y in 256:
		for x in 256:
			var dark := lerpf(1.0, 0.48, smoothstep(0.5, 0.54, a.get_pixel(x, y).r))
			var worn := lerpf(0.82, 1.08, b.get_pixel(x, y).r)
			image.set_pixel(x, y, Color(dark * worn, dark * worn * 0.99, dark * worn * 0.96))
	image.generate_mipmaps()
	return image


static func _paint(color: Color, metal: float, rough: float, patches := false) -> StandardMaterial3D:
	var paint := Models.paint(color, metal, rough, false)
	paint.rim = 0.15
	paint.vertex_color_use_as_albedo = true
	if patches:
		paint.albedo_texture = camouflage
		paint.uv1_triplanar = true
		paint.uv1_scale = Vector3.ONE * 3.0
	return paint


static func _arrays(points: PackedVector3Array, normals: PackedVector3Array, corners: PackedInt32Array) -> Array:
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = points
	arrays[Mesh.ARRAY_NORMAL] = normals
	arrays[Mesh.ARRAY_INDEX] = corners
	return arrays


static func _box(size: Vector3) -> Array:
	var points := PackedVector3Array()
	var normals := PackedVector3Array()
	var corners := PackedInt32Array()
	for out: Vector3 in [Vector3.RIGHT, Vector3.LEFT, Vector3.UP, Vector3.DOWN, Vector3.BACK, Vector3.FORWARD]:
		var a := Vector3(out.y, out.z, out.x)
		var b := out.cross(a)
		var from := points.size()
		for each: Vector3 in [out - a - b, out - a + b, out + a + b, out + a - b]:
			points.append(each * size / 2.0)
			normals.append(out)
		corners.append_array([from, from + 1, from + 2, from, from + 2, from + 3])
	return _arrays(points, normals, corners)


## A round bar along y, with its two ends.
static func _bar(r: float, r_end: float, long: float, sides: int) -> Array:
	var points := PackedVector3Array()
	var normals := PackedVector3Array()
	var corners := PackedInt32Array()
	for i in sides + 1:
		var way := Vector2.from_angle(TAU * i / sides)
		var out := Vector3(way.x, (r - r_end) / long, way.y).normalized()
		points.append_array([Vector3(way.x * r, -long / 2.0, way.y * r), Vector3(way.x * r_end, long / 2.0, way.y * r_end)])
		normals.append_array([out, out])
		if i > 0:
			var at := i * 2
			corners.append_array([at - 2, at, at + 1, at - 2, at + 1, at - 1])
	for end in [[-long / 2.0, r, Vector3.DOWN], [long / 2.0, r_end, Vector3.UP]]:
		var from := points.size()
		for i in sides:
			var way: Vector2 = Vector2.from_angle(TAU * i / sides) * end[1]
			points.append(Vector3(way.x, end[0], way.y))
			normals.append(end[2])
			if i > 1:
				corners.append_array([from, from + i, from + i - 1] if end[0] < 0.0 else [from, from + i - 1, from + i])
	return _arrays(points, normals, corners)


static func _ball(r: float, half: bool) -> Array:
	var points := PackedVector3Array()
	var corners := PackedInt32Array()
	var normals := PackedVector3Array()
	for ring in 9:
		var down := (PI / 2.0 if half else PI) * ring / 8.0
		for i in 25:
			var out := Vector3(sin(down) * cos(TAU * i / 24.0), cos(down), sin(down) * sin(TAU * i / 24.0))
			points.append(out * r)
			normals.append(out)
			if ring > 0 and i > 0:
				var at := ring * 25 + i
				corners.append_array([at - 26, at - 25, at, at - 26, at, at - 1])
	return _arrays(points, normals, corners)


static func _shapes(type: String, wide: float) -> Dictionary:
	var body: Array = Field.TYPES.get(type, Field.TYPES.tank)
	var hull := Parts.new()
	# Askew its side and its front are seen beside each other: together they are as wide as the tank
	var half: float = (wide - DEPTH * sin(ASKEW)) / cos(ASKEW) / 2.0
	match type:
		"car":
			_car(hull, half)
		"halftrack":
			_halftrack(hull, half)
		"hover":
			_hover(hull, half)
		"bunker":
			_bunker(hull, half)
		"heavy":
			_tiger(hull, half)
		"triple":
			_panzer(hull, half)
		_:
			_t34(hull, half)
	var turret := Parts.new()
	_turret(turret, type, body[1] + body[4] - _deck(type), pivot(type) - _deck(type))
	var gun := Parts.new()
	for side in ([-1.0, 0.0, 1.0] if type == "triple" else [0.0]):
		_gun(gun, type, side)
	return {"Hull": hull.arrays(true), "Turret": turret.arrays(false), "Gun": gun.arrays(false)}


## A track from x to x: links around a wheel that drives it behind, one that leads it in front, and those it rolls on.
static func _track(to: Parts, from: float, until: float, z: float, count: int, r: float, laps := false) -> void:
	var wheels: Array = [[from + 1.8, 3.7, 1.4], [until - 1.75, 3.7, 1.4]]
	for i in count:
		wheels.append([lerpf(from + 2.9 + r, until - 2.9 - r, i / (count - 1.0)), r + 0.55, r])
	var points := PackedVector2Array()
	for each in wheels.size():
		var wheel: Array = wheels[each]
		for i in 16:
			points.append(Vector2(wheel[0], wheel[1]) + Vector2.from_angle(TAU * i / 16.0) * (wheel[2] + 0.25))
		if laps and each % 2 == 1 and each > 1:
			# Every other one runs further in
			to.bar("rubber", wheel[2], TRACK - 1.7, Vector3(wheel[0], wheel[1], z))
			for side in [-1.0, 1.0]:
				to.bar("dark", wheel[2] * 0.82, 0.3, Vector3(wheel[0], wheel[1], z + side * (TRACK / 2.0 - 0.8)))
			continue
		to.bar("rubber", wheel[2], TRACK - 0.9, Vector3(wheel[0], wheel[1], z))
		for side in [-1.0, 1.0]:
			to.bar("dark", wheel[2] * 0.82, 0.4, Vector3(wheel[0], wheel[1], z + side * (TRACK / 2.0 - 0.4)))
			to.bar("kit", wheel[2] * 0.3, 0.5, Vector3(wheel[0], wheel[1], z + side * (TRACK / 2.0 - 0.3)))
	var loop := Geometry2D.convex_hull(points)
	var long := 0.0
	for i in loop.size() - 1:
		long += loop[i].distance_to(loop[i + 1])
	var links := roundi(long / 1.05)
	var step := long / links
	var at := 0.0
	var next := 0.0
	for i in loop.size() - 1:
		var part := loop[i].distance_to(loop[i + 1])
		while next <= at + part and next < long - 0.01:
			var p := loop[i].lerp(loop[i + 1], (next - at) / part)
			var turn := Basis(Vector3.BACK, (loop[i + 1] - loop[i]).angle())
			to.box("track", Vector3(step * 0.7, 0.5, TRACK), Vector3(p.x, p.y, z), turn)
			to.box("rubber", Vector3(step, 0.28, TRACK * 0.84), Vector3(p.x, p.y, z), turn)
			next += step
		at += part


## Wide and low, with every side of the hull sloped, five large wheels and drums of fuel.
static func _t34(to: Parts, half: float) -> void:
	var side := (DEPTH - TRACK) / 2.0
	var inner := DEPTH / 2.0 - TRACK
	var edge := DEPTH / 2.0
	for z in [-side, side]:
		_track(to, -half, half, z, 5, 1.75)
	to.plate("dark", [Vector2(-half + 1.6, 1.7), Vector2(half - 3.4, 1.7), Vector2(half - 0.4, 4.7), Vector2(half - 0.8, 5.4), Vector2(-half + 0.4, 5.4), Vector2(-half + 0.4, 3.6)], inner * 2.0 + 0.2)
	to.armour("coat", [
		[5.1, [Vector2(half - 0.1, inner + 0.3), Vector2(half - 1.0, edge - 0.2), Vector2(-half + 0.2, edge - 0.2)]],
		[5.4, [Vector2(half - 0.3, inner + 0.3), Vector2(half - 1.3, edge - 0.2), Vector2(-half + 0.3, edge - 0.2)]],
		[DECK, [Vector2(half * 0.44, inner + 0.2), Vector2(half * 0.42, inner + 0.9), Vector2(-half + 2.0, inner + 0.9)]]])
	for z in [-1.0, 1.0]:
		# The fenders stand out over the tracks, and on them the drums and a box of tools
		to.box("dark", Vector3(half * 2.0 - 1.4, 0.2, 1.7), Vector3(-0.3, 5.45, z * (edge - 0.85)))
		to.box("dark", Vector3(1.9, 0.2, TRACK), Vector3(half - 0.9, 5.1, z * side), Basis(Vector3.BACK, -0.5))
		for x in [-half * 0.72, -half * 0.28]:
			to.bar("coat", 0.75, half * 0.38, Vector3(x, 6.35, z * (edge - 0.95)), Vector3.RIGHT)
			for i in [-1.0, 1.0]:
				to.bar("kit", 0.8, 0.22, Vector3(x + i * half * 0.12, 6.35, z * (edge - 0.95)), Vector3.RIGHT)
		to.box("kit", Vector3(half * 0.36, 0.7, 0.8), Vector3(half * 0.22, 5.95, z * (edge - 0.8)))
		to.bar("kit", 0.45, 1.4, Vector3(-half + 0.5, 6.2, z * 1.4), Vector3(-1.0, 0.25, 0.0).normalized())
		to.bar("steel", 0.2, 0.6, Vector3(half - 0.2, 4.6, z * 1.7), Vector3.RIGHT)
	# The hatch of the driver and the gun beside it, on the slope
	to.box("dark", Vector3(1.8, 0.25, 2.0), Vector3(half * 0.68, 6.55, -1.3), Basis(Vector3.BACK, -0.38))
	to.ball("dark", Vector3(0.7, 0.7, 0.7), Vector3(half * 0.7, 6.4, 1.6))
	to.ball("lamp", Vector3(0.35, 0.4, 0.4), Vector3(half * 0.6, 7.3, 3.0))
	for i in 4:
		to.box("kit", Vector3(0.4, 0.18, 4.4), Vector3(-half * 0.72 + i * 0.8, DECK + 0.05, 0))


## A box of upright plates, with a step in front of the driver, and wheels that lap over each other.
static func _tiger(to: Parts, half: float) -> void:
	var side := (DEPTH - TRACK) / 2.0
	var inner := DEPTH / 2.0 - TRACK
	var edge := DEPTH / 2.0
	for z in [-side, side]:
		_track(to, -half, half, z, 8, 1.7, true)
	to.plate("dark", [Vector2(-half + 1.4, 1.7), Vector2(half - 2.9, 1.7), Vector2(half - 0.4, 3.9), Vector2(half - 0.3, 5.0), Vector2(-half + 0.3, 5.4), Vector2(-half + 1.0, 3.0)], inner * 2.0 + 0.2)
	# The long flat plate in front, and the upright one behind it
	to.plate("coat", [Vector2(half * 0.5, 4.6), Vector2(half - 0.2, 4.4), Vector2(half - 0.2, 5.0), Vector2(half * 0.55, 5.8), Vector2(half * 0.5, 5.8)], DEPTH - 2.4)
	to.armour("coat", [
		[5.0, [Vector2(half * 0.62, edge - 0.2), Vector2(-half + 0.1, edge - 0.2)]],
		[DECK, [Vector2(half * 0.56, edge - 0.3), Vector2(-half + 0.5, edge - 0.3)]]])
	for z in [-1.0, 1.0]:
		for i in 5:
			# Thin plates over the tracks, each a little askew
			to.box("dark", Vector3(half * 0.38, 0.8, 0.16), Vector3(half * (-0.8 + i * 0.4), 4.9, z * (edge + 0.05 * (i % 2))))
		to.box("dark", Vector3(2.6, 0.2, TRACK), Vector3(half - 1.3, 5.3, z * side), Basis(Vector3.BACK, -0.2))
		to.bar("kit", 0.75, 2.6, Vector3(-half - 0.1, 5.8, z * 1.8), Vector3.UP)
		to.bar("steel", 0.13, half * 0.9, Vector3(-half * 0.1, DECK + 0.15, z * (edge - 1.1)), Vector3.RIGHT, -1.0, 6)
		to.ball("lamp", Vector3(0.35, 0.45, 0.45), Vector3(half * 0.6, DECK - 0.1, z * 3.6))
	to.box("glass", Vector3(0.25, 0.5, 1.7), Vector3(half * 0.6, 6.7, -2.4))
	to.ball("dark", Vector3(0.8, 0.9, 0.9), Vector3(half * 0.6, 6.4, 2.4))
	to.bar("kit", 0.18, 1.6, Vector3(half * 0.6 + 1.0, 6.4, 2.4), Vector3.RIGHT, -1.0, 8)
	for z in [-2.6, 2.6]:
		for i in 4:
			to.box("kit", Vector3(0.4, 0.18, 2.6), Vector3(-half * 0.86 + i * 0.8, DECK + 0.05, z))
	# Spare links on the front
	for i in 4:
		to.box("track", Vector3(0.3, 0.9, 1.0), Vector3(half - 0.1, 3.9, -1.8 + i * 1.2), Basis(Vector3.BACK, -0.15))


## Eight small wheels in pairs under rollers, and a narrow box between wide fenders.
static func _panzer(to: Parts, half: float) -> void:
	var side := (DEPTH - TRACK) / 2.0
	var inner := DEPTH / 2.0 - TRACK
	var edge := DEPTH / 2.0
	for z in [-side, side]:
		_track(to, -half, half, z, 8, 1.05)
		for i in 4:
			to.bar("rubber", 0.5, TRACK - 1.0, Vector3(half * (-0.6 + i * 0.4), 4.15, z))
	to.plate("dark", [Vector2(-half + 1.4, 1.5), Vector2(half - 2.6, 1.5), Vector2(half - 0.4, 3.7), Vector2(half - 0.5, 4.9), Vector2(half * 0.55, 5.6), Vector2(-half + 0.4, 5.6), Vector2(-half + 0.9, 3.0)], inner * 2.0 + 0.2)
	to.armour("coat", [
		[5.3, [Vector2(half * 0.62, edge - 1.5), Vector2(-half + 0.3, edge - 1.5)]],
		[DECK, [Vector2(half * 0.55, edge - 1.7), Vector2(-half + 0.9, edge - 1.9)]]])
	for z in [-1.0, 1.0]:
		to.box("dark", Vector3(half * 2.0 - 0.8, 0.2, TRACK), Vector3(0, 5.35, z * side))
		to.box("kit", Vector3(half * 0.4, 0.8, 1.0), Vector3(-half * 0.45, 5.9, z * (edge - 0.7)))
		to.box("dark", Vector3(half * 0.25, 0.7, 0.9), Vector3(half * 0.1, 5.85, z * (edge - 0.7)))
		to.ball("lamp", Vector3(0.4, 0.45, 0.45), Vector3(half * 0.85, 5.9, z * side))
	to.box("glass", Vector3(0.25, 0.4, 1.4), Vector3(half * 0.61, 6.7, -1.9))
	to.ball("dark", Vector3(0.7, 0.75, 0.75), Vector3(half * 0.6, 6.5, 1.9))
	to.bar("kit", 0.8, 5.4, Vector3(-half - 0.1, 4.6, 0.0))


static func _wheel(to: Parts, at: Vector3, r: float, thick: float) -> void:
	to.bar("rubber", r - 0.12, thick, at, Vector3.BACK, -1.0, 24)
	for i in 20:
		var way := Vector2.from_angle(TAU * i / 20.0) * (r - 0.15)
		to.box("rubber", Vector3(0.35, 0.4, thick * 0.94), at + Vector3(way.x, way.y, 0), Basis(Vector3.BACK, way.angle()))
	for side in [-1.0, 1.0]:
		to.bar("dark", r * 0.56, 0.3, at + Vector3(0, 0, side * thick / 2.0))
		to.bar("steel", r * 0.22, 0.6, at + Vector3(0, 0, side * thick / 2.0))


static func _car(to: Parts, half: float) -> void:
	var edge := DEPTH / 2.0
	for z in [-edge + 1.2, edge - 1.2]:
		for i in 4:
			_wheel(to, Vector3(lerpf(-half + 2.6, half - 3.0, i / 3.0), 2.45, z), 2.45, 2.3)
	# A hull like a boat, whose sides lean in from a line half way up
	to.armour("coat", [
		[2.4, [Vector2(half - 4.2, 2.6), Vector2(half - 5.0, 3.2), Vector2(-half + 1.8, 3.2)]],
		[4.9, [Vector2(half + 0.1, 4.0), Vector2(half - 2.0, edge - 0.2), Vector2(-half + 0.3, edge - 0.2)]],
		[DECK, [Vector2(half * 0.45, 2.8), Vector2(half * 0.35, edge - 2.2), Vector2(-half + 1.2, edge - 2.2)]]])
	to.box("glass", Vector3(0.9, 0.5, 3.6), Vector3(half * 0.56, 7.1, 0), Basis(Vector3.BACK, -0.45))
	for z in [-1.0, 1.0]:
		to.box("kit", Vector3(half * 0.5, 0.8, 0.8), Vector3(-half * 0.35, 6.4, z * (edge - 0.9)))
		to.ball("lamp", Vector3(0.35, 0.4, 0.45), Vector3(half - 0.9, 5.5, z * 3.6))
		to.box("dark", Vector3(half * 1.7, 0.25, 1.6), Vector3(0, 5.0, z * (edge - 0.7)))
	to.bar("steel", 0.35, 5.0, Vector3(-half * 0.5, 7.3, edge - 2.0), Vector3.RIGHT)


static func _halftrack(to: Parts, half: float) -> void:
	var edge := DEPTH / 2.0
	var side := (DEPTH - TRACK) / 2.0
	for z in [-side, side]:
		_track(to, -half, half * 0.3, z, 4, 1.45)
		_wheel(to, Vector3(half - 2.8, 2.3, z), 2.3, 2.2)
		to.plate("dark", [Vector2(half - 5.6, 4.7), Vector2(half - 0.4, 4.5), Vector2(half - 1.1, 5.3), Vector2(half - 5.0, 5.4)], 2.5, Vector3(0, 0, z), 0.2)
		to.ball("lamp", Vector3(0.4, 0.5, 0.5), Vector3(half - 0.7, 5.7, z * 0.72))
	# The bonnet narrows to the radiator, and behind the cab are sides that lean out
	to.armour("coat", [
		[3.0, [Vector2(half - 0.8, 1.9), Vector2(half * 0.3, 3.4)]], [6.0, [Vector2(half - 0.6, 1.9), Vector2(half * 0.3, 3.6)]],
		[6.9, [Vector2(half - 1.2, 1.3), Vector2(half * 0.3, 2.8)]]])
	for i in 4:
		to.box("rubber", Vector3(0.25, 0.3, 2.9), Vector3(half - 0.6, 3.7 + i * 0.6, 0))
	to.armour("coat", [
		[4.6, [Vector2(half * 0.42, edge - 1.3), Vector2(-half + 0.6, edge - 0.9)]], [6.4, [Vector2(half * 0.42, edge - 0.9), Vector2(-half + 0.2, edge - 0.5)]],
		[DECK + 0.6, [Vector2(half * 0.2, edge - 1.3), Vector2(-half + 0.5, edge - 0.9)]]])
	to.box("glass", Vector3(0.3, 0.9, 7.6), Vector3(half * 0.34, 7.3, 0), Basis(Vector3.BACK, 0.75))
	to.box("dark", Vector3(half * 1.05, 0.2, DEPTH - 3.4), Vector3(-half * 0.4, DECK + 0.62, 0))
	for z in [-1.0, 1.0]:
		to.box("kit", Vector3(half * 0.55, 1.1, 0.7), Vector3(-half * 0.42, 5.8, z * (edge - 0.3)))


static func _hover(to: Parts, half: float) -> void:
	var edge := DEPTH / 2.0
	# The skirt that holds the air, and the light under it
	to.armour("glow", [[0.1, [Vector2(half - 3.0, edge - 2.6), Vector2(-half + 2.0, edge - 2.4)]], [0.8, [Vector2(half - 2.4, edge - 2.0), Vector2(-half + 1.6, edge - 1.9)]]])
	to.armour("rubber", [
		[0.7, [Vector2(half - 2.0, edge - 2.6), Vector2(half - 3.4, edge - 1.3), Vector2(-half + 1.0, edge - 1.3)]],
		[2.3, [Vector2(half - 0.3, edge - 1.9), Vector2(half - 2.4, edge), Vector2(-half + 0.1, edge)]],
		[3.6, [Vector2(half - 0.7, edge - 2.1), Vector2(half - 2.7, edge - 0.5), Vector2(-half + 0.4, edge - 0.5)]]])
	to.armour("coat", [
		[3.5, [Vector2(half - 0.7, 2.2), Vector2(half - 3.6, edge - 0.9), Vector2(-half + 0.4, edge - 0.9)]],
		[4.6, [Vector2(half - 1.0, 1.9), Vector2(half - 4.0, edge - 0.7), Vector2(-half + 0.4, edge - 0.7)]],
		[DECK, [Vector2(half * 0.3, 1.4), Vector2(half * 0.1, edge - 3.0), Vector2(-half + 2.2, edge - 2.4)]]])
	for z in [-1.0, 1.0]:
		# Two jets at the back, and what they breathe through
		to.bar("dark", 1.45, 4.4, Vector3(-half + 2.0, 6.7, z * 3.3), Vector3.LEFT, 1.15)
		to.bar("glow", 0.85, 0.3, Vector3(-half - 0.1, 6.7, z * 3.3), Vector3.LEFT)
		to.box("rubber", Vector3(0.3, 1.0, 1.7), Vector3(-half + 4.3, 6.9, z * 3.3))
		to.box("kit", Vector3(half * 0.6, 0.2, 0.5), Vector3(0.0, 5.9, z * (edge - 1.7)), Basis(Vector3.RIGHT, z * 0.6))
		to.box("lamp", Vector3(0.3, 0.25, 1.0), Vector3(half - 1.0, 4.4, z * 1.7))


static func _bunker(to: Parts, half: float) -> void:
	var edge := DEPTH / 2.0
	# Cast concrete, sunk into the ground, with a step and a slit
	to.armour("concrete", [
		[-3.0, [Vector2(half + 0.6, edge - 1.0), Vector2(half - 1.0, edge + 0.6), Vector2(-half + 1.0, edge + 0.6), Vector2(-half - 0.6, edge - 1.0)]],
		[2.6, [Vector2(half + 0.2, edge - 1.0), Vector2(half - 1.2, edge + 0.3), Vector2(-half + 1.2, edge + 0.3), Vector2(-half - 0.2, edge - 1.0)]],
		[3.0, [Vector2(half - 0.4, edge - 1.4), Vector2(half - 1.8, edge - 0.2), Vector2(-half + 1.8, edge - 0.2), Vector2(-half + 0.4, edge - 1.4)]]])
	to.armour("concrete", [
		[2.9, [Vector2(half - 1.0, edge - 2.0), Vector2(half - 2.2, edge - 0.8), Vector2(-half + 2.2, edge - 0.8), Vector2(-half + 1.0, edge - 2.0)]],
		[5.0, [Vector2(half - 2.2, edge - 2.8), Vector2(half - 3.4, edge - 1.6), Vector2(-half + 3.4, edge - 1.6), Vector2(-half + 2.2, edge - 2.8)]]])
	for i in 3:
		to.box("rubber", Vector3(3.0, 0.5, 0.4), Vector3((i - 1) * half * 0.48, 1.7, edge + 0.3))
		to.box("kit", Vector3(3.6, 0.25, 0.8), Vector3((i - 1) * half * 0.48, 2.1, edge + 0.4))


## Rounds the corners of one half of an outline from above.
static func _rounded(outline: Array) -> Array:
	for pass_of in 2:
		var next: Array = [outline[0]]
		for i in outline.size() - 1:
			next.append(outline[i].lerp(outline[i + 1], 0.25))
			next.append(outline[i].lerp(outline[i + 1], 0.75))
		next.append(outline[-1])
		outline = next
	return outline


## The same outline, smaller by a share, and moved.
static func _less(outline: Array, share: float, back := 0.0) -> Array:
	return outline.map(func(p): return Vector2(p.x * share + back, p.y * share))


## The turret stands at 0, on the deck. Its gun comes out at the height of the pivot. It has the band of the player.
static func _turret(to: Parts, type: String, high: float, pin: float) -> void:
	var roof := high * 0.84
	match type:
		"heavy":
			# A horseshoe of one bent plate
			var shoe := [Vector2(4.2, 0.0), Vector2(4.2, 3.4)]
			for i in 9:
				shoe.append(Vector2(-1.2, 0.0) + Vector2.from_angle(PI * (0.5 + i / 16.0)) * Vector2(4.6, 4.5))
			to.armour("coat", [[0.1, shoe], [roof, _less(shoe, 0.97)]])
			to.armour("mark", [[roof * 0.62, _less(shoe, 1.004)], [roof * 0.76, _less(shoe, 1.002)]])
			to.box("dark", Vector3(1.7, high * 0.55, 6.0), Vector3(-6.4, high * 0.42, 0))
			to.box("dark", Vector3(1.3, high * 0.5, 6.4), Vector3(4.6, pin, 0))
			to.bar("coat", 1.25, 1.2, Vector3(-2.4, roof + 0.55, 1.9), Vector3.UP)
			to.bar("dark", 1.0, 0.25, Vector3(-2.4, roof + 1.2, 1.9), Vector3.UP)
			for i in 3:
				to.bar("kit", 0.3, 1.2, Vector3(1.6 - i * 0.8, roof * 0.9, 4.4), Vector3(0.5, 0.8, 0.3).normalized(), -1.0, 8)
		"bunker":
			var cap := [Vector2(5.8, 0.0), Vector2(5.8, 2.6), Vector2(1.0, 4.7), Vector2(-6.2, 4.1), Vector2(-6.2, 0.0)]
			to.armour("coat", [[0.0, _less(cap, 1.02)], [roof, _less(cap, 0.8, -0.3)]])
			to.armour("mark", [[roof * 0.28, _less(cap, 0.972, -0.06)], [roof * 0.42, _less(cap, 0.942, -0.1)]])
			to.bar("dark", 1.6, 4.6, Vector3(5.0, pin, 0))
			to.bar("coat", 1.2, 0.9, Vector3(-2.6, roof + 0.4, 1.4), Vector3.UP, 1.05)
		"car":
			var small := [Vector2(3.6, 0.0), Vector2(3.6, 1.9), Vector2(1.2, 3.3), Vector2(-3.4, 2.9), Vector2(-3.9, 1.6), Vector2(-3.9, 0.0)]
			to.armour("coat", [[0.1, small], [roof, _less(small, 0.72, -0.4)]])
			to.armour("mark", [[roof * 0.3, _less(small, 0.922, -0.1)], [roof * 0.46, _less(small, 0.876, -0.18)]])
			to.ball("dark", Vector3(1.5, 1.4, 1.6), Vector3(3.0, pin, 0))
		"halftrack":
			# An open mount behind a shield
			to.bar("dark", 1.6, pin, Vector3(0, pin * 0.4, 0), Vector3.UP, 1.1)
			for z in [-1.0, 1.0]:
				to.plate("coat", [Vector2(-1.6, 0.6), Vector2(2.2, 0.6), Vector2(1.6, high * 0.92), Vector2(-0.4, high * 0.86)], 0.4, Vector3(0, 0, z * 2.9), 0.1)
				to.box("mark", Vector3(1.9, 0.6, 0.12), Vector3(0.6, high * 0.42, z * 3.14))
				to.box("coat", Vector3(0.4, high * 0.86, 2.0), Vector3(1.9, high * 0.46, z * 1.9), Basis(Vector3.BACK, 0.12))
		"hover":
			var sleek := [Vector2(4.8, 0.0), Vector2(4.8, 0.9), Vector2(1.0, 3.6), Vector2(-5.0, 2.4), Vector2(-5.0, 0.0)]
			to.armour("coat", [[0.0, _less(sleek, 0.94)], [high * 0.36, sleek], [roof, _less(sleek, 0.62, -0.9)]])
			to.armour("mark", [[high * 0.4, _less(sleek, 0.985, -0.02)], [high * 0.52, _less(sleek, 0.905, -0.2)]])
			to.box("glass", Vector3(1.6, 0.35, 1.5), Vector3(2.0, high * 0.66, 0), Basis(Vector3.BACK, -0.55))
		"triple":
			# Open above, of plates that lean out and in again
			var ring := [Vector2(4.4, 0.0), Vector2(4.4, 2.0), Vector2(1.8, 4.4), Vector2(-2.6, 4.4), Vector2(-5.0, 2.2), Vector2(-5.0, 0.0)]
			to.armour("coat", [[0.1, _less(ring, 0.86)], [high * 0.42, ring], [high * 0.8, _less(ring, 0.84)]])
			to.armour("mark", [[high * 0.46, _less(ring, 0.988)], [high * 0.58, _less(ring, 0.94)]])
			to.armour("rubber", [[high * 0.79, _less(ring, 0.74)], [high * 0.81, _less(ring, 0.74)]])
			return
		_:
			# Cast, with round corners, a wide mantlet, a cupola and two domes over the fans
			var cast := _rounded([Vector2(4.4, 0.0), Vector2(4.4, 2.4), Vector2(1.6, 4.5), Vector2(-3.6, 4.2), Vector2(-6.0, 2.4), Vector2(-6.0, 0.0)])
			to.armour("coat", [[0.1, _less(cast, 0.9)], [high * 0.3, cast], [high * 0.72, _less(cast, 0.86, -0.2)], [roof, _less(cast, 0.68, -0.4)]])
			to.armour("mark", [[high * 0.42, _less(cast, 0.968, -0.05)], [high * 0.55, _less(cast, 0.924, -0.11)]])
			to.bar("dark", 1.5, 4.0, Vector3(3.8, pin, 0))
			to.bar("coat", 1.2, 0.9, Vector3(-1.4, roof + 0.35, 1.5), Vector3.UP, 1.1)
			to.bar("dark", 0.95, 0.25, Vector3(-1.4, roof + 0.9, 1.5), Vector3.UP)
			for z in [-0.8, 0.8]:
				to.ball("dark", Vector3(0.75, 0.6, 0.75), Vector3(-3.8, roof, z), true)
			for z in [-1.0, 1.0]:
				to.bar("steel", 0.13, 3.0, Vector3(-1.4, high * 0.6, z * 4.0), Vector3.RIGHT, -1.0, 6)
	if type in ["bunker", "halftrack"]:
		return
	to.bar("kit", 0.09, 5.6, Vector3(-3.6, roof + 2.6, -1.6), Vector3(-0.1, 1.0, 0.0).normalized(), 0.04, 5)


## A gun that points to the right, and ends where the flat one does. Of three, each is a little beside the others.
static func _gun(to: Parts, type: String, side: float) -> void:
	var thick: float = {"heavy": 1.05, "tank": 0.88, "bunker": 1.1, "halftrack": 0.62, "car": 0.6, "hover": 0.72}.get(type, 0.62)
	var way := Vector3.RIGHT.rotated(Vector3.BACK, deg_to_rad(side * 9.0))
	var at := Vector3(0, 0, side * 0.9)
	var long := Field.TURRET_LENGTH
	# The mantlet, the barrel with its collars, and the muzzle
	to.box("dark", Vector3(2.4, thick * 2.6, 2.6 if side == 0.0 else 1.6), at + way * 3.0, Basis(Vector3.BACK, deg_to_rad(side * 9.0)))
	to.bar("kit", thick * 1.3, 2.2, at + way * 4.8, way, thick * 1.05)
	to.bar("dark", thick * 0.86, long - 5.0, at + way * (long + 5.0) / 2.0, way, thick * 0.66)
	if type in ["heavy", "bunker"]:
		# A brake with two chambers
		to.bar("dark", thick * 0.98, 3.0, at + way * long * 0.45, way, thick * 0.84)
		for from in [1.9, 0.5]:
			to.bar("kit", thick * 1.2, 0.8, at + way * (long - from), way)
		to.bar("rubber", thick * 0.72, 1.0, at + way * (long - 1.2), way)
	else:
		to.bar("kit", thick * 0.92, 1.0, at + way * (long - 0.5), way)
	to.bar("rubber", thick * 0.45, 0.1, at + way * long, way)
