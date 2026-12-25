extends SceneTree
## Checks on the graphics chip that the plane of play is not changed by the depth: every pixel of a picture as large as
## the field shows dirt exactly where the game has it, from any place of the eye, before, during and after a Nuke. It
## needs a window. Run with:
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
	print("%d pictures checked, %d pixels differ" % [checked, wrong])
	quit(1 if wrong > 0 or checked == 0 else 0)


## Counts the pixels that show something else than the dirt of the game.
func _differences(picture: Image, field: DepthField, falls: float) -> int:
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
