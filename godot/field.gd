extends Node2D
## Draws the playing field. The sizes are those of shared/sim/field.ts, in pixels of the field.

const TANK_WIDTH := 28.0
const TANK_HEIGHT := 12.0
const TURRET_LENGTH := 18.0
const SHIELD_RADIUS := 30.0
const FALL_GRAVITY := 900.0
## How often the server tells where the shots are (SHOTS_INTERVAL): they are drawn on their way between two tellings.
const SHOTS_INTERVAL := 0.05
const BEAM_TIME := 0.45
const BURN_TIME := 0.9
const TRAIL_TIME := 0.7
const MAX_LIGHTS := 8
## How far past the field the sky and the dirt are drawn, as the picture shakes.
const MARGIN := 30.0
const ExplosionScript := preload("res://explosion.gd")
## The colours of the players, as in client/colors.ts.
const COLORS: Array[Color] = [
	Color("e6194b"), Color("3cb44b"), Color("ffe119"), Color("4363d8"), Color("f58231"),
	Color("b45cf0"), Color("42d4f4"), Color("f032e6"), Color("bfef45"), Color("fabed4")
]
## Of each sky: its colours from the top down, the light of the sun and of everything else, and how high the sun is.
const SKIES := {
	"sunset": {"top": "1c1f52", "middle": "7a3f78", "low": "f0793a", "sun": "ff9a4a", "ambient": "8a78a8", "height": 0.70, "clouds": 0.72, "stars": 0.25},
	"plain": {"top": "2463b0", "middle": "6fa8dc", "low": "cfe2ee", "sun": "fff0d0", "ambient": "9fb8d8", "height": 0.16, "clouds": 0.62, "stars": 0.0},
	"shaded": {"top": "20385c", "middle": "557a9c", "low": "b9c4c4", "sun": "ffe2b0", "ambient": "8c9db4", "height": 0.3, "clouds": 0.8, "stars": 0.0},
	"stars": {"top": "03050f", "middle": "0b1430", "low": "26345c", "sun": "b8c8f0", "ambient": "3c4a78", "height": 0.2, "clouds": 0.42, "stars": 1.0},
	"storm": {"top": "0d1118", "middle": "2a323e", "low": "56606a", "sun": "8fa0b4", "ambient": "5c6878", "height": 0.3, "clouds": 1.05, "stars": 0.0},
	"cavern": {"top": "0a0706", "middle": "1c1210", "low": "4a2616", "sun": "ff8a40", "ambient": "5a4640", "height": 0.8, "clouds": 0.0, "stars": 0.0},
	"black": {"top": "000000", "middle": "010103", "low": "04050a", "sun": "90a0c8", "ambient": "384058", "height": 0.25, "clouds": 0.0, "stars": 0.0}
}
const GROUNDS := {
	"earth": ["a8744c", "4a2c1c"], "sand": ["e6b47c", "8a5434"], "grass": ["d8c8a0", "80684c"],
	"snow": ["eef2f8", "8296b4"], "rock": ["9a9690", "46444a"]
}

@export var dirt_shader: Shader

var size := Vector2(1280, 720)
var terrain: Terrain
var tanks: Array = []
var names := {}
## By the id of the player: how high its tank is shown and how fast it falls, and its shield.
var falls := {}
var shields := {}
## By the id of the shot: where it was, where it is and where it has been.
var shots := {}
var shots_age := 0.0
var trails: Array[Dictionary] = []
var beams: Array[Dictionary] = []
var burns := {}
var shake := 0.0
var sun := Vector2(600, 520)
var palette: Dictionary = SKIES.sunset
var noise := _noise(FastNoiseLite.TYPE_SIMPLEX_SMOOTH, 512, 0.012)
var cells := _noise(FastNoiseLite.TYPE_CELLULAR, 512, 0.03)
var volume := NoiseTexture3D.new()
var sky := Polygon2D.new()
var dirt := Polygon2D.new()
var blasts := Node2D.new()
var air := Polygon2D.new()
var lens := ColorRect.new()


