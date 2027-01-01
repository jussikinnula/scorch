class_name Growth
extends Node3D
## Trees and stones on the slopes that come down to the viewer. They are only seen, and are not those of the game (trees.gd):
## no shot stops at them. None of them stands before the sky, the tanks or a crater, so that they hide nothing of what is
## played on. An explosion throws them away, nukes and Napalm light them, and one whose ground is dug away goes with it.

const PIXEL := 0.01
## How near to the plane of play they stand, and how far from it: further off they would be under the picture.
const NEAREST := 45.0
const FURTHEST := 270.0
## So far under the ground of the plane of play their tops stay, as they are seen.
const UNDER := 7.0
## How many trees there are for each of those in the plane, and how many stones in a field of 1280 pixels.
const TREES := 7.0
const STONES := 70
## One stays, and goes down with the ground, when that sinks no more than this at once. A slope sinks a little far around
## a crater.
const HOLDS := 14.0
## So far to the sides of its crater an explosion throws what goes with the ground.
const THROWS := 60.0
## So many flames burn at once at most.
const FLAMES := 32
## How brightly one that burns lights the ground around it, for each pixel of its height, and how many puffs smoke from it.
const SHINES := 0.05
const PUFFS := 7
## No tree stands where the ground goes more than this up or down for each pixel to a side.
const STEEPEST := 1.5

var eye := Vector3.ZERO
var size := Vector2.ZERO
## Each has its place (x, z), the height of the ground there, how high and how wide it is, and which picture it is in.
var all: Array[Dictionary] = []
var groups: Array[MultiMeshInstance3D] = []
## The shade at the foot of each, in the order of all.
var feet: MultiMeshInstance3D
var falls := false
## The explosion that was last heard, and how long ago: what goes with its crater is thrown by it.
var heard := {"at": Vector2.ZERO, "radius": 0.0, "ago": INF}
## A flame for each that burns, made by the field.
var make_flame: Callable
var flames: Array[MeshInstance3D] = []


func start(body: Body, terrain: Terrain, scenery: Dictionary, field_size: Vector2, field_eye: Vector3, rock: Color, noise: Texture2D) -> void:
	size = field_size
	eye = field_eye
	all.clear()
	heard.ago = INF
	for each in flames:
		each.visible = false
	for each in groups:
		each.material_override = null
		each.queue_free()
	groups.clear()
	if feet != null:
		feet.queue_free()
		feet = null
	if not scenery.has("seed"):
		return
	var random := Land.Numbers.new(int(scenery.seed) ^ 0x510e)
	var share := size.x / 1280.0
	var planted := Land.plant(scenery, size.x)
	if planted.wanted > 0:
		var flora: Dictionary = Land.told.flora[Land.land_of(scenery)]
		var wanted := roundi(planted.wanted * TREES)
		var tries := 0
		while all.size() < wanted and tries < wanted * 6:
			tries += 1
			var middle := _somewhere(random)
			# They stand in groves, and some alone
			for k in (1 if random.next() < 0.35 else 2 + floori(random.next() * 5.0)):
				var tree := Land._tree(0, 0.0, flora, random)
				var at := middle + Vector2(random.next() - 0.5, random.next() - 0.5) * (0.0 if k == 0 else 70.0)
				var shape: Dictionary = Land.told.shapes[tree.kind]
				_stand(body, terrain, {"at": at, "group": "%s %d" % [tree.kind, int(tree.seed) % 3], "tree": tree, "size": tree.size, "turn": random.next() * TAU,
					"high": shape.high * tree.size, "half": shape.half * tree.size, "tint": 0.8 + 0.35 * random.next()}, STEEPEST)
	for i in roundi(STONES * share):
		var large := 1.8 + 6.0 * pow(random.next(), 3.0)
		_stand(body, terrain, {"at": _somewhere(random), "group": "stone %d" % (i % 3), "tree": {}, "size": large, "turn": random.next() * TAU,
			"high": large, "half": large * 1.3, "tint": 0.75 + 0.4 * random.next()}, INF)
	_gather(rock, noise)
	show_all(0.0)


