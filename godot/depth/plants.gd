class_name Plants
## The trees as models, made by code: as high and as wide as those of the web game (SHAPES in client/components/trees.ts),
## in the same colours. A tree is its wood and its leaves, two shapes with a paint each (tree.gdshader), which clears what
## has burnt or snapped off. The sizes are in pixels of the field, and y goes up from the foot.

const PIXEL := 0.01
const STUMP := 0.32

## The shapes that were made, by their kind and which of three they are.
static var made := {}


class Shape:
	var points := PackedVector3Array()
	var normals := PackedVector3Array()
	var colors := PackedColorArray()
	var corners := PackedInt32Array()

	func corner(at: Vector3, out: Vector3, color: Color) -> void:
		points.append(at * PIXEL)
		normals.append(out.normalized())
		colors.append(color.srgb_to_linear())

	## A branch from a place to another, with a radius at each end.
	func bar(a: Vector3, b: Vector3, r: float, r_end: float, color: Color, sides := 7) -> void:
		var turn := Basis(Quaternion(Vector3.UP, (b - a).normalized()))
		var from := points.size()
		for i in sides + 1:
			var way := Vector2.from_angle(TAU * i / sides)
			var out := turn * Vector3(way.x, 0, way.y)
			corner(a + out * r, out, color.darkened(0.18))
			corner(b + out * r_end, out, color)
			if i > 0:
				var k := from + i * 2
				corners.append_array([k - 2, k, k + 1, k - 2, k + 1, k - 1])

	## A lump of leaves: a ball with dents of its own, light above and dark under it.
	func clump(at: Vector3, size: Vector3, light: Color, dark: Color, random: Land.Numbers, rough := 0.3) -> void:
		var dents: Array[Vector3] = []
		for i in 9:
			dents.append(Vector3(random.next() - 0.5, random.next() - 0.5, random.next() - 0.5).normalized())
		var from := points.size()
		for ring in 9:
			var down := PI * ring / 8.0
			for i in 15:
				var turn := TAU * (i % 14) / 14.0
				var out := Vector3(sin(down) * cos(turn), cos(down), sin(down) * sin(turn))
				var high := 0.0
				for dent in dents:
					high = maxf(high, pow(maxf(0.0, out.dot(dent)), 7.0))
				var lit := clampf(0.42 + out.y * 0.45 + (high - 0.5) * 0.45, 0.0, 1.0)
				corner(at + out * size * (1.0 - rough + rough * 1.35 * high), out / size, dark.lerp(light, lit))
				if ring > 0 and i > 0:
					var k := from + ring * 15 + i
					corners.append_array([k - 16, k - 15, k, k - 16, k, k - 1])

	## A tier of a conifer: a skirt with a ragged hem that hangs from the trunk.
	func skirt(bottom: float, top: float, r: float, light: Color, dark: Color, random: Land.Numbers, white := Color(0, 0, 0, 0)) -> void:
		var from := points.size()
		var sides := 22
		var off := random.next() * TAU
		for i in sides + 1:
			var turn := off + TAU * (i % sides) / sides
			var way := Vector3(cos(turn), 0, sin(turn))
			var out := (r * (1.0 if i % 2 == 0 else 0.74)) * (0.9 + 0.2 * Land.chance(i % sides, roundi(bottom * 10.0), 3, 5))
			var hem := bottom - (0.5 if i % 2 == 0 else -0.35)
			var normal := way + Vector3.UP * (r / (top - bottom)) * 0.9
			corner(Vector3.UP * top, normal, light if white.a == 0.0 else white)
			corner(way * out * 0.5 + Vector3.UP * lerpf(top, bottom, 0.45), normal, light.lerp(dark, 0.3) if white.a == 0.0 or i % 3 == 0 else white)
			corner(way * out + Vector3.UP * hem, normal, light.lerp(dark, 0.45 if i % 2 == 0 else 0.9))
			corner(Vector3.UP * (bottom + 0.7), Vector3.DOWN, dark.darkened(0.5))
			if i > 0:
				var k := from + i * 4
				for ring in 3:
					corners.append_array([k + ring - 4, k + ring, k + ring + 1, k + ring - 4, k + ring + 1, k + ring - 3])

	func put(to: ArrayMesh) -> void:
		var arrays := []
		arrays.resize(Mesh.ARRAY_MAX)
		arrays[Mesh.ARRAY_VERTEX] = points
		arrays[Mesh.ARRAY_NORMAL] = normals
		arrays[Mesh.ARRAY_COLOR] = colors
		arrays[Mesh.ARRAY_INDEX] = corners
		to.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)