func _ready() -> void:
	var rough := FastNoiseLite.new()
	rough.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	rough.frequency = 0.035
	rough.fractal_octaves = 4
	volume.width = 64
	volume.height = 64
	volume.depth = 64
	volume.seamless = true
	volume.noise = rough

	for each in [[sky, load("res://shaders/sky.gdshader")], [dirt, dirt_shader], [air, load("res://shaders/air.gdshader")]]:
		each[0].material = _paint(each[1])
	dirt.material.set_shader_parameter("cells", cells)
	for each in [sky, dirt]:
		each.show_behind_parent = true
		add_child(each)
	add_child(blasts)
	add_child(air)

	var over := CanvasLayer.new()
	lens.material = ShaderMaterial.new()
	lens.material.shader = load("res://shaders/lens.gdshader")
	lens.set_anchors_preset(Control.PRESET_FULL_RECT)
	over.add_child(lens)
	add_child(over)

	# What is brighter than white glows
	var world := WorldEnvironment.new()
	var environment := Environment.new()
	environment.background_mode = Environment.BG_CANVAS
	environment.tonemap_mode = Environment.TONE_MAPPER_ACES
	environment.tonemap_white = 5.0
	environment.tonemap_exposure = 1.15
	environment.glow_enabled = true
	environment.glow_intensity = 0.55
	environment.glow_bloom = 0.02
	environment.glow_hdr_threshold = 1.3
	environment.glow_blend_mode = Environment.GLOW_BLEND_MODE_ADDITIVE
	for level in [1, 3, 5]:
		environment.set_glow_level(level, 1.0)
	world.environment = environment
	add_child(world)


func start(field: Dictionary) -> void:
	size = Vector2(field.width, field.height)
	scale = Vector2.ONE * 1280.0 / size.x
	var scenery: Dictionary = field.get("scenery", {})
	var kind: String = scenery.get("sky", "plain")
	terrain = Terrain.from_json(field.terrain, field.get("burnt", []), int(field.height), kind == "cavern")
	tanks = field.tanks
	for each in [falls, shots, burns]:
		each.clear()
	for each in [trails, beams]:
		each.clear()
	for each in blasts.get_children():
		each.queue_free()
	palette = SKIES.get(kind, SKIES.plain)
	# The sun is somewhere between the sides, the same on every screen
	sun = size * Vector2(0.2 + 0.6 * fposmod(scenery.get("seed", 0) * 0.618034, 1.0), palette.height)
	var ground: Array = GROUNDS.get(scenery.get("ground", "earth"), GROUNDS.earth)
	var box := Rect2(Vector2.ZERO, size).grow(MARGIN)
	var corners := PackedVector2Array([box.position, Vector2(box.end.x, box.position.y), box.end, Vector2(box.position.x, box.end.y)])
	for each in [sky, dirt, air]:
		each.polygon = corners
		each.material.set_shader_parameter("size", size)
		each.material.set_shader_parameter("sun", sun)
		each.material.set_shader_parameter("sun_color", Color(palette.sun))
	for each in ["top", "middle", "low"]:
		sky.material.set_shader_parameter(each, Color(palette[each]))
	for each in ["clouds", "stars"]:
		sky.material.set_shader_parameter(each, palette[each])
	sky.material.set_shader_parameter("sun_size", 0.0 if kind in ["storm", "cavern", "black"] else 26.0)
	sky.material.set_shader_parameter("wind", field.wind)
	dirt.material.set_shader_parameter("ambient", Color(palette.ambient))
	dirt.material.set_shader_parameter("light", Color(ground[0]))
	dirt.material.set_shader_parameter("dark", Color(ground[1]))
	lens.material.set_shader_parameter("sun", sun / size)
	lens.material.set_shader_parameter("rays", 0.0 if kind in ["storm", "cavern", "black"] else 0.55)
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
		next[shot.id] = {"from": from, "to": at, "landed": shot.has("landed")}
	shots = next
	shots_age = 0.0


func explode(at: Vector2, radius: float) -> void:
	var blast := ExplosionScript.new()
	blast.setup(at, radius, volume, palette, sun)
	blasts.add_child(blast)
	shake = maxf(shake, radius / 13.0)