func _somewhere(random: Land.Numbers) -> Vector2:
	return Vector2(lerpf(-60.0, size.x + 60.0, random.next()), lerpf(NEAREST, FURTHEST, random.next()))


func _stand(body: Body, terrain: Terrain, one: Dictionary, steepest: float) -> void:
	if one.at.y < NEAREST or one.at.y > FURTHEST:
		return
	one.y = ground_at(body, one.at)
	one.gone = false
	one.thrown = {}
	one.fire = -1.0
	one.charred = false
	# Since it caught fire: it smokes on when the fire has gone out
	one.smokes = -1.0
	one.falls = 0.0
	var side := (ground_at(body, one.at + Vector2(4, 0)) - ground_at(body, one.at - Vector2(4, 0))) / 8.0
	var down := (ground_at(body, one.at + Vector2(0, 8)) - ground_at(body, one.at - Vector2(0, 8))) / 16.0
	# The shade lies on the ground, and a little towards the viewer: the sun is behind the field
	var up := Vector3(side, 1.0, down).normalized()
	var along := Vector3.RIGHT.slide(up).normalized()
	one.lies = Basis(along, up, along.cross(up)).scaled_local(Vector3(one.half * 1.9, 1.0, one.half * 1.9))
	if absf(side) <= steepest and not hides(one, terrain):
		all.append(one)


## How high the ground is on the slope, from the slices of it.
static func ground_at(body: Body, at: Vector2) -> float:
	var i := 0
	while i < Body.IN_FRONT - 2 and at.y < Body.DEEP[i + 1]:
		i += 1
	var share := (Body.DEEP[i] - at.y) / float(Body.DEEP[i] - Body.DEEP[i + 1])
	var x := clampi(roundi(at.x) + Body.BESIDE, 0, body.slices[i].columns.size() - 1)
	return lerpf(body.slices[i]._ground_at(x), body.slices[i + 1]._ground_at(x), share)


## Where in the plane of play a place on the slope is seen.
func seen_at(x: float, y: float, z: float) -> Vector2:
	return Vector2(eye.x, eye.y) + Vector2(x - eye.x, y - eye.y) * eye.z / (eye.z - z)


## Whether one is seen before something else than the ground of the plane of play.
func hides(one: Dictionary, terrain: Terrain) -> bool:
	var top := seen_at(one.at.x - one.half, one.y - one.high, one.at.y)
	var foot := seen_at(one.at.x + one.half, one.y, one.at.y)
	if top.y > size.y:
		# Under the picture
		return true
	for x in range(floori(top.x) - 2, ceili(foot.x) + 3, 2):
		var column := terrain.columns[clampi(x, 0, terrain.columns.size() - 1)]
		var whole := false
		for i in range(terrain._ceiling_of(column), column.size() - 1, 2):
			whole = whole or column[i] <= top.y - UNDER and column[i + 1] >= minf(foot.y, size.y)
		if not whole:
			return true
	return false


## After the slopes have been laid anew: what still stands, and what sinks with the dirt.
func settle(body: Body, terrain: Terrain) -> void:
	var sinks := false
	for each in body.slices.slice(0, Body.IN_FRONT):
		sinks = sinks or not each.falling.is_empty()
	for one in all:
		if one.gone:
			continue
		var y := ground_at(body, one.at)
		one.falls = maxf(0.0, y - one.y) if sinks else 0.0
		if not sinks and y > one.y + HOLDS or y < one.y - one.high * 0.75:
			one.gone = true
		one.y = maxf(y, one.y)
		one.gone = one.gone or hides(one, terrain)
		if one.gone and heard.ago < 2.0 and absf(one.at.x - heard.at.x) < heard.radius + THROWS:
			_throw(one)
	falls = sinks
	show_all(0.0)


func _throw(one: Dictionary) -> void:
	var away := Vector3(one.at.x - heard.at.x, 0.0, one.at.y).normalized()
	var strong := 0.6 + 0.8 * Land.chance(roundi(one.at.x), roundi(one.at.y), 1, 9)
	one.gone = true
	one.fire = -1.0
	one.thrown = {"age": 0.0, "from": one.get("shown", one.y), "speed": Vector3(away.x * 70.0, 120.0, away.z * 40.0) * strong, "axis": away.cross(Vector3.UP), "spin": -4.0 * strong}


