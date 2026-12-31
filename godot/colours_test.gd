extends SceneTree
## Checks in a finished picture of the flat field and of the one with depth that the name of each player is in the colour of
## its tank, and that fire is orange: what makes the colours of the land soft would turn both nearly white. And that no line
## goes across a sky with an aurora, that the wind is read on a white cloud, and that the far hills have no holes.
## It needs a graphics card. Run with:
## godot --path godot --script colours_test.gd

var checked := 0
var failed := 0


func _initialize() -> void:
	_run.call_deferred()


func _check(right: bool, what: String) -> void:
	checked += 1
	if not right:
		failed += 1
	print("passed  " if right else "FAILED  ", what)


func _run() -> void:
	for sky in ["shaded", "sunset"]:
		await _look_at(Field.new(), "flat", sky)
		await _look_at(DepthField.new(), "with depth", sky)
	await _sky(Field.new(), "flat")
	await _sky(DepthField.new(), "with depth")
	await _hills()
	await _cover()
	await _text()
	print("%d checked, %d failed" % [checked, failed])
	quit(1 if failed > 0 else 0)


## The colours of a sky go softly from one row to the next: where most of a row differs from the one over it, a line is seen.
func _sky(field: Field, kind: String) -> void:
	var seed := 0
	while Land.aurora_of(seed) != "arc":
		seed += 1
	var view := SubViewport.new()
	view.own_world_3d = true
	view.use_hdr_2d = true
	view.size = Vector2i(1280, 720)
	view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	field.dirt_shader = load("res://shaders/dirt.gdshader")
	field.sounds.silent = true
	view.add_child(field)
	root.add_child(view)
	field.start({"width": 1280, "height": 720, "terrain": range(1280).map(func(_x): return [700, 720]), "tanks": [], "wind": 0,
		"scenery": {"sky": "stars", "seed": seed}})
	await create_timer(0.7).timeout
	await RenderingServer.frame_post_draw
	var image := Look.seen(view)
	var most := 0.0
	var where := 0
	for y in range(200, 560):
		var steps := []
		for x in range(0, 1280, 4):
			var over := image.get_pixel(x, y - 1)
			var here := image.get_pixel(x, y)
			steps.append(here.g - over.g)
		steps.sort()
		var step := absf(steps[steps.size() / 2])
		if step > most:
			most = step
			where = y
	_check(most < 0.012, "%s: no line goes across a sky with an aurora, the largest step is %.3f at %d" % [kind, most, where])
	view.queue_free()
	await process_frame


## The round and the wind are told on the sky: on a white cloud they are read by their dark edge.
func _text() -> void:
	var view := SubViewport.new()
	view.use_hdr_2d = true
	view.size = Vector2i(200, 100)
	view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	var white := ColorRect.new()
	white.size = view.size
	view.add_child(white)
	var main: Node = load("res://main.tscn").instantiate()
	var status: Label = main.get_node("Over/Status").duplicate()
	main.queue_free()
	status.text = "HHHH"
	status.position = Vector2(20, 20)
	view.add_child(status)
	root.add_child(view)
	for i in 3:
		await process_frame
	await RenderingServer.frame_post_draw
	var image := Look.seen(view)
	var dark := _part(image, Rect2i(0, 0, 200, 100)).filter(func(color): return color.r < 0.4).size()
	_check(dark > 150, "a white text on white has a dark edge, of %d pixels" % dark)
	view.queue_free()
	await process_frame