## A tree with its foot at 0, whole. It is told by show_burnt and show_part what of it is left.
static func make(tree: Dictionary, noise: Texture2D) -> MeshInstance3D:
	var plant := MeshInstance3D.new()
	plant.mesh = mesh_of(tree)
	for i in plant.mesh.get_surface_count():
		plant.set_surface_override_material(i, paint_of(tree, i, noise))
	plant.basis = Basis.from_scale(Vector3(tree.flip, 1, tree.flip) * tree.size)
	return plant


static func mesh_of(tree: Dictionary) -> ArrayMesh:
	var key := "%s %d" % [tree.kind, int(tree.seed) % 3]
	if not made.has(key):
		made[key] = _shape(tree.kind, int(tree.seed) % 3)
	return made[key]


## The paint of its wood, 0, or of its leaves, 1.
static func paint_of(tree: Dictionary, surface: int, noise: Texture2D) -> ShaderMaterial:
	var paint := ShaderMaterial.new()
	paint.shader = load("res://depth/tree.gdshader")
	paint.set_shader_parameter("noise", noise)
	paint.set_shader_parameter("leaves", surface == 1)
	paint.set_shader_parameter("glows", tree.kind == "mushroom")
	paint.set_shader_parameter("own", (int(tree.seed) % 997) / 97.0)
	return paint


## Takes one away. Its paints go first: a field can be started twice before it is drawn, as in a scene of a weapon, and the
## engine would then look for the paints of a tree that is gone, and tell of an error.
static func fell(plant: MeshInstance3D) -> void:
	for i in plant.get_surface_override_material_count():
		plant.set_surface_override_material(i, null)
	plant.queue_free()


static func _tell(plant: MeshInstance3D, what: String, value: Variant) -> void:
	for i in plant.mesh.get_surface_count():
		plant.get_surface_override_material(i).set_shader_parameter(what, value)


static func show_burnt(plant: MeshInstance3D, burnt: float) -> void:
	_tell(plant, "burnt", burnt)


## Only what is between two heights of its own, before its size.
static func show_part(plant: MeshInstance3D, from: float, to: float) -> void:
	_tell(plant, "part", Vector2(from, to) * PIXEL)


