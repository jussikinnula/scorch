extends Node2D
## Draws the playing field. The sizes are those of shared/sim/field.ts, in pixels of the field.

const TANK_WIDTH := 28.0
const TANK_HEIGHT := 12.0
const TURRET_LENGTH := 18.0
const SHIELD_RADIUS := 30.0
## How often the server tells where the shots are (SHOTS_INTERVAL): they are drawn on their way between two tellings.
const SHOTS_INTERVAL := 0.05
const EXPLOSION_TIME := 0.6
const BEAM_TIME := 0.45
const BURN_TIME := 0.9
## The colours of the players, as in client/colors.ts.
const COLORS: Array[Color] = [
	Color("e6194b"), Color("3cb44b"), Color("ffe119"), Color("4363d8"), Color("f58231"),
	Color("b45cf0"), Color("42d4f4"), Color("f032e6"), Color("bfef45"), Color("fabed4")
]

@export var dirt_shader: Shader

var size := Vector2(1280, 720)
var terrain: Terrain
var tanks: Array = []
## By the id of the shot: where it was and where it is.
var shots := {}
var shots_age := 0.0
var explosions: Array[Dictionary] = []
var beams: Array[Dictionary] = []
var burns := {}
var sky := Polygon2D.new()
var dirt := Polygon2D.new()


func _ready() -> void:
	var paint := ShaderMaterial.new()
	paint.shader = dirt_shader
	dirt.material = paint
	sky.vertex_colors = PackedColorArray([Color("0b1530"), Color("0b1530"), Color("6d7fa8"), Color("6d7fa8")])
	for each in [sky, dirt]:
		each.show_behind_parent = true
		add_child(each)
	# What is brighter than white glows
	var environment := WorldEnvironment.new()
	environment.environment = Environment.new()
	environment.environment.background_mode = Environment.BG_CANVAS
	environment.environment.glow_enabled = true
	add_child(environment)


func start(field: Dictionary) -> void:
	size = Vector2(field.width, field.height)
	scale = Vector2.ONE * 1280.0 / size.x
	var kind: String = field.get("scenery", {}).get("sky", "plain")
	terrain = Terrain.from_json(field.terrain, field.get("burnt", []), int(field.height), kind == "cavern")
	tanks = field.tanks
	shots.clear()
	explosions.clear()
	beams.clear()
	burns.clear()
	var corners := PackedVector2Array([Vector2.ZERO, Vector2(size.x, 0), size, Vector2(0, size.y)])
	sky.polygon = corners
	dirt.polygon = corners
	_upload()


func change(changes: Array, now: Array) -> void:
	tanks = now
	if terrain == null or changes.is_empty():
		return
	for each in changes:
		terrain.apply(each)
	_upload()


func aim(id: int, angle: float) -> void:
	for tank in tanks:
		if int(tank.id) == id:
			tank.angle = angle


func show_shots(told: Array) -> void:
	var next := {}
	for shot in told:
		var at := Vector2(shot.x, shot.y)
		var from: Vector2 = shots[shot.id].to if shots.has(shot.id) else at
		next[shot.id] = {"from": from, "to": at, "owner": int(shot.owner)}
	shots = next
	shots_age = 0.0


func explode(at: Vector2, radius: float) -> void:
	explosions.append({"at": at, "radius": radius, "age": 0.0})


func beam(from: Vector2, to: Vector2) -> void:
	beams.append({"from": from, "to": to, "age": 0.0})


func burn(id: int, x: int, depths: Array) -> void:
	burns[id] = {"x": x, "depths": depths, "age": 0.0}


func _process(delta: float) -> void:
	shots_age += delta
	for each in explosions + beams + burns.values():
		each.age += delta
	explosions = explosions.filter(func(each): return each.age < EXPLOSION_TIME)
	beams = beams.filter(func(each): return each.age < BEAM_TIME)
	for id in burns.keys():
		if burns[id].age >= BURN_TIME:
			burns.erase(id)
	queue_redraw()


