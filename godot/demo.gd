class_name Demo
extends VBoxContainer
## A little scene of the real game where a tank uses an item, as client/components/ItemDemo.tsx: the rules beside the game
## play it (client/arsenal/demo.ts), again and again while it is shown, and a field of its own draws it.

const BOX := Vector2(576, 324)
## How much room is left around the tanks, in pixels of the field: to each side, and under the lowest.
const ASIDE := 90.0
const BELOW := 70.0
const MOST_ZOOM := 1.8

## Sends a message to the rules, and the scene that is shown now: there is one at a time.
static var ask: Callable
static var shown: Demo
static var runs := 0

var id := ""
var playing := false
var run := -1
var still := false
var view: SubViewport
var picture := TextureRect.new()
var waiting := TextureRect.new()
var field: Field
var switch: Button


func _init(of: String, plays: bool) -> void:
	id = of
	playing = plays


func _ready() -> void:
	add_theme_constant_override("separation", 6)
	var box := ColorRect.new()
	box.color = Color(0.01, 0.015, 0.04)
	box.custom_minimum_size = BOX
	box.size_flags_horizontal = SIZE_SHRINK_BEGIN
	box.clip_contents = true
	# What it is of, until it plays
	waiting.texture = Arsenal.icon(id)
	waiting.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	waiting.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	waiting.size = Vector2.ONE * BOX.y * 0.4
	waiting.position = (BOX - waiting.size) / 2.0
	waiting.modulate.a = 0.35
	box.add_child(waiting)
	picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	box.add_child(picture)
	# Over the picture, so that the button is seen without scrolling
	var above := HBoxContainer.new()
	above.custom_minimum_size.x = BOX.x
	above.size_flags_horizontal = SIZE_SHRINK_BEGIN
	var who: String = "The Target has it, and You fire." if Arsenal.items[id].scene == "them" else "You have it."
	var told := Look.label(who + " Played by the game.", 16, Look.SOFT)
	told.size_flags_horizontal = SIZE_EXPAND_FILL
	above.add_child(told)
	switch = Look.button("", func(): _turn(not playing))
	switch.name = "scene"
	above.add_child(switch)
	add_child(above)
	add_child(box)
	_turn(playing)


func _exit_tree() -> void:
	_stop()


func _turn(on: bool) -> void:
	playing = on
	switch.text = "Stop" if on else "Watch it"
	if on:
		_start()
	else:
		_stop()


func _start() -> void:
	runs += 1
	run = runs
	shown = self
	ask.call({"type": "rules:scene", "id": id, "run": run})


func _stop() -> void:
	if view != null:
		view.queue_free()
		view = null
		field = null
		picture.texture = null
		waiting.visible = true
	if run >= 0 and shown == self:
		ask.call({"type": "rules:scene", "run": run})
		shown = null
	run = -1


## The rules have been started again, and know nothing of the scene.
func again() -> void:
	_stop()
	_start()


## While the game is paused the scene is not told either: it begins anew after it.
func _process(_delta: float) -> void:
	var stands := Engine.time_scale == 0.0
	if stands != still:
		still = stands
		if playing and still:
			_stop()
		elif playing:
			_start()


func receive(told: Dictionary) -> void:
	if int(told.run) != run:
		return
	var message: Dictionary = told.message
	match message.type:
		"room":
			if field == null:
				_make_field()
			field.traces.all = message.state.settings.traces
			field.marks.walls = message.state.walls
			for each in message.state.players:
				field.names[int(each.id)] = each.name
				field.types[int(each.id)] = each.tank
		"field":
			_frame(message.field)
			field.start(message.field)
			field.visible = true
			waiting.visible = false
		_:
			if field != null and field.terrain != null:
				field.hear(message)


func _make_field() -> void:
	view = SubViewport.new()
	view.own_world_3d = true
	view.use_hdr_2d = true
	view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	# The field is as large in it as in the window of the game
	view.size_2d_override = Vector2i(1280, 720)
	view.size_2d_override_stretch = true
	field = DepthField.new() if Settings.values.depth and Settings.can_depth else Field.new()
	field.dirt_shader = load("res://shaders/dirt.gdshader")
	field.sounds.silent = true
	field.visible = false
	view.add_child(field)
	add_child(view)
	picture.texture = view.get_texture()


## Shows the part of the field with the tanks and what is between them, with the sky above them. It is chosen once, so
## that it does not jump about.
func _frame(told: Dictionary) -> void:
	var xs: Array = told.tanks.map(func(tank): return tank.x)
	var span := minf(told.width, maxf(xs.max() - xs.min() + 2 * ASIDE, told.width / MOST_ZOOM))
	var zoom: float = told.width / span
	var high: float = told.height / zoom
	var left := clampf((xs.max() + xs.min()) / 2.0 - span / 2.0, 0.0, told.width - span)
	var lowest: float = told.tanks.map(func(tank): return tank.y).max()
	var top := clampf(lowest + BELOW - high, 0.0, told.height - high)
	picture.size = BOX * zoom
	picture.position = -Vector2(left / told.width, top / told.height) * BOX * zoom
	# As fine as the window is
	view.size = Vector2i(BOX * zoom * maxf(1.0, get_viewport().get_final_transform().get_scale().x))