func beam(from: Vector2, to: Vector2) -> void:
	beams.append({"from": from, "to": to, "age": 0.0})


func burn(id: int, x: int, depths: Array) -> void:
	burns[id] = {"x": x, "depths": depths, "age": 0.0}


func _process(delta: float) -> void:
	shots_age += delta
	for each in beams + trails + burns.values():
		each.age += delta
	beams = beams.filter(func(each): return each.age < BEAM_TIME)
	trails = trails.filter(func(each): return each.age < TRAIL_TIME)
	for id in burns.keys():
		if burns[id].age >= BURN_TIME:
			burns.erase(id)
	for each in shots.values():
		if not each.landed:
			trails.append({"at": _shot_at(each), "age": 0.0})
	for tank in tanks:
		_let_fall(tank, delta)
	shake = maxf(0.0, shake - delta * (4.0 + shake * 2.5))
	position = Vector2(randf_range(-1, 1), randf_range(-1, 1)) * minf(shake, MARGIN * 0.6)
	_light()
	queue_redraw()


func _shot_at(shot: Dictionary) -> Vector2:
	return shot.from.lerp(shot.to, minf(1.0, shots_age / SHOTS_INTERVAL))


## The server tells where a tank ends up: it is shown falling there.
func _let_fall(tank: Dictionary, delta: float) -> void:
	var fall: Dictionary = falls.get_or_add(int(tank.id), {"y": tank.y, "speed": 0.0})
	if fall.y >= tank.y:
		falls[int(tank.id)] = {"y": tank.y, "speed": 0.0}
		return
	fall.speed += FALL_GRAVITY * delta
	fall.y = minf(tank.y, fall.y + fall.speed * delta)


## Tells the shaders where there is fire, the brightest first, and where the waves of pressure are.
func _light() -> void:
	var lights: Array[Vector4] = []
	var waves: Array[Vector4] = []
	var flash := 0.0
	for blast in blasts.get_children():
		lights.append(Vector4(blast.position.x, blast.position.y, blast.reach(), blast.brightness()))
		flash = maxf(flash, blast.flash())
		if blast.wave().w > 0.0 and waves.size() < 4:
			var wave: Vector4 = blast.wave()
			waves.append(Vector4(wave.x / size.y, wave.y / size.y, wave.z / size.y, wave.w))
	for each in burns.values():
		var deepest: int = each.depths.find(each.depths.max())
		var x := clampi(each.x + deepest, 0, terrain.columns.size() - 1)
		lights.append(Vector4(x, terrain._ground_at(x) - 14, 360, 2.6 * (1.0 - each.age / BURN_TIME) * randf_range(0.85, 1.0)))
	for each in shots.values():
		var at := _shot_at(each)
		lights.append(Vector4(at.x, at.y, 150, 0.7))
	lights.sort_custom(func(a, b): return a.w * a.z > b.w * b.z)
	var count := mini(lights.size(), MAX_LIGHTS)
	lights.resize(MAX_LIGHTS)
	for each in [dirt, air]:
		each.material.set_shader_parameter("lights", lights)
		each.material.set_shader_parameter("light_count", count)
	sky.material.set_shader_parameter("flash", flash)
	var wave_count := waves.size()
	waves.resize(4)
	lens.material.set_shader_parameter("waves", waves)
	lens.material.set_shader_parameter("wave_count", wave_count)


## How much light of the fires comes to a point of the field.
func _fire_at(at: Vector2) -> float:
	var light := 0.0
	for blast in blasts.get_children():
		light += blast.brightness() * pow(maxf(0.0, 1.0 - at.distance_to(blast.position) / blast.reach()), 2.0)
	return light