func _draw() -> void:
	if terrain == null:
		return
	for tank in tanks:
		_draw_tank(tank)
	for each in burns.values():
		_draw_burn(each)
	for each in shots.values():
		var at: Vector2 = each.from.lerp(each.to, minf(1.0, shots_age / SHOTS_INTERVAL))
		draw_circle(at, 3.0, Color(3.0, 2.4, 1.2), true, -1.0, true)
	for each in beams:
		var left: float = 1.0 - each.age / BEAM_TIME
		draw_line(each.from, each.to, Color(4.0, 0.8, 0.8, left), 3.0, true)
	for each in explosions:
		var t: float = each.age / EXPLOSION_TIME
		var radius: float = each.radius * minf(1.0, t * 4.0)
		draw_circle(each.at, radius, Color(3.0, 1.2 * (1.0 - t), 0.3, 1.0 - t), true, -1.0, true)
		draw_circle(each.at, radius * 0.6, Color(4.0, 3.0, 1.5, (1.0 - t) * (1.0 - t)), true, -1.0, true)


func _draw_tank(tank: Dictionary) -> void:
	var foot := Vector2(tank.x, tank.y)
	var alive: bool = tank.energy > 0
	var color := COLORS[int(tank.id) % COLORS.size()] if alive else Color(0.12, 0.11, 0.1)
	var width: float = tank.get("width", TANK_WIDTH)
	var turret := foot - Vector2(0, TANK_HEIGHT * 0.75)
	if alive:
		var way := Vector2.from_angle(-deg_to_rad(tank.angle))
		draw_line(turret, turret + way * TURRET_LENGTH, color.lightened(0.3), 3.0, true)
	draw_circle(turret, width * 0.22, color.lightened(0.1), true, -1.0, true)
	draw_rect(Rect2(foot - Vector2(width / 2, TANK_HEIGHT * 0.7), Vector2(width, TANK_HEIGHT * 0.45)), color)
	draw_rect(Rect2(foot - Vector2(width * 0.44, TANK_HEIGHT * 0.3), Vector2(width * 0.88, TANK_HEIGHT * 0.3)), color.darkened(0.6))
	if alive and tank.shield > 0:
		var strength: float = tank.shield / maxf(1.0, tank.shieldMax)
		draw_arc(foot, SHIELD_RADIUS, 0, TAU, 48, Color(0.6, 1.4, 2.4, 0.3 + 0.7 * strength), 2.0, true)


func _draw_burn(burning: Dictionary) -> void:
	var left: float = 1.0 - burning.age / BURN_TIME
	for i in burning.depths.size():
		var x: int = burning.x + i
		if burning.depths[i] <= 0 or x < 0 or x >= terrain.columns.size():
			continue
		var ground := terrain._ground_at(x)
		var flame: float = (6.0 + burning.depths[i] * 3.0) * randf_range(0.6, 1.0)
		draw_line(Vector2(x + 0.5, ground), Vector2(x + 0.5, ground - flame), Color(3.0, 1.1, 0.2, left), 1.0)


func _upload() -> void:
	dirt.material.set_shader_parameter("runs", _texture_of(terrain.columns))
	dirt.material.set_shader_parameter("marks", _texture_of(terrain.burnt))


## The pairs of the columns as a texture: a column of the field is a column of it, and a pair is a pixel.
static func _texture_of(columns: Array[PackedInt32Array]) -> ImageTexture:
	var rows := 1
	for column in columns:
		rows = maxi(rows, column.size() / 2)
	var width := columns.size()
	var values := PackedFloat32Array()
	values.resize(width * rows * 2)
	for x in width:
		var column := columns[x]
		for i in range(0, column.size() - 1, 2):
			var at := i * width + x * 2
			values[at] = column[i]
			values[at + 1] = column[i + 1]
	return ImageTexture.create_from_image(
		Image.create_from_data(width, rows, false, Image.FORMAT_RGF, values.to_byte_array())
	)