static func _shape(kind: String, which: int) -> ArrayMesh:
	var random := Land.Numbers.new(which * 77 + kind.hash())
	var wood := Shape.new()
	var leaves := Shape.new()
	match kind:
		"oak":
			var bark := Color("5a4232")
			wood.bar(Vector3(0, -0.8, 0), Vector3(0.3, 9, 0), 1.35, 0.7, bark)
			for tip in [Vector3(-3.5, 10, 1.4), Vector3(3.8, 10.5, -1.0), Vector3(0.6, 11, 2.4), Vector3(-0.8, 10.6, -2.6)]:
				wood.bar(Vector3(0.2, 6.2, 0), tip, 0.55, 0.22, bark)
			for each in [[0, 11, 4.6, 4], [-4.2, 9.6, 3.6, 3.2], [4.2, 10, 3.8, 3.3], [-2, 14, 3.6, 2.6], [2.6, 14, 3.2, 2.4]]:
				_leaf(leaves, each, Color("78ad45"), Color("2c5a1f"), random)
			_leaf(leaves, [-0.5, 10.4, 3.4, 3.0], Color("78ad45"), Color("2c5a1f"), random, 3.2)
			_leaf(leaves, [0.2, 12.2, 3.4, 3.0], Color("78ad45"), Color("2c5a1f"), random, -0.8)
		"bush", "shrub":
			var stem := Color("5a4232")
			var bush := kind == "bush"
			var reach := 5.0 if bush else 3.5
			for k in 6:
				var turn := TAU * k / 6.0 + random.next()
				wood.bar(Vector3(0, -0.4, 0), Vector3(cos(turn) * reach * 0.7, reach * (0.55 + 0.35 * random.next()), sin(turn) * reach * 0.45), 0.35, 0.12, stem, 5)
			for each in ([[-3, 2.6, 3, 2.6], [2.8, 2.7, 3.2, 2.7], [0, 4, 3.4, 2.5]] if bush else [[-2.2, 1.9, 2.6, 1.9], [2, 2, 2.6, 2], [0, 3.1, 2.4, 1.8]]):
				_leaf(leaves, each, Color("7bab48") if bush else Color("a3ad7a"), Color("2f5a22") if bush else Color("56603a"), random, random.next() * 2.0)
		"spruce", "fir":
			var spruce := kind == "spruce"
			var high := 17.0 if spruce else 12.2
			var tiers := 6 if spruce else 4
			wood.bar(Vector3(0, -0.8, 0), Vector3(0, high, 0), 0.8, 0.15, Color("4a3628"))
			for k in tiers * 3:
				# The dead branches that are left when the needles have burnt
				var up := 0.15 + 0.75 * k / (tiers * 3.0)
				var turn := k * 2.4
				wood.bar(Vector3(0, high * up, 0), Vector3(cos(turn) * (1.0 - up) * 4.6, high * up - 0.7, sin(turn) * (1.0 - up) * 4.6), 0.28, 0.08, Color("4a3628"), 4)
			for k in tiers:
				var share := k / float(tiers)
				var bottom := lerpf(1.7, high * 0.86, share)
				leaves.skirt(bottom, bottom + (high - 1.0) * (0.34 if spruce else 0.42) * (1.0 - share * 0.35), lerpf(5.4 if spruce else 5.6, 1.3, share),
					Color("4a8a50") if spruce else Color("3f7752"), Color("173d24"), random, Color(0, 0, 0, 0) if spruce else Color("eef3fc"))
		"birch":
			var white := Color("e9e6dc")
			for k in 8:
				# Dark rings on the white bark
				var low := lerpf(-0.8, 15.0, k / 8.0)
				wood.bar(Vector3(low * 0.027, low, 0), Vector3((low + 1.98) * 0.027, low + 1.98, 0), 0.78 - k * 0.055, 0.74 - k * 0.055, white if k % 3 != 1 else white.darkened(0.12))
				if k < 6:
					wood.bar(Vector3(low * 0.027, low + 1.0, 0), Vector3(low * 0.027, low + 1.28, 0), 0.8 - k * 0.055, 0.8 - k * 0.055, Color("2c2a28"))
			for tip in [Vector3(-2.6, 12.5, 0.8), Vector3(2.8, 13, -0.8), Vector3(0.4, 12.6, 2.4)]:
				wood.bar(Vector3(0.25, 9.4, 0), tip, 0.3, 0.14, Color("d8d4c8"), 5)
			for each in [[0.3, 13, 3, 3.2], [-2.8, 11, 2.4, 2.2], [2.9, 11.5, 2.5, 2.3], [0.2, 15.6, 2.2, 1.8]]:
				_leaf(leaves, each, Color("a6cf62"), Color("4f7f2c"), random, random.next() * 1.4)
			_leaf(leaves, [0.2, 10.4, 2.2, 1.9], Color("a6cf62"), Color("4f7f2c"), random, 2.0)
		"pine":
			var red := Color("8a5636")
			wood.bar(Vector3(0, -0.8, 0), Vector3(0.8, 8, 0), 1.0, 0.7, Color("6a4430"))
			wood.bar(Vector3(0.8, 8, 0), Vector3(0, 16.5, 0), 0.7, 0.35, red)
			for tip in [Vector3(-3.5, 14.5, 0.6), Vector3(3.8, 15, -0.6), Vector3(0.6, 15, 2.6), Vector3(0, 15.6, -2.6)]:
				wood.bar(Vector3(0.4, 12, 0), tip, 0.36, 0.14, red, 5)
			for each in [[0, 16.6, 5, 2], [-3.4, 14.6, 3, 1.5], [3.8, 15.2, 3, 1.5], [0.5, 18, 2.8, 1.2]]:
				_leaf(leaves, each, Color("5b9450"), Color("1d4222"), random, random.next() * 1.5)
			_leaf(leaves, [0.5, 14.8, 2.4, 1.3], Color("5b9450"), Color("1d4222"), random, 2.4)
		"snag":
			var grey := Color("8a7c6e")
			wood.bar(Vector3(0, -0.8, 0), Vector3(0.5, 13, 0), 1.0, 0.22, grey)
			for each in [[Vector3(0.3, 6, 0), Vector3(-3.5, 9.5, 0.8)], [Vector3(0.4, 8.5, 0), Vector3(3.2, 11.5, -0.5)], [Vector3(0.2, 4, 0), Vector3(2.5, 5.5, 1.2)],
					[Vector3(0.3, 7, 0), Vector3(0.9, 9.4, 2.4)], [Vector3(-2.1, 8.2, 0.5), Vector3(-2.6, 10.4, 0.2)]]:
				wood.bar(each[0], each[1], 0.36, 0.1, grey, 5)
		"bent":
			var bark := Color("6e5844")
			wood.bar(Vector3(0, -0.8, 0), Vector3(1.5, 4, 0), 1.0, 0.72, bark)
			wood.bar(Vector3(1.5, 4, 0), Vector3(4.5, 7.5, 0), 0.72, 0.42, bark)
			wood.bar(Vector3(4.5, 7.5, 0), Vector3(7.5, 8.5, 0.3), 0.42, 0.2, bark)
			wood.bar(Vector3(1.5, 4, 0), Vector3(0.8, 7.2, 1.2), 0.4, 0.2, bark)
			for each in [[3.5, 8.4, 4.4, 1.8], [6.6, 8.2, 2.6, 1.4], [0.8, 7.4, 2.4, 1.4]]:
				_leaf(leaves, each, Color("8aa457"), Color("435c2a"), random, 0.6)
		"palm":
			var bark := Color("8b6b45")
			for k in 9:
				var a := Vector3(3.5 * pow(k / 9.0, 2), 16.0 * k / 9.0 - (0.8 if k == 0 else 0.0), 0)
				var b := Vector3(3.5 * pow((k + 1) / 9.0, 2), 16.0 * (k + 1) / 9.0, 0)
				wood.bar(a, b, 0.95 - k * 0.035, 0.76 - k * 0.035, bark if k % 2 == 0 else bark.darkened(0.15))
			for k in 11:
				var turn := TAU * k / 11.0 + random.next() * 0.3
				var way := Vector3(cos(turn), 0, sin(turn) * 0.8)
				var rises := 0.35 + 0.9 * random.next()
				_frond(leaves, Vector3(3.5, 16, 0), way, 5.6 + random.next() * 1.4, rises, Color("6fae48"), Color("2b5a24"))
				if k % 3 == 0:
					wood.bar(Vector3(3.5, 16, 0), Vector3(3.5, 15.2, 0) + way * 2.6, 0.2, 0.08, bark, 4)
			for turn in [0.4, 2.3, 4.4]:
				wood.clump(Vector3(3.5 + cos(turn) * 0.8, 15.3, sin(turn) * 0.8), Vector3.ONE * 0.6, Color("7a5a34"), Color("4a3420"), random, 0.05)
		"cactus":
			var left := 4.0 + random.next() * 2.0
			var right := 6.0 + random.next() * 1.5
			_column(wood, Vector3(0, -0.8, 0), 11.0, 1.45, random)
			_column(wood, Vector3(-2.9, left, 0.2), left + 3.6, 0.85, random)
			wood.bar(Vector3(0, left - 0.5, 0), Vector3(-2.9, left + 0.1, 0.2), 0.8, 0.8, Color("4f7d42"))
			_column(wood, Vector3(2.7, right, -0.2), right + 2.9, 0.8, random)
			wood.bar(Vector3(0, right - 0.4, 0), Vector3(2.7, right + 0.1, -0.2), 0.7, 0.7, Color("4f7d42"))
		"mushroom":
			var caps := [Color("c86ad8"), Color("e7a0f0")] if random.next() < 0.5 else [Color("5fd8c4"), Color("a8f2e6")]
			for each in [[-1.8, 2.5, 0.7, 0.4], [0.8, 3.8, 1.0, 0.0], [2.8, 1.8, 0.55, 0.9]]:
				wood.bar(Vector3(each[0], -0.6, each[3]), Vector3(each[0] + 0.2, each[1], each[3]), 0.45 * each[2], 0.32 * each[2], Color("d9cfb8"))
				leaves.clump(Vector3(each[0] + 0.2, each[1], each[3]), Vector3(2.3, 1.25, 2.3) * each[2], caps[1], caps[0], random, 0.08)
	var mesh := ArrayMesh.new()
	wood.put(mesh)
	if not leaves.points.is_empty():
		leaves.put(mesh)
	return mesh


