extends SceneTree
## Where Napalm has burnt a cliff, the field with depth shows it black without gaps, and a wall that it has not touched
## stays as it was. The same picture before and after it. The streams that run down the slopes in front are looked at apart:
## they are only under the pool, and stay when a second one comes. The smoke of the fires there is seen before the ground of
## the plane of play only. Needs a graphics card:
##
##   godot --path godot --script depth/burnt_test.gd

const LARGER := 2
## A wall that goes straight up from the bottom of the slope. The pool lies on the slope, the bottom and over the wall.
const WALL := 850

var failed := 0


## Streams that never come down, for what is burnt in the plane of play alone.
class Dry:
	extends Streams

	func change(terrain: Terrain, _burns: Dictionary) -> void:
		come.resize(terrain.columns.size())
		_tell_come()


func _initialize() -> void:
	_run.call_deferred()


func _run() -> void:
	for steep in [1.0, 1.5, 2.0, 3.0, 6.0]:
		await _burn(steep)
	await _run_down()
	await _smoke()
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

	# A second pool, a moment after it has come
	field.burn(1, 0, range(300).map(func(_x): return 4), "napalm")
	field.change([{"op": "scorch", "x": 0, "depths": range(300).map(func(_x): return 4)}], [], [])
	var second := await _picture(view, 0.05)
	var stays := 0
	for y in range(400, 600, 2):
		for x in range(0, 1280, 2):
			stays += int(_is_black(before, after, x * LARGER, y * LARGER) and _is_black(before, second, x * LARGER, y * LARGER))
	_check("what has burnt stays black when a second pool comes: %d of %d places" % [stays, under], stays > under * 0.9)
	view.queue_free()


## Smoke everywhere on the slopes, and nothing else: before the sky and in an open tunnel there is none of it.
func _smoke() -> void:
	var field := _field(range(1280).map(func(x): return [330 + int(120 * sin(x / 90.0)), 540, 580, 720] if x > 700 else [330 + int(120 * sin(x / 90.0)), 720]))
	var view: SubViewport = field.get_parent()
	await create_timer(0.3).timeout
	field.set_process(false)
	for each in field.get_children():
		if each is CanvasItem:
			each.visible = false
	for each in field.space.get_children():
		if each is VisualInstance3D:
			each.visible = each == field.slope_fires
	field.environment.glow_enabled = false
	field.environment.volumetric_fog_enabled = false
	field.slope_fires.begin(0.0)
	for x in range(20, 1280, 40):
		for z in [30, 90, 150]:
			field.slope_fires.smoke(Vector3(x, field.terrain._ground_at(x) + 40, z), Fires.TREE, 4.0, x + z, 6)
	field.slope_fires.finish(field.pane.material_override)
	var seen := await _picture(view, 0.1)
	var before_ground := 0
	var elsewhere := 0
	for y in range(100, 716, 3):
		for x in range(6, 1274, 3):
			if seen.get_pixel(x * LARGER, y * LARGER).get_luminance() > 0.02:
				var column := field.terrain.columns[x]
				var inside := range(0, column.size(), 2).any(func(i): return y >= column[i] and y <= column[i + 1])
				before_ground += int(inside)
				elsewhere += int(not inside)
	_check("the smoke on the slopes is seen before the ground: %d places" % before_ground, before_ground > 500)
	_check("and nowhere else: %d places" % elsewhere, elsewhere == 0)
	if OS.get_cmdline_user_args().size() > 0:
		seen.save_png("%s/smoke.png" % OS.get_cmdline_user_args()[0])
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


func _picture(view: SubViewport, after := 0.8) -> Image:
	await create_timer(after).timeout
	await RenderingServer.frame_post_draw
	return Look.seen(view)


func _is_black(before: Image, after: Image, x: int, y: int) -> bool:
	return after.get_pixel(x, y).get_luminance() < before.get_pixel(x, y).get_luminance() * 0.8


func _check(what: String, right: bool) -> void:
	print("passed  " if right else "FAILED  ", what)
	failed += 0 if right else 1
