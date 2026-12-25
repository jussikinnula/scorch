class_name Models
## The shapes that stand or fly in the field, made of code: the shots, and what the tanks (tanks.gd) are made with. Their sizes are those of the flat field,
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
		# A thin dark edge, so that it is told from the ground and the sky in every light
		var dark := StandardMaterial3D.new()
		dark.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		dark.albedo_color = Color(0.015, 0.012, 0.02)
		dark.cull_mode = BaseMaterial3D.CULL_FRONT
		dark.grow = true
		dark.grow_amount = 0.32 * PIXEL
		made.next_pass = dark
	return made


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


## A shot whose nose is at 0 and that flies to the right. The fat bomb of the web game for the nukes, and for the rest a
## rocket or a ball: their own shapes are not made in 3D.
static func shot(weapon: String, shape: Dictionary, warhead: bool) -> Node3D:
	var made := Node3D.new()
	var size := Projectiles.SIZE
	if weapon in ["nuke", "baby-nuke"]:
		var long := (20.0 if weapon == "nuke" else 13.0) * size
		var r := (5.8 if weapon == "nuke" else 3.7) * size
		var coal := paint(Color("24262b"), 0.5, 0.35)
		var red := paint(Color("d8231c"), 0.2, 0.3)
		var yellow := paint(Color("f2c21c"), 0.1, 0.45, false)
		var nose := PackedVector2Array()
		for i in 9:
			var t := i / 8.0
			nose.append(Vector2(-long * 0.3 * (1.0 - cos(t * PI / 2)), r * sin(t * PI / 2)))
		_add(made, turned(nose), red, Vector3.ZERO)
		_add(made, turned(PackedVector2Array([Vector2(-long * 0.3, r), Vector2(-long * 0.45, r * 1.02), Vector2(-long * 0.62, r * 0.86), Vector2(-long * 0.95, r * 0.36), Vector2(-long * 0.95, 0)])), coal, Vector3.ZERO)
		_add(made, turned(PackedVector2Array([Vector2(-long * 0.34, r * 1.03), Vector2(-long * 0.4, r * 1.05)])), yellow, Vector3.ZERO)
		for i in 4:
			var fin := slab(PackedVector2Array([Vector2(-long, 0), Vector2(-long * 0.66, 0), Vector2(-long * 0.86, r), Vector2(-long, r)]), 0.6, 0.1)
			_add(made, fin, coal, Vector3.ZERO, Vector3(PI / 4 + i * PI / 2, 0, 0))
		var ring := turned(PackedVector2Array([Vector2(-long, r * 1.02), Vector2(-long * 0.86, r * 1.02), Vector2(-long * 0.86, r * 0.88), Vector2(-long, r * 0.88), Vector2(-long, r * 1.02)]))
		_add(made, ring, coal, Vector3.ZERO)
	elif shape.has("flame") or warhead:
		var long: float = maxf(8.0, shape.half * 3.2) * size
		var r: float = maxf(1.6, shape.half * 0.5) * size
		_add(made, turned(PackedVector2Array([Vector2(0, 0), Vector2(-long * 0.12, r * 0.6), Vector2(-long * 0.3, r)])), paint(Color("c8261f"), 0.2, 0.4), Vector3.ZERO)
		_add(made, turned(PackedVector2Array([Vector2(-long * 0.3, r), Vector2(-long * 0.95, r), Vector2(-long, r * 0.6), Vector2(-long, 0)])), paint(Color("a9afb5"), 0.6, 0.35), Vector3.ZERO)
		for i in 4:
			var fin := slab(PackedVector2Array([Vector2(-long, r * 0.8), Vector2(-long * 0.7, r * 0.8), Vector2(-long, r * 2.1)]), 0.5, 0.1)
			_add(made, fin, paint(Color("4a4e55"), 0.5, 0.4), Vector3.ZERO, Vector3(i * PI / 2, 0, 0))
	else:
		var ball := SphereMesh.new()
		ball.radius = maxf(1.6, shape.get("half", 2.0) * size) * PIXEL
		ball.height = ball.radius * 2
		var color := Color("3a3d44")
		if shape.has("light"):
			color = Color8(int(shape.light.color[0]), int(shape.light.color[1]), int(shape.light.color[2]))
		_add(made, ball, paint(color, 0.5, 0.35), Vector3.ZERO)
	return made
