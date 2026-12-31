extends SceneTree
## Checks that what stands in the flat field is lit by all that shines, in its colour.
## Run with: godot --headless --path godot --script light_test.gd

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
	var field := Field.new()
	field.dirt_shader = load("res://shaders/dirt.gdshader")
	field.sounds.silent = true
	root.add_child(field)
	field.start({"width": 1280, "height": 720, "terrain": range(1280).map(func(_x): return [500, 720]), "tanks": [], "wind": 0,
		"scenery": {"sky": "plain", "seed": 3}})
	field.set_process(false)
	var at := Vector2(600, 500)
	field._light()
	_check(field.shine_at(at) == Color(0, 0, 0, 0), "it is dark when nothing shines")

	field.lit_by = [{"at": Vector4(600, 500, 300, 2.0), "color": Color(0.55, 0.22, 1.0)}]
	var violet := field.shine_at(at)
	_check(violet.b > violet.r and violet.r > violet.g, "plasma shines violet")
	_check(field.shine_at(Vector2(700, 500)).b < violet.b, "and less far from it")
	_check(field.shine_at(Vector2(950, 500)) == Color(0, 0, 0, 0), "and not where it does not reach")

	field.lit_by[0].at.w = 100.0
	var bright := field.shine_at(at)
	_check(bright.b < Field.MOST_LIT and is_equal_approx(bright.r / bright.b, 0.55), "a flash keeps its colour, and is not too bright")

	field.beam(Vector2(300, 480), Vector2(900, 480), "laser")
	field.beams.beams[0].age = 0.15
	field._light()
	var red := field.shine_at(Vector2(330, 500))
	_check(red.r > 0.01 and red.r > red.b, "a Laser shines red on what is beside it")
	print("%d checked, %d failed" % [checked, failed])
	quit(1 if failed > 0 else 0)
