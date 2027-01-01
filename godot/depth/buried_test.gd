extends SceneTree
## A tank under the ground is seen through the dirt, and so is which way its gun points; but fainter than one that stands on
## the ground, of which nothing is drawn twice. Needs a graphics card, and with a folder saves its pictures there:
##
##   godot --path godot --script depth/buried_test.gd [-- <folder>]

const LARGER := 2
const AT := Vector2(400, 400)

var failed := 0


func _initialize() -> void:
	_run.call_deferred()


func _run() -> void:
	var view := SubViewport.new()
	view.own_world_3d = true
	view.use_hdr_2d = true
	view.size = Vector2i(1280, 720) * LARGER
	view.size_2d_override = Vector2i(1280, 720)
	view.size_2d_override_stretch = true
	view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	var field := DepthField.new()
	field.dirt_shader = load("res://shaders/dirt.gdshader")
	field.sounds.silent = true
	view.add_child(field)
	root.add_child(view)
	var tank := {"id": 1, "x": AT.x, "y": AT.y, "angle": 30.0, "energy": 100, "shield": 0, "shieldMax": 0, "width": 28}
	# The sky stands still, and nothing grows
	field.start({"width": 1280, "height": 720, "terrain": range(1280).map(func(_x): return [400, 720]), "tanks": [tank], "wind": 0, "scenery": {"sky": "shaded", "seed": 3}})
	field.trees.all.clear()
	field.labels.visible = false
	var stands := await _picture(view, "stands")
	field.change([{"op": "fill", "x": 400, "y": 400, "r": 60}], [tank], [])
	var right := await _picture(view, "right")
	tank.angle = 150.0
	var left := await _picture(view, "left")
	# The dirt alone: the tank is there, and nothing of it is shown through
	Tanks.show_through(field.models[1], false, Color.WHITE)
	field.models[1].set_meta("covered", true)
	var dirt := await _picture(view, "dirt")

	var body := Rect2(AT + Vector2(-10, -8), Vector2(20, 7))
	# Where the end of the gun is, to each side
	var high := Vector2(0, -Tanks.pivot("tank") - 0.5 * 14.0)
	var to_right := Rect2(AT + high + Vector2(12.1 - 2, -2), Vector2(4, 4))
	var to_left := Rect2(AT + high + Vector2(-12.1 - 2, -2), Vector2(4, 4))
	_check("the body of a tank in the dirt is seen: %.3f" % _apart(right, dirt, body), _apart(right, dirt, body) > 0.08)
	_check("its gun is seen where it points, to the right: %.3f" % _apart(right, dirt, to_right), _apart(right, dirt, to_right) > 0.08)
	_check("and not to the left: %.3f" % _apart(right, dirt, to_left), _apart(right, dirt, to_left) < 0.02)
	_check("when it is turned it is seen to the left: %.3f" % _apart(left, dirt, to_left), _apart(left, dirt, to_left) > 0.08)
	_check("and no more to the right: %.3f" % _apart(left, dirt, to_right), _apart(left, dirt, to_right) < 0.02)
	_check("it is not as one that stands on the ground: %.3f" % _apart(right, stands, body), _apart(right, stands, body) > 0.08)
	print("%d failed" % failed)
	quit(1 if failed > 0 else 0)


## How far two pictures are from each other in a part of the field, in the mean of its pixels.
func _apart(a: Image, b: Image, part: Rect2) -> float:
	var sum := 0.0
	var count := 0
	for y in range(int(part.position.y * LARGER), int(part.end.y * LARGER)):
		for x in range(int(part.position.x * LARGER), int(part.end.x * LARGER)):
			var one := a.get_pixel(x, y)
			var other := b.get_pixel(x, y)
			sum += (absf(one.r - other.r) + absf(one.g - other.g) + absf(one.b - other.b)) / 3.0
			count += 1
	return sum / count


func _picture(view: SubViewport, name_of: String) -> Image:
	await create_timer(0.7).timeout
	await RenderingServer.frame_post_draw
	var seen := Look.seen(view)
	if OS.get_cmdline_user_args().size() > 0:
		seen.get_region(Rect2i(Vector2i(AT) * LARGER - Vector2i(150, 150), Vector2i(300, 200))).save_png("%s/buried-%s.png" % [OS.get_cmdline_user_args()[0], name_of])
	return seen


func _check(what: String, right: bool) -> void:
	print("passed  " if right else "FAILED  ", what)
	failed += 0 if right else 1
