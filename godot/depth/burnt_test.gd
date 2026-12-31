extends SceneTree
## Where Napalm has burnt a cliff, the field with depth shows it black without gaps, and a wall that it has not touched
## stays as it was. The same picture before and after it. The streams that run down the slopes in front are looked at apart:
## they are only under the pool. Needs a graphics card:
##
##   godot --path godot --script depth/burnt_test.gd

const LARGER := 2
## A wall that goes straight up from the bottom of the slope. The pool lies on the slope, the bottom and over the wall.
const WALL := 850

var failed := 0


## Streams that never come down, for what is burnt in the plane of play alone.
class Dry:
	extends Streams

	func running(_burns: Dictionary) -> Vector3:
		return Vector3(-10000, 10000, 0)


func _initialize() -> void:
	_run.call_deferred()


func _run() -> void:
	for steep in [1.0, 1.5, 2.0, 3.0, 6.0]:
		await _burn(steep)
	await _run_down()
	print("%d failed" % failed)
	quit(1 if failed > 0 else 0)


func _burn(steep: float) -> void:
	var field := _field(range(1280).map(func(x): return [_ground(x, steep), 720]))
	var view: SubViewport = field.get_parent()
	field.streams.free()
	field.streams = Dry.new()
	field.space.add_child(field.streams)
	var before := await _picture(view)
	field.change([{"op": "scorch", "x": 500, "depths": range(400).map(func(_x): return 4)}], [], [])
	var after := await _picture(view)

	# From the edge of the plane of play inwards each row is black to where it ends, and not black again after a gap
	var gaps := 0
	var black := 0
	# From under what is black on the level ground above the slope, which has an end of its own
	for y in range(360, 540):
		var inside := int((560 + (y - 330) / steep) * LARGER)
		var row := range(6, 60).map(func(i): return _is_black(before, after, inside - i, y * LARGER))
		black += row.count(true)
		gaps += row.slice(0, maxi(row.rfind(true), 0)).count(false)
	_check("a slope of %.1f that has burnt is black: %d pixels, and %d gaps" % [steep, black, gaps], black > 180 * 10 and gaps < 10)
	var stripes := 0
	for y in range(450 * LARGER, 530 * LARGER):
		for x in range((WALL + 1) * LARGER, (WALL + 25) * LARGER):
			stripes += int(_is_black(before, after, x, y))
	_check("the wall beside it that has not burnt is not black: %d pixels" % stripes, stripes == 0)
	if OS.get_cmdline_user_args().size() > 0:
		after.get_region(Rect2i(980, 560, 900, 640)).save_png("%s/burnt-%.1f.png" % [OS.get_cmdline_user_args()[0], steep])
	view.queue_free()


## The same on a level field: a pool at its left edge.
func _run_down() -> void:
	var field := _field(range(1280).map(func(_x): return [330, 720]))
	var view: SubViewport = field.get_parent()
	var before := await _picture(view)
	field.change([{"op": "scorch", "x": 0, "depths": range(300).map(func(_x): return 4)}], [], [])
	var after := await _picture(view)
	var under := 0
	var beside := 0
	for y in range(400, 600, 2):
		for x in range(0, 1280, 2):
			if _is_black(before, after, x * LARGER, y * LARGER):
				under += 1
				# The eye is over the middle, so what is nearer is seen further out
				beside += int(x > 330)
	_check("Napalm runs down the slope in front: %d places" % under, under > 500)
	_check("but not beside the pool: %d places" % beside, beside == 0)
	if OS.get_cmdline_user_args().size() > 0:
		after.save_png("%s/streams.png" % OS.get_cmdline_user_args()[0])
	view.queue_free()


func _field(land: Array) -> DepthField:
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
	field.start({"width": 1280, "height": 720, "terrain": land, "tanks": [], "wind": 0, "scenery": {"sky": "shaded", "seed": 3}})
	field.trees.all.clear()
	return field


static func _ground(x: int, steep: float) -> int:
	return 330 if x < 560 else mini(330 + int((x - 560) * steep), 560) if x < WALL else 420


func _picture(view: SubViewport) -> Image:
	await create_timer(0.8).timeout
	await RenderingServer.frame_post_draw
	return Look.seen(view)


func _is_black(before: Image, after: Image, x: int, y: int) -> bool:
	return after.get_pixel(x, y).get_luminance() < before.get_pixel(x, y).get_luminance() * 0.8


func _check(what: String, right: bool) -> void:
	print("passed  " if right else "FAILED  ", what)
	failed += 0 if right else 1
