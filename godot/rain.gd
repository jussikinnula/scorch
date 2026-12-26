class_name Rain
## The small rain cloud that comes now and then on a day sky, and the rainbow that some of them bring: when and where they
## are, as in client/components/rainCloud.ts and rainbow.ts, so every screen sees the same. They are drawn by the shaders
## of the sky (shaders/rain.gdshaderinc). The light of the bows is worked out by the web game (rainbow.json).

const CHANCE := 0.2
const BOW_CHANCE := 0.5
## A cloud may come in every slot of the clock of this many seconds, and is seen this long.
const SLOT := 200.0
const PASS_CHANCE := 0.75
const LONG := [85.0, 125.0]
const SUN_CHANCE := 0.5
const NONE := {"cloud": 0.0, "rain": 0.0, "bow": 0.0, "x": 0.0, "shape": 0}

static var bows: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://rainbow.json"))
static var _strips := {}


static func rains_in(scenery: Dictionary) -> bool:
	var sky: String = scenery.get("sky", "")
	var seed := int(scenery.get("seed", 0))
	# The bow is opposite the sun, so under a sunset it comes only when the web game shows no sun
	if not sky in ["plain", "shaded", "sunset"] or sky == "sunset" and first_random(seed) < SUN_CHANCE:
		return false
	return not scenery.get("mountain", "") in ["snow", "ice"] and Weather._hash(seed, 0, 3880) < CHANCE


## The first number of createRandom (shared/sim/random.ts).
static func first_random(seed: int) -> float:
	var t := (seed + 0x6d2b79f5) & 0xffffffff
	t = Weather._times(t ^ (t >> 15), t | 1)
	t ^= (t + Weather._times(t ^ (t >> 7), t | 61)) & 0xffffffff
	return (t ^ (t >> 14)) / 4294967296.0


## The cloud of a round at a time in seconds: how much there is of it, of its rain and of its bow, where it is across
## the field before the wind moves it, and its shape.
static func weather(seed: int, seconds: float) -> Dictionary:
	var slot := floori(seconds / SLOT)
	if Weather._hash(seed, slot, 3881) >= PASS_CHANCE:
		return NONE
	var long := lerpf(LONG[0], LONG[1], Weather._hash(seed, slot, 3882))
	var into := seconds - slot * SLOT - (SLOT - long) * Weather._hash(seed, slot, 3883)
	if into <= 0.0 or into >= long:
		return NONE
	var bow := minf(smoothstep(24.0, 40.0, into), 1.0 - smoothstep(long - 38.0, long - 22.0, into))
	return {
		"cloud": minf(smoothstep(0.0, 16.0, into), 1.0 - smoothstep(long - 16.0, long, into)),
		"rain": minf(smoothstep(10.0, 22.0, into), 1.0 - smoothstep(long - 24.0, long - 12.0, into)),
		"bow": bow if Weather._hash(seed, slot, 3886) < BOW_CHANCE else 0.0,
		"x": Weather._hash(seed, slot, 3887),
		"shape": floori(Weather._hash(seed, slot, 3888) * 1e6)
	}


## The light of the bows by the angle, and in the fourth number how much darker the sky is there.
static func strip(sky: String) -> ImageTexture:
	var of := "sunset" if sky == "sunset" else "day"
	if not _strips.has(of):
		var values := PackedFloat32Array()
		for each in bows[of]:
			values.append_array(PackedFloat32Array(each))
		_strips[of] = ImageTexture.create_from_image(Image.create_from_data(bows[of].size(), 1, false, Image.FORMAT_RGBAF, values.to_byte_array()))
	return _strips[of]


## Where the bow stands: the point opposite the sun, under the horizon, and how many pixels a degree is.
static func place(seed: int, sky: String, size: Vector2) -> Vector3:
	var degree := 7.8 * size.y / 440.0
	return Vector3(size.x * (0.5 + 0.24 * (Weather._hash(seed, 1, 3884) - 0.5)), size.y + (2.0 if sky == "sunset" else 9.0) * degree, degree)


## How fast the cloud drifts, in pixels a second (driftSpeed in client/components/storm.ts).
static func drift(wind: float, high: float) -> float:
	var blown := clampf(wind, -250.0, 250.0)
	return lerpf(2.0, 5.0, smoothstep(50.0, 100.0, absf(blown))) * high / 440.0 * blown / 100.0