func _draw() -> void:
	if terrain == null:
		return
	for i in range(1, trails.size()):
		var each := trails[i]
		var old: float = each.age / TRAIL_TIME
		draw_circle(each.at + Vector2(0, -6.0 * old), 1.5 + 4.0 * old, Color(0.75, 0.68, 0.66, 0.16 * (1.0 - old)), true, -1.0, true)
		if old < 0.22:
			draw_circle(each.at, 2.4 * (1.0 - old * 3.0), Color(5.0, 1.8, 0.4, 1.0 - old * 4.5), true, -1.0, true)
	for tank in tanks:
		_draw_tank(tank)
	for each in burns.values():
		_draw_burn(each)
	for each in shots.values():
		draw_circle(_shot_at(each), 2.6, Color(7.0, 5.0, 3.0), true, -1.0, true)
	for each in beams:
		var left: float = 1.0 - each.age / BEAM_TIME
		draw_line(each.from, each.to, Color(6.0, 0.6, 0.4, left * 0.35), 9.0, true)
		draw_line(each.from, each.to, Color(9.0, 3.0, 2.5, left), 2.4, true)


func _draw_tank(tank: Dictionary) -> void:
	var id := int(tank.id)
	var foot := Vector2(tank.x, falls[id].y if falls.has(id) else tank.y)
	var alive: bool = tank.energy > 0
	var fire := _fire_at(foot)
	var lit := Color(palette.ambient).lerp(Color(palette.sun), 0.35).lightened(0.35)
	var light := Color(lit.r + fire * 1.0, lit.g + fire * 0.45, lit.b + fire * 0.15)
	var color := COLORS[id % COLORS.size()] if alive else Color(0.13, 0.12, 0.11)
	var steel := Color(0.17, 0.17, 0.19)
	var half: float = tank.get("width", TANK_WIDTH) / 2.0
	var side := signf(sun.x - foot.x)
	var rim := Color(palette.sun) * (1.5 if alive else 0.5)

	# The gun, behind the turret
	var turret := foot + Vector2(0, -TANK_HEIGHT * 0.8)
	if alive:
		var way := Vector2.from_angle(-deg_to_rad(tank.angle))
		var out := way.orthogonal()
		_shape([turret - out * 1.7, turret + out * 1.7, turret + way * TURRET_LENGTH + out * 1.1, turret + way * TURRET_LENGTH - out * 1.1],
			[color.darkened(0.45), color.darkened(0.1), color.lightened(0.15), color.darkened(0.4)], light)
		draw_line(turret + way * (TURRET_LENGTH - 3.0), turret + way * (TURRET_LENGTH + 0.5), steel * light, 3.6, true)

	# The tracks and their wheels
	var tracks: Array[Vector2] = []
	for i in 7:
		tracks.append(foot + Vector2(-half + 2.6, -2.6) + Vector2.from_angle(PI / 2 + PI * i / 6.0) * 2.6)
	for i in 7:
		tracks.append(foot + Vector2(half - 2.6, -2.6) + Vector2.from_angle(-PI / 2 + PI * i / 6.0) * 2.6)
	draw_colored_polygon(PackedVector2Array(tracks), steel * light)
	for i in 5:
		draw_circle(foot + Vector2(lerpf(-half + 3.2, half - 3.2, i / 4.0), -2.6), 1.7, Color(0.42, 0.42, 0.45) * light, true, -1.0, true)

	# The hull and the turret, lighter at the top
	_shape([foot + Vector2(-half * 0.98, -4.8), foot + Vector2(-half * 0.72, -8.6), foot + Vector2(half * 0.72, -8.6), foot + Vector2(half * 0.98, -4.8)],
		[color.darkened(0.45), color.lightened(0.08), color.lightened(0.08), color.darkened(0.45)], light)
	var dome: Array[Vector2] = []
	var shades: Array[Color] = []
	for i in 13:
		var way := Vector2.from_angle(PI + PI * i / 12.0)
		dome.append(foot + Vector2(0, -8.4) + way * Vector2(half * 0.46, 4.6))
		shades.append(color.darkened(0.3).lerp(color.lightened(0.25), clampf(-way.y * 0.7 + way.x * side * 0.4, 0.0, 1.0)))
	_shape(dome, shades, light)
	# The sun on the edge that is towards it
	var edge := PackedVector2Array(dome.slice(6, 12) if side > 0 else dome.slice(1, 7))
	draw_polyline(edge, rim, 0.8, true)
	draw_line(foot + Vector2(half * 0.72 * side, -8.6), foot + Vector2(half * 0.98 * side, -4.8), rim, 0.8, true)

	_show_shield(id, foot, tank)
	if alive:
		_draw_label(foot + Vector2(0, -34), names.get(id, ""), tank.energy)


