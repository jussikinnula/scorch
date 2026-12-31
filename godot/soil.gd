class_name Soil
extends RefCounted
## What lies on the dirt: the grass on ground that has not been dug, new snow where it has (client/components/newSnow.ts),
## the wet mud of Liquid Dirt until it is dry (mud.ts), and how wet the rain has made the ground. It is only seen. Each
## column has a pixel with when it was dug last, when mud came on it, how high the ground was before that, and how high it
## was when the round began. So nothing is sent to the graphics chip but when the dirt changes: the shaders are told how
## much snow has fallen and what time it is, and work out the rest (shaders/soil.gdshaderinc).

## The grass of each land, or the bare ground. Our own, in the hues of the dirts of the web game.
const TURF := {"grass": "5d6f3a", "moss": "4c5e3a", "meadow": "7d8450"}
const NEVER := 1.0e6
## How long after Liquid Dirt has landed what rises is its mud (MUD_GRACE).
const GRACE := 0.3
## How long the rain takes to make the ground wet, and the ground to dry.
const WETS := 14.0
const DRIES := 30.0

var time := 0.0
var fallen := 0.0
var wet := 0.0
var poured := -NEVER
var tops := PackedInt32Array()
var values := PackedFloat32Array()
var picture: ImageTexture
var paints: Array = []


func start(terrain: Terrain, scenery: Dictionary, painted: Array) -> void:
	time = 0.0
	fallen = 0.0
	wet = 0.0
	poured = -NEVER
	paints = painted
	var width := terrain.columns.size()
	tops.resize(width)
	values.resize(width * 4)
	for x in width:
		tops[x] = terrain._ground_at(x)
		values[x * 4] = NEVER
		values[x * 4 + 1] = -NEVER
		values[x * 4 + 2] = tops[x]
		values[x * 4 + 3] = tops[x]
	var land := Land.land_of(scenery)
	for each in paints:
		each.set_shader_parameter("turf", Color(TURF.get(land, "000000")))
		each.set_shader_parameter("turfed", 1.0 if TURF.has(land) else 0.0)
	_upload()


## Goes on with that of another field.
func take(other: Soil) -> void:
	time = other.time
	fallen = other.fallen
	wet = other.wet
	poured = other.poured
	tops = other.tops
	values = other.values.duplicate()
	_upload()


func change(terrain: Terrain) -> void:
	if tops.size() != terrain.columns.size():
		return
	var mud := time - poured <= GRACE
	var changed := false
	for x in tops.size():
		var now := terrain._ground_at(x)
		var was := tops[x]
		if now == was:
			continue
		changed = true
		tops[x] = now
		values[x * 4] = fallen
		if mud and now < was:
			if time - values[x * 4 + 1] > 5.0:
				values[x * 4 + 2] = was
			values[x * 4 + 1] = time
		elif now < was or now >= values[x * 4 + 2]:
			values[x * 4 + 1] = -NEVER
	if changed:
		_upload()


func _upload() -> void:
	picture = ImageTexture.create_from_image(Image.create_from_data(tops.size(), 1, false, Image.FORMAT_RGBAF, values.to_byte_array()))
	for each in paints:
		each.set_shader_parameter("ground_told", picture)


func process(delta: float, weather: Weather, pours: bool) -> void:
	time += delta
	if pours:
		poured = time
	fallen += weather.whitens * delta
	wet = move_toward(wet, weather.falls if weather.kind == "rain" else 0.0, delta / (WETS if weather.kind == "rain" else DRIES))
	for each in paints:
		each.set_shader_parameter("soil_time", time)
		each.set_shader_parameter("poured", poured)
		each.set_shader_parameter("fallen", fallen)
		each.set_shader_parameter("wet", wet)


## How much new snow lies in a column, from 0 to 1.
func snow_at(x: int) -> float:
	return clampf(fallen - values[clampi(x, 0, tops.size() - 1) * 4], 0.0, 1.0)