## A clump of the web game, which is told by where it is and how wide and high.
static func _leaf(to: Shape, each: Array, light: Color, dark: Color, random: Land.Numbers, z := 0.0) -> void:
	to.clump(Vector3(each[0], each[1], z), Vector3(each[2], each[3], each[2] * 0.95), light, dark, random)


## A frond that bows down at its tip, folded along its middle.
static func _frond(to: Shape, at: Vector3, way: Vector3, long: float, rises: float, light: Color, dark: Color) -> void:
	var aside := way.cross(Vector3.UP).normalized()
	var from := to.points.size()
	for k in 7:
		var t := k / 6.0
		var middle := at + way * long * t + Vector3.UP * (rises * 3.2 * t - (2.4 + rises * 2.4) * t * t)
		var wide := 1.05 * sin(PI * clampf(t * 0.92 + 0.08, 0.0, 1.0)) + 0.05
		var color := dark.lerp(light, 0.35 + 0.65 * t)
		to.corner(middle - aside * wide - Vector3.UP * wide * 0.45, Vector3.UP - aside, color)
		to.corner(middle, Vector3.UP, color.lightened(0.12))
		to.corner(middle + aside * wide - Vector3.UP * wide * 0.45, Vector3.UP + aside, color)
		if k > 0:
			var i := from + k * 3
			to.corners.append_array([i - 3, i, i + 1, i - 3, i + 1, i - 2, i - 2, i + 1, i + 2, i - 2, i + 2, i - 1])


## A ribbed column with a round top.
static func _column(to: Shape, foot: Vector3, top: float, r: float, random: Land.Numbers) -> void:
	var from := to.points.size()
	var sides := 24
	for ring in 8:
		var y := lerpf(foot.y, top - r, minf(1.0, ring / 3.0))
		var wide := r
		if ring > 3:
			var over := (ring - 3) / 4.0 * PI / 2.0
			y = top - r + sin(over) * r
			wide = r * cos(over)
		for i in sides + 1:
			var turn := TAU * (i % sides) / sides
			var rib := 1.0 if i % 3 != 0 else 0.84
			var out := Vector3(cos(turn), 0.25 if ring > 3 else 0.0, sin(turn))
			to.corner(Vector3(foot.x + cos(turn) * wide * rib, y, foot.z + sin(turn) * wide * rib), out, Color("7fae5e") if i % 3 != 0 else Color("2f5a2c"))
			if ring > 0 and i > 0:
				var k := from + ring * (sides + 1) + i
				to.corners.append_array([k - sides - 2, k - sides - 1, k, k - sides - 2, k, k - 1])
	random.next()