## A shape whose corners have colours of their own, in a light.
func _shape(corners: Array[Vector2], colors: Array[Color], light: Color) -> void:
	var shades := PackedColorArray()
	for color in colors:
		shades.append(Color(color.r * light.r, color.g * light.g, color.b * light.b))
	draw_polygon(PackedVector2Array(corners), shades)


func _draw_label(at: Vector2, text: String, energy: float) -> void:
	var font := ThemeDB.fallback_font
	var wide := font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, 13).x
	draw_string_outline(font, at + Vector2(-wide / 2, -5), text, HORIZONTAL_ALIGNMENT_LEFT, -1, 13, 4, Color(0, 0, 0, 0.6))
	draw_string(font, at + Vector2(-wide / 2, -5), text, HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color(1.1, 1.1, 1.1))
	draw_rect(Rect2(at + Vector2(-17, 0), Vector2(34, 4)), Color(0, 0, 0, 0.55))
	draw_rect(Rect2(at + Vector2(-16, 1), Vector2(32 * energy / 100.0, 2)), Color(0.9, 0.2, 0.15).lerp(Color(0.35, 1.0, 0.5), energy / 100.0))


func _show_shield(id: int, foot: Vector2, tank: Dictionary) -> void:
	if not shields.has(id):
		var bubble := ColorRect.new()
		bubble.material = _paint(load("res://shaders/shield.gdshader"))
		bubble.size = Vector2.ONE * SHIELD_RADIUS * 2.3
		add_child(bubble)
		shields[id] = bubble
	shields[id].position = foot - shields[id].size / 2
	shields[id].visible = tank.energy > 0 and tank.shield > 0
	shields[id].material.set_shader_parameter("strength", tank.shield / maxf(1.0, tank.shieldMax))


func _draw_burn(burning: Dictionary) -> void:
	var left: float = 1.0 - burning.age / BURN_TIME
	for i in range(0, burning.depths.size(), 2):
		var x: int = burning.x + i
		if burning.depths[i] <= 0 or x < 0 or x >= terrain.columns.size():
			continue
		var foot := Vector2(x, terrain._ground_at(x) + 1)
		var flame: float = (6.0 + burning.depths[i] * 3.0) * randf_range(0.5, 1.3)
		var tip := foot + Vector2(randf_range(-3, 3), -flame)
		draw_polygon(PackedVector2Array([foot + Vector2(-2.5, 0), tip, foot + Vector2(2.5, 0)]),
			PackedColorArray([Color(5.0, 1.9, 0.4, left * 0.7), Color(3.0, 0.5, 0.05, 0.0), Color(5.0, 1.9, 0.4, left * 0.7)]))


func _upload() -> void:
	var runs := _texture_of(terrain.columns)
	dirt.material.set_shader_parameter("runs", runs)
	air.material.set_shader_parameter("runs", runs)
	dirt.material.set_shader_parameter("marks", _texture_of(terrain.burnt))


func _paint(shader: Shader) -> ShaderMaterial:
	var paint := ShaderMaterial.new()
	paint.shader = shader
	paint.set_shader_parameter("noise", noise)
	return paint


static func _noise(type: FastNoiseLite.NoiseType, pixels: int, frequency: float) -> NoiseTexture2D:
	var source := FastNoiseLite.new()
	source.noise_type = type
	source.frequency = frequency
	source.cellular_return_type = FastNoiseLite.RETURN_DISTANCE2_SUB
	if type == FastNoiseLite.TYPE_CELLULAR:
		source.fractal_type = FastNoiseLite.FRACTAL_NONE
	var texture := NoiseTexture2D.new()
	texture.width = pixels
	texture.height = pixels
	texture.seamless = true
	texture.generate_mipmaps = true
	texture.noise = source
	return texture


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
