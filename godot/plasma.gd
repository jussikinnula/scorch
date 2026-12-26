class_name Plasma
extends ColorRect
## The Plasma Blast: a cloud of violet gas that wells out of the tank that fires it, and threads of light in it that wander
## and reach for each tank it hits. How large it is and how long it is seen are those of the game (explosionTime).

const OUTSIDE := 1.12
const THREAD_LIFE := 0.11

var radius := 100.0
var age := 0.0
var life := 2.0
var tanks: Array = []
var threads: Array[Dictionary] = []
var next := 0.0


func setup(at: Vector2, how_large: float, volume: Texture3D, on_field: Array) -> void:
	radius = how_large
	life = (0.4 + radius * 0.005) * 2.0
	tanks = on_field.filter(func(tank): return at.distance_to(_middle(tank)) > 3.0 and at.distance_to(_middle(tank)) < radius + _half(tank))
	size = Vector2.ONE * radius * OUTSIDE * 2.0
	position = at - size / 2.0
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	material = ShaderMaterial.new()
	material.shader = load("res://shaders/plasma.gdshader")
	material.set_shader_parameter("volume", volume)
	material.set_shader_parameter("seed", randf() * 7.0)
	material.set_shader_parameter("heart_size", clampf(radius * 0.3, 24.0, 50.0) / radius)
	var over := Node2D.new()
	over.position = size / 2.0
	over.draw.connect(_draw_threads.bind(over))
	add_child(over)


func _middle(tank: Dictionary) -> Vector2:
	return Vector2(tank.x, tank.y - 6.0)


func _half(tank: Dictionary) -> float:
	return tank.get("width", 28.0) / 2.0


func grown() -> float:
	return minf(1.0, age / life / 0.25)


func _process(delta: float) -> void:
	age += delta
	var t := age / life
	if t >= 1.0:
		queue_free()
		return
	material.set_shader_parameter("age", age)
	material.set_shader_parameter("t", t)
	material.set_shader_parameter("ball", grown())
	next -= delta
	if next <= 0.0:
		next = THREAD_LIFE
		_thread()
	get_child(0).queue_redraw()


## A few that wander out from the tank, and one to each tank that the cloud has come to.
func _thread() -> void:
	threads.clear()
	# The one that only warms up the graphics chip has none
	if radius < 1.0:
		return
	var middle := position + size / 2.0
	var large := radius * grown()
	for i in 5:
		var way := Vector2.from_angle(TAU * (i + 0.3 * sin(age * 0.9 + i * 2.1)) / 5.0)
		threads.append({"line": Beams._bolt(way * 9.0, way * large * randf_range(0.5, 0.9), 0.2), "level": randf_range(0.4, 0.9), "wide": 0.7})
	for tank in tanks:
		var to := _middle(tank) - middle
		if to.length() < large + _half(tank):
			threads.append({"line": Beams._bolt(to.normalized() * 9.0, to, 0.16), "level": randf_range(0.8, 1.0), "wide": 1.1})


func _draw_threads(over: Node2D) -> void:
	var t := age / life
	var on := smoothstep(0.08, 0.14, t) * (1.0 - smoothstep(0.6, 0.85, t))
	for each in threads:
		var level: float = each.level * on
		if level <= 0.01:
			continue
		over.draw_polyline(each.line, Color(1.2, 0.25, 3.0, 0.22 * level), 5.0 * each.wide, true)
		over.draw_polyline(each.line, Color(2.4, 1.0, 2.6, 0.5 * level), 1.9 * each.wide, true)
		over.draw_polyline(each.line, Color(3.6, 2.9, 3.8, level), 0.8 * each.wide, true)
