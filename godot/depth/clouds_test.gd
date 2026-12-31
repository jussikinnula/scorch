extends SceneTree
## The clouds go with the wind, in the flat sky and in the one behind the field with depth. Needs a graphics card:
##
##   godot --path godot --script depth/clouds_test.gd

const SIZE := Vector2i(640, 360)
## So hard a wind takes them a little way in the first second.
const GALE := 800.0

var failed := 0


func _initialize() -> void:
	_run.call_deferred()


func _run() -> void:
	var noise := Field._noise(FastNoiseLite.TYPE_SIMPLEX_SMOOTH, 512, 0.012)
	await noise.changed
	for shader in ["res://shaders/sky.gdshader", "res://depth/sky.gdshader"]:
		var paints: Array[ShaderMaterial] = []
		var views: Array[SubViewport] = []
		for wind in [0.0, GALE, -GALE]:
			paints.append(_paint(shader, noise, wind))
			views.append(_view(paints[-1]))
		await create_timer(1.0).timeout
		await RenderingServer.frame_post_draw
		var pictures := views.map(func(view): return view.get_texture().get_image())
		var right := _moved(pictures[0], pictures[1])
		var left := _moved(pictures[0], pictures[2])
		_check("%s: they go %d pixels to the right with a wind to the right" % [shader, right], right > 3)
		_check("%s: and %d to the left with one to the left" % [shader, -left], left < -3)
		for view in views:
			view.free()
	print("%d failed" % failed)
	quit(1 if failed > 0 else 0)


func _paint(shader: String, noise: Texture2D, wind: float) -> ShaderMaterial:
	var paint := ShaderMaterial.new()
	paint.shader = load(shader)
	var palette: Dictionary = Field.SKIES.plain
	for each in ["top", "middle", "low"]:
		paint.set_shader_parameter(each, Color(palette[each]))
	paint.set_shader_parameter("sun_color", Color(palette.sun))
	paint.set_shader_parameter("size", Vector2(SIZE))
	# The sun stands still, so it is not seen here
	paint.set_shader_parameter("sun", Vector2(300, 60))
	paint.set_shader_parameter("sun_size", 0.0)
	paint.set_shader_parameter("sun_glow", 0.0)
	paint.set_shader_parameter("noise", noise)
	paint.set_shader_parameter("clouds", 0.8)
	paint.set_shader_parameter("wind", wind)
	return paint


func _view(paint: ShaderMaterial) -> SubViewport:
	var view := SubViewport.new()
	view.size = SIZE
	view.own_world_3d = true
	view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	if paint.shader.get_mode() == Shader.MODE_CANVAS_ITEM:
		var pane := Polygon2D.new()
		pane.polygon = PackedVector2Array([Vector2.ZERO, Vector2(SIZE.x, 0), SIZE, Vector2(0, SIZE.y)])
		pane.material = paint
		view.add_child(pane)
	else:
		# The pane is 2.7 times the field, which is in the middle of it
		var pane := MeshInstance3D.new()
		pane.mesh = QuadMesh.new()
		pane.mesh.size = Vector2(SIZE) / SIZE.y * 2.7
		pane.material_override = paint
		pane.position.z = -2.0
		var camera := Camera3D.new()
		camera.projection = Camera3D.PROJECTION_ORTHOGONAL
		camera.size = 1.0
		view.add_child(pane)
		view.add_child(camera)
	root.add_child(view)
	return view


## How far to the right the second picture has gone from the first, in pixels: where a band of the heaps differs the least.
func _moved(before: Image, after: Image) -> int:
	var best := 0
	var least := INF
	for by in range(-60, 61):
		var differs := 0.0
		for y in range(120, 180, 6):
			for x in range(80, SIZE.x - 80, 4):
				differs += absf(before.get_pixel(x, y).r - after.get_pixel(x + by, y).r)
		if differs < least:
			least = differs
			best = by
	return best


func _check(what: String, right: bool) -> void:
	print("%s  %s" % ["passed" if right else "FAILED", what])
	failed += 0 if right else 1
