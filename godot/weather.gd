class_name Weather
extends Polygon2D
## The weather, which is only seen: rain under the Stormy sky, with flashes in its clouds, and in some rounds snow on
## the mountains of snow and ice, and now and then a small rain cloud on a day sky (rain.gd). In which rounds it snows is the same as in the web game (client/components/snowfall.ts).

const SNOW_CHANCE := 1.0 / 3.0

var kind := ""
var age := 0.0
var glow := 0.0
var next_flash := 3.0
## How much of the rain or the snow falls, from 0 to 1, how much of the clouds that bring snow have come, and how much of
## the snow that makes the ground white falls in a second.
var falls := 0.0
var cover := 0.0
var whitens := 0.0
var seed := 0
## In a round where a rain cloud comes: the scenery, how large the field is, the wind, and how far it has blown the cloud.
var showers := {}
var high := 720.0
var wind := 0.0
var blown := 0.0
## Told to the shader of the sky: the shower as it is now.
var shower := {}
## For pictures: the clock the clouds go by is this much ahead.
static var ahead := 0.0


func _ready() -> void:
	material = ShaderMaterial.new()
	material.shader = load("res://shaders/weather.gdshader")


func start(scenery: Dictionary, corners: PackedVector2Array) -> void:
	polygon = corners
	age = 0.0
	glow = 0.0
	falls = 0.0
	cover = 0.0
	whitens = 0.0
	seed = int(scenery.get("seed", 0))
	kind = ""
	if scenery.get("mountain", "") in ["snow", "ice"] and scenery.sky in ["plain", "shaded", "stars", "storm"] \
			and _hash(int(scenery.seed), 0, 3869) < SNOW_CHANCE:
		kind = "snow"
	elif scenery.get("sky") == "storm":
		kind = "rain"
	storm = scenery.get("sky") == "storm"
	showers = scenery if Rain.rains_in(scenery) else {}
	shower = {}
	blown = 0.0
	visible = kind != ""

var storm := false


func blow(to: float) -> void:
	wind = to
	material.set_shader_parameter("wind", wind)


func _process(delta: float) -> void:
	age += delta
	glow = maxf(0.0, glow - delta * 4.0)
	if storm:
		next_flash -= delta
		if next_flash <= 0.0:
			glow = randf_range(0.25, 0.6)
			next_flash = randf_range(0.15, 0.3) if randf() < 0.4 else randf_range(3.0, 8.0)
	if not showers.is_empty():
		blown += Rain.drift(wind, high) * delta
		shower = Rain.weather(int(showers.seed), Time.get_unix_time_from_system() + ahead)
	if kind == "":
		return
	# Rain that grows and thins, and the first of it soon. The snow comes with its clouds and goes, at the same times as in the web game
	var fall := clampf(age / 6.0, 0.0, 1.0) * (0.65 + 0.35 * sin(age * 0.11))
	if kind == "snow":
		var now := Land.snow(seed, Time.get_unix_time_from_system() + ahead, wind)
		cover = now.cover
		whitens = Land.whitens(now)
		fall = now.fall * (0.55 + 0.15 * now.strength)
	falls = fall
	material.set_shader_parameter("rain", fall if kind == "rain" else 0.0)
	material.set_shader_parameter("snow", fall if kind == "snow" else 0.0)
	material.set_shader_parameter("flash", glow)


## The hash of client/components/stormCloud.ts, in 32 bits.
static func _hash(a: int, b: int, c: int) -> float:
	var h := _times(a, 0x27d4eb2d) ^ _times(b, 0x165667b1) ^ _times(c, 0x9e3779b1)
	h = _times(h ^ (h >> 15), 0x85ebca6b)
	h = _times(h ^ (h >> 13), 0xc2b2ae35)
	h ^= h >> 16
	return h / 4294967296.0


## The low 32 bits of a product: the factors are cut first, and the product in halves, as an int has 64 bits with a sign.
static func _times(a: int, b: int) -> int:
	a &= 0xffffffff
	b &= 0xffffffff
	return ((a * (b & 0xffff)) + (((a * (b >> 16)) & 0xffff) << 16)) & 0xffffffff