## By the same rules as the trees of the game (Trees.explode), but as far as they are in front of the plane of play as well.
func explode(at: Vector2, radius: float, weapon: String, kind: String) -> void:
	if not kind in Trees.BREAKS and weapon != "plasma-blast":
		return
	heard = {"at": at, "radius": radius, "ago": 0.0}
	for one in all:
		if one.gone:
			continue
		var far := Vector3(at.x, at.y, 0.0).distance_to(Vector3(one.at.x, one.y - one.high / 2.0, one.at.y))
		if far < radius + 2.0:
			_throw(one)
		elif weapon in ["baby-nuke", "nuke"] and far < 1.8 * radius + 20.0:
			_light(one)


func burn(x: int, depths: Array) -> void:
	for one in all:
		var i := roundi(one.at.x) - x
		if one.at.y < Streams.reach(one.at.x) + 8.0 and i >= 0 and i < depths.size() and depths[i] > 0:
			_light(one)


func _light(one: Dictionary) -> void:
	if not one.gone and not one.charred and one.fire < 0.0 and not one.tree.is_empty():
		one.fire = 0.0
		one.smokes = 0.0


## What flies and what burns, a frame further.
func go_on(delta: float) -> void:
	heard.ago += delta
	var burning := 0
	for one in all:
		if one.smokes >= 0.0:
			one.smokes += delta
		if not one.thrown.is_empty():
			var fly: Dictionary = one.thrown
			fly.age += delta
			if fly.age > Trees.FLIES:
				one.thrown = {}
				groups[one.of].multimesh.set_instance_transform(one.index, Transform3D(Basis.from_scale(Vector3.ZERO), Vector3.ZERO))
				continue
			var way: Vector3 = fly.speed * fly.age - Vector3(0, Trees.FALLS * fly.age * fly.age / 2.0, 0)
			var turned := Basis(fly.axis.normalized(), fly.spin * fly.age) if fly.axis.length() > 0.1 else Basis.IDENTITY
			var left := 1.0 - smoothstep(Trees.FLIES * 0.6, Trees.FLIES, fly.age)
			groups[one.of].multimesh.set_instance_transform(one.index,
				Transform3D(turned * one.basis * left, (Vector3(one.at.x, size.y - fly.from, one.at.y) + way) * PIXEL))
		elif one.fire >= 0.0 and not one.gone:
			one.fire += delta
			one.charred = one.fire > Fires.TREE.out
			groups[one.of].multimesh.set_instance_custom_data(one.index, Color(Trees.burnt(one), 0, 0))
			var strong := Fires.level(one.fire, Fires.TREE)
			if one.charred:
				one.fire = -1.0
			elif strong > 0.0 and burning < FLAMES and make_flame.is_valid():
				_show_flame(burning, one, strong)
				burning += 1
	for i in range(burning, flames.size()):
		flames[i].visible = false


func _show_flame(i: int, one: Dictionary, strong: float) -> void:
	if i >= flames.size():
		flames.append(make_flame.call())
		add_child(flames[-1])
	var tall: float = (Fires.TREE.high * one.size + one.high * 0.5) * strong
	flames[i].visible = true
	flames[i].position = Vector3(one.at.x, size.y - one.shown + one.high * 0.3 + tall / 2.0, one.at.y + 3.0) * PIXEL
	flames[i].scale = Vector3(one.half * 2.6 * sqrt(strong) * PIXEL, tall * PIXEL, 1.0)
	DepthField._tell_flame(flames[i], one.index * 37 % 1000)


## What of them burns lights the ground around it, and smokes.
func tell_fires(around: SlopeFires) -> void:
	for one in all:
		if one.gone or one.smokes < 0.0:
			continue
		var strong := Fires.level(one.smokes, Fires.TREE)
		if strong > 0.0:
			around.shine_wide(one.at, SHINES * one.high * strong * randf_range(0.85, 1.0))
		around.smoke(Vector3(one.at.x, one.shown - one.high * 0.8, one.at.y + 1.0), Fires.TREE, one.smokes, one.index * 37 % 1000, PUFFS)


