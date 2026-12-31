extends SceneTree
## Checks on the graphics chip that the plane of play is not changed by the depth: every pixel of a picture as large as
## the field shows dirt exactly where the game has it, from any place of the eye, before, during and after a Nuke. It
## needs a window. The flat field is checked in the same way, and that its edges have no steps in a larger window. Run with:
## godot --path godot --script depth/plane_test.gd --resolution 1280x720

const EYES := [DepthField.EYE, Vector3(-300, 40, 1500), Vector3(250, -200, 900)]

var wrong := 0


func _init() -> void:
	_run.call_deferred()


func _run() -> void:
	var field := DepthField.new()
	field.dirt_shader = load("res://shaders/dirt.gdshader")
	root.add_child(field)
	field.sounds.mute(true)
	var checked := 0
	for line in FileAccess.get_file_as_string("res://example.jsonl").split("\n", false):
		var told: Array = JSON.parse_string(line)
		var message: Dictionary = told[1]
		if message.type == "field":
			if checked > 0:
				break
			field.start(message.field)
		elif message.type == "terrain" and not message.changes.is_empty():
			field.change(message.changes, message.tanks, [])
		else:
			continue
		# Only the dirt in the plane of play, in white on black
		field.visible = false
		field.space.visible = true
		root.disable_3d = false
		field.lens.visible = false
		field.environment.glow_enabled = false
		field.environment.volumetric_fog_enabled = false
		field.environment.tonemap_mode = Environment.TONE_MAPPER_LINEAR
		root.msaa_3d = Viewport.MSAA_DISABLED
		root.screen_space_aa = Viewport.SCREEN_SPACE_AA_DISABLED
		for each in field.space.get_children():
			if each is VisualInstance3D or each is Node3D and not each is Camera3D:
				each.visible = each == field.pane
		field.pane.material_override.set_shader_parameter("mask", true)
		field.set_process(false)
		field.position = Vector2.ZERO
		var states := [-1.0, 0.25] if not field.terrain.falling.is_empty() else [-1.0]
		for falls in states:
			field.falling_for = falls
			field._upload()
			for eye in EYES:
				field.eye = eye
				field._frame()
				for i in 3:
					await process_frame
				await RenderingServer.frame_post_draw
				checked += 1
				wrong += _differences(root.get_texture().get_image(), field, falls)
	field.free()
	checked += await _flat()
	var steps := await _steps()
	print("%d pictures checked, %d pixels differ, %d steps" % [checked, wrong, steps])
	quit(1 if wrong > 0 or steps > 0 or checked == 0 else 0)


## The flat field with nothing but its dirt, in white.
func _only_dirt() -> Field:
	var field := Field.new()
	field.dirt_shader = load("res://shaders/dirt.gdshader")
	root.add_child(field)
	field.sounds.mute(true)
	field.dirt.material.set_shader_parameter("mask", true)
	return field


func _hide_others(field: Field) -> void:
	field.set_process(false)
	field.position = Vector2.ZERO
	for each in field.find_children("*", "", true, false):
		if each is WorldEnvironment:
			each.environment = null
		elif each is CanvasLayer:
			each.visible = false
		elif each is CanvasItem and each != field.dirt and not each.is_ancestor_of(field.dirt):
			each.visible = false
	field.dirt.visible = true
	# The tanks are drawn by the field itself
	field.tanks = []
	field.queue_redraw()


func _flat() -> int:
	var field := _only_dirt()
	var checked := 0
	for line in FileAccess.get_file_as_string("res://example.jsonl").split("\n", false):
		var message: Dictionary = JSON.parse_string(line)[1]
		if message.type == "field":
			if checked > 0:
				break
			field.start(message.field)
		elif message.type == "terrain" and not message.changes.is_empty():
			field.change(message.changes, message.tanks, [])
		else:
			continue
		_hide_others(field)
		field.falling_for = -1.0
		field._upload()
		for i in 3:
			await process_frame
		await RenderingServer.frame_post_draw
		checked += 1
		wrong += _differences(root.get_texture().get_image(), field, -1.0)
	field.free()
	return checked


## A slope of 45 degrees, four times as large: the edge moves by a pixel for each pixel to the side, and not by four at once.
func _steps() -> int:
	var field := _only_dirt()
	field.start({"width": 1280, "height": 720, "terrain": range(1280).map(func(x): return [clampi(x, 50, 650), 720]), "tanks": [], "wind": 0,
		"scenery": {"sky": "plain", "seed": 3}})
	_hide_others(field)
	field.scale = Vector2(4, 4)
	field.position = Vector2(-400, -400)
	for i in 3:
		await process_frame
	await RenderingServer.frame_post_draw
	var picture := root.get_texture().get_image()
	var steps := 0
	var before := -1
	for x in range(100, 600):
		var y := 0
		while y < 719 and picture.get_pixel(x, y).r < 0.5:
			y += 1
		if before >= 0 and absi(y - before) > 2:
			steps += 1
		before = y
	field.free()
	return steps


## Counts the pixels that show something else than the dirt of the game.
func _differences(picture: Image, field: Field, falls: float) -> int:
	if picture.get_size() != Vector2i(field.size):
		printerr("The window is ", picture.get_size(), ", and has to be as large as the field")
		return 1
	picture.convert(Image.FORMAT_RGB8)
	var bytes := picture.get_data()
	var width := int(field.size.x)
	var down := int(Field.FALL_GRAVITY / 2.0 * falls * falls)
	var found := 0
	for x in width:
		var column: PackedInt32Array = field.terrain.columns[x]
		if falls >= 0.0 and field.terrain.falling.has(x):
			column = field.terrain.fallen(x, down)[0]
		var run := 0
		for y in int(field.size.y):
			while run < column.size() and y >= column[run + 1]:
				run += 2
			var dirt := run < column.size() and y >= column[run]
			if (bytes[(y * width + x) * 3] > 127) != dirt:
				found += 1
	return found
