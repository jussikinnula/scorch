class_name Models
## The shapes that stand or fly in the field, made of code: what the tanks (tanks.gd) and the shots (shots.gd) are made with. Their sizes are those of the flat field,
## in pixels of it (Field.TYPES), and a pixel is 0.01 in the world.

const PIXEL := 0.01


static func paint(color: Color, metal := 0.25, rough := 0.5, edge := true) -> StandardMaterial3D:
	var made := StandardMaterial3D.new()
	made.albedo_color = color
	made.metallic = metal
	made.roughness = rough
	made.rim_enabled = true
	made.rim = 0.35
	# The colour tells whose it is: the haze must not wash it out
	made.disable_fog = true
	if edge:
		made.next_pass = dark_edge()
	return made


## A thin dark edge, so that it is told from the ground and the sky in every light.
static func dark_edge() -> StandardMaterial3D:
	var dark := StandardMaterial3D.new()
	dark.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	dark.albedo_color = Color(0.015, 0.012, 0.02)
	dark.cull_mode = BaseMaterial3D.CULL_FRONT
	dark.grow = true
	dark.grow_amount = 0.32 * PIXEL
	return dark


## A tank in the shadow of smoke or of a shot is darker: from 0 to 1, how much light is left to it.
static func shade(model: Node3D, left: float) -> void:
	if absf(model.get_meta("lit", 1.0) - left) < 0.01:
		return
	model.set_meta("lit", left)
	for each in model.find_children("*", "MeshInstance3D", true, false):
		var own: StandardMaterial3D = each.material_override
		if not own.has_meta("color"):
			own.set_meta("color", own.albedo_color)
		var color: Color = own.get_meta("color")
		own.albedo_color = Color(color.r * left, color.g * left, color.b * left)
		if own.emission_enabled:
			own.emission = own.albedo_color


static func _add(to: Node3D, mesh: Mesh, material: Material, at: Vector3, turn := Vector3.ZERO) -> MeshInstance3D:
	var made := MeshInstance3D.new()
	made.mesh = mesh
	made.material_override = material
	made.position = at * PIXEL
	made.rotation = turn
	to.add_child(made)
	return made


## An outline (x to the right, y up, against the clock) with a depth, and its front and back edges cut off.
static func slab(outline: PackedVector2Array, depth: float, cut := 0.7) -> ArrayMesh:
	return _slab(outline, depth, cut).commit()


## The same as arrays, which another thread can make: a mesh is made by the thread that draws.
static func slab_arrays(outline: PackedVector2Array, depth: float, cut := 0.7) -> Array:
	return _slab(outline, depth, cut).commit_to_arrays()


static func _slab(outline: PackedVector2Array, depth: float, cut: float) -> SurfaceTool:
	var middle := Vector2.ZERO
	for each in outline:
		middle += each / outline.size()
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	tool.set_smooth_group(-1)
	var rings: Array = []
	for ring in [[depth / 2, cut], [depth / 2 - cut, 0.0], [cut - depth / 2, 0.0], [-depth / 2, cut]]:
		var points := PackedVector3Array()
		for each in outline:
			var p := each.move_toward(middle, ring[1])
			points.append(Vector3(p.x, p.y, ring[0]) * PIXEL)
		rings.append(points)
	var count := outline.size()
	for r in 3:
		for i in count:
			var k := (i + 1) % count
			for p in [rings[r][i], rings[r][k], rings[r + 1][k], rings[r][i], rings[r + 1][k], rings[r + 1][i]]:
				tool.add_vertex(p)
	for i in range(1, count - 1):
		for p in [rings[0][0], rings[0][i + 1], rings[0][i], rings[3][0], rings[3][i], rings[3][i + 1]]:
			tool.add_vertex(p)
	tool.generate_normals()
	return tool


## A shape turned around the x axis: its points are how far along and how thick.
static func turned(points: PackedVector2Array, sides := 24) -> ArrayMesh:
	if points[0].x > points[-1].x:
		# From the back to the front, or its surface would face inwards
		points = points.duplicate()
		points.reverse()
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in points.size() - 1:
		tool.set_smooth_group(-1 if absf(points[i].x - points[i + 1].x) < 0.01 else 0)
		for k in sides:
			var corners: Array[Vector3] = []
			for each in [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]]:
				var way := Vector2.from_angle(TAU * each[1] / sides)
				var p := points[each[0]]
				corners.append(Vector3(p.x, way.x * p.y, way.y * p.y) * PIXEL)
			for p in [corners[0], corners[1], corners[2], corners[0], corners[2], corners[3]]:
				tool.add_vertex(p)
	tool.generate_normals()
	return tool.commit()