## While dirt falls, and once more when it lies still.
func follow(down: float) -> void:
	if falls:
		show_all(down)
		falls = down < INF


## Puts each where it is while the dirt has come so far down.
func show_all(down: float) -> void:
	for i in all.size():
		var one := all[i]
		var paint: MultiMesh = groups[one.of].multimesh
		if one.gone:
			feet.multimesh.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3.ZERO), Vector3.ZERO))
			if one.thrown.is_empty():
				paint.set_instance_transform(one.index, Transform3D(Basis.from_scale(Vector3.ZERO), Vector3.ZERO))
			continue
		one.shown = one.y - maxf(0.0, one.falls - down)
		var there := Vector3(one.at.x, size.y - one.shown, one.at.y) * PIXEL
		paint.set_instance_transform(one.index, Transform3D(one.basis, there))
		feet.multimesh.set_instance_transform(i, Transform3D(one.lies, there + one.lies.y.normalized() * 1.5 * PIXEL))


func show_trees(shown: bool) -> void:
	for each in groups:
		each.visible = shown or each.get_meta("stones")
	if feet != null:
		feet.visible = shown
	for each in flames:
		each.visible = each.visible and shown


## All of a shape are drawn at once.
func _gather(rock: Color, noise: Texture2D) -> void:
	feet = MultiMeshInstance3D.new()
	feet.multimesh = MultiMesh.new()
	feet.multimesh.transform_format = MultiMesh.TRANSFORM_3D
	feet.multimesh.mesh = PlaneMesh.new()
	feet.multimesh.mesh.size = Vector2.ONE * PIXEL
	feet.multimesh.instance_count = all.size()
	feet.material_override = ShaderMaterial.new()
	feet.material_override.shader = load("res://depth/foot.gdshader")
	# Under the smoke (slope_fires.gd)
	feet.material_override.render_priority = -2
	feet.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(feet)
	var of := {}
	for one in all:
		if not of.has(one.group):
			of[one.group] = []
		of[one.group].append(one)
	for key: String in of:
		var stones := key.begins_with("stone")
		var drawn := MultiMeshInstance3D.new()
		drawn.multimesh = MultiMesh.new()
		drawn.multimesh.transform_format = MultiMesh.TRANSFORM_3D
		drawn.multimesh.use_colors = true
		drawn.multimesh.use_custom_data = true
		drawn.multimesh.mesh = _stone(int(key.get_slice(" ", 1))) if stones else Plants.mesh_of(of[key][0].tree)
		drawn.multimesh.instance_count = of[key].size()
		drawn.set_meta("stones", stones)
		add_child(drawn)
		for i in of[key].size():
			var one: Dictionary = of[key][i]
			one.of = groups.size()
			one.index = i
			one.basis = Basis(Vector3.UP, one.turn if stones or one.tree.kind != "palm" else 0.0).scaled(Vector3.ONE * one.size)
			var tint := Color(one.tint, one.tint, one.tint)
			drawn.multimesh.set_instance_color(i, (rock * tint if stones else tint))
			drawn.multimesh.set_instance_custom_data(i, Color(0, 0, 0, 0))
		if stones:
			var paint := ShaderMaterial.new()
			paint.shader = load("res://depth/stone.gdshader")
			paint.set_shader_parameter("noise", noise)
			drawn.material_override = paint
		else:
			# A mesh with its paints on it: a shape has the same for all of its trees
			var mesh: ArrayMesh = drawn.multimesh.mesh.duplicate()
			for i in mesh.get_surface_count():
				mesh.surface_set_material(i, Plants.paint_of(of[key][0].tree, i, noise))
			drawn.multimesh.mesh = mesh
		groups.append(drawn)


static func _stone(which: int) -> ArrayMesh:
	var shape := Plants.Shape.new()
	shape.clump(Vector3(0, 0.25, 0), Vector3(1.3, 0.8, 1.0), Color(0.95, 0.95, 0.95), Color(0.5, 0.5, 0.5), Land.Numbers.new(which * 31 + 7), 0.45)
	var mesh := ArrayMesh.new()
	shape.put(mesh)
	return mesh