## Under the top of the far hills there are hills all the way down: the sky is not seen through them.
func _hills() -> void:
	var view := SubViewport.new()
	view.own_world_3d = true
	view.use_hdr_2d = true
	view.size = Vector2i(1280, 720)
	view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	var field := DepthField.new()
	field.dirt_shader = load("res://shaders/dirt.gdshader")
	field.sounds.silent = true
	view.add_child(field)
	root.add_child(view)
	field.start({"width": 1280, "height": 720, "terrain": range(1280).map(func(_x): return [700, 720]), "tanks": [], "wind": 0, "scenery": {"sky": "plain", "seed": 3}})
	field.environment.background_mode = Environment.BG_COLOR
	field.environment.background_color = Color.BLACK
	field.pane.visible = false
	field.backdrop.visible = false
	var pictures: Array[Image] = []
	for shown in [true, false]:
		field.hills.visible = shown
		await create_timer(0.4).timeout
		await RenderingServer.frame_post_draw
		pictures.append(Look.seen(view))
	var holes := 0
	var hills := 0
	# Not at the sides, where the frame of the field is
	for x in range(8, 1272, 4):
		var under := false
		for y in range(100, 690, 2):
			var with := pictures[0].get_pixel(x, y)
			var without := pictures[1].get_pixel(x, y)
			if absf(with.r - without.r) + absf(with.g - without.g) + absf(with.b - without.b) > 0.06:
				under = true
				hills += 1
			elif under:
				holes += 1
	_check(hills > 10000 and holes == 0, "the far hills have no holes: %d places of them, and %d that are open" % [hills, holes])
	view.queue_free()
	await process_frame


func _look_at(field: Field, kind: String, sky: String) -> void:
	var view := SubViewport.new()
	view.own_world_3d = true
	view.use_hdr_2d = true
	view.size = Vector2i(1280, 720)
	view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	field.dirt_shader = load("res://shaders/dirt.gdshader")
	field.sounds.silent = true
	view.add_child(field)
	root.add_child(view)
	var columns := range(1280).map(func(_x): return [450, 720])
	var tanks := range(4).map(func(id): return {"id": id, "x": 200 + 200 * id, "y": 450, "energy": 100, "angle": 45, "width": 28.0, "shield": 0, "shieldMax": 0})
	field.start({"width": 1280, "height": 720, "terrain": columns, "tanks": tanks, "wind": 0, "scenery": {"sky": sky, "seed": 3}})
	for id in 4:
		field.names[id] = "HHHH"
	field.burn(1, 1000, range(120).map(func(_x): return 5), "napalm")
	await create_timer(0.7).timeout
	await RenderingServer.frame_post_draw
	var image := Look.seen(view)
	for id in 4:
		var wanted := (Field.COLORS[id].lightened(0.35) * 1.4).clamp()
		# The letters are 34 pixels above the ground of the tank
		var far := INF
		for color in _part(image, Rect2i(200 + 200 * id - 16, 404, 32, 10)):
			far = minf(far, Vector3(color.r, color.g, color.b).distance_to(Vector3(wanted.r, wanted.g, wanted.b)))
		_check(far < 0.12, "%s, %s: the name of player %d is in its colour, %.2f from it" % [kind, sky, id, far])
	var burns := _part(image, Rect2i(1010, 425, 100, 22)).filter(func(color): return color.r > 0.95 and color.g > 0.5 and color.b < 0.4)
	_check(burns.size() > 50, "%s, %s: fire is yellow and orange, in %d pixels" % [kind, sky, burns.size()])
	view.queue_free()
	await process_frame


func _part(image: Image, part: Rect2i) -> Array[Color]:
	var all: Array[Color] = []
	for y in range(part.position.y, part.end.y):
		for x in range(part.position.x, part.end.x):
			all.append(image.get_pixel(x, y).clamp())
	return all


## A panel over something white is as dark as the web game's, in which the colours are blended as they are written.
func _cover() -> void:
	var view := SubViewport.new()
	view.use_hdr_2d = true
	view.size = Vector2i(200, 100)
	view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	var white := ColorRect.new()
	white.size = view.size
	view.add_child(white)
	root.add_child(view)
	for part in [0.8, 0.88, 0.98]:
		var panel := Panel.new()
		panel.size = view.size
		panel.add_theme_stylebox_override("panel", Look.box(Color(0.0, 0.0, 0.0, part), Color.TRANSPARENT, 0, 0))
		view.add_child(panel)
		for i in 3:
			await process_frame
		var got := Look.seen(view).get_pixel(100, 50).r
		_check(absf(got - (1.0 - part)) < 0.03, "a panel of %d %% lets %.2f of white through" % [roundi(part * 100), got])
		panel.free()
	view.queue_free()
