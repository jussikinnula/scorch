class_name Land
## What a round is drawn with from its seed, the same on every screen and in the web game: what its land is made of and what
## grows on it (client/components/trees.ts), how its tanks end (wrecks.ts), its aurora (aurora.ts), and when it snows
## (snowfall.ts). It is only seen: nothing in the game is decided by it. land.json is written by a test of the web game,
## and land_test.gd checks this against it.

static var told: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://land.json"))

const LANDS := {"#248e24": "grass", "#51fb51": "moss", "#92db71": "meadow", "#9a6545": "earth", "#d7d7be": "limestone", "#db9271": "sand"}
const SPARES := 3
const TANK_ROOM := 8.0
const SLOPE_MOST := 4
const SLOPE_REACH := 4
const EDGE_ROOM := 10
const TREE_ROOM := 4.0
const MOUNTAIN_LOW := 0.55
const BLOWS := ["drop", "plates", "turret"]
const WRECKS := ["burnt", "open", "heap"]
const AURORA_CHANCE := 0.2
const ARC_SHARE := 2.0 / 3.0
const SHOWER_SLOT := 130.0


## The random numbers of shared/sim/random.ts.
class Numbers:
	var state := 0

	func _init(seed: int) -> void:
		state = seed & 0xffffffff

	func next() -> float:
		state = (state + 0x6d2b79f5) & 0xffffffff
		var t := state
		t = Weather._times(t ^ (t >> 15), t | 1)
		t ^= (t + Weather._times(t ^ (t >> 7), t | 61)) & 0xffffffff
		return ((t ^ (t >> 14)) & 0xffffffff) / 4294967296.0


static func dirt_of(scenery: Dictionary) -> String:
	var colors: Array = told.dirts[scenery.get("form", "classic")]
	return colors[int(Numbers.new(int(scenery.get("seed", 0)) ^ 0x5eed).next() * colors.size())]


static func land_of(scenery: Dictionary) -> String:
	if scenery.get("sky") == "cavern":
		return "cavern"
	return "mountain" if scenery.get("mountain", "") != "" else LANDS[dirt_of(scenery)]


## The trees a round wants, and the places it could have them at.
static func plant(scenery: Dictionary, width: float) -> Dictionary:
	var flora: Dictionary = told.flora[land_of(scenery)]
	var random := Numbers.new(int(scenery.get("seed", 0)) ^ 0x7ee5)
	if random.next() < flora.none:
		return {"wanted": 0, "trees": []}
	var wanted := maxi(1, floori((flora.least + random.next() * (flora.most - flora.least + 1)) * width / 1280.0))
	var trees: Array[Dictionary] = []
	var count := wanted * SPARES
	while trees.size() < count:
		var x := random.next() * width
		if flora.groves and random.next() < 0.6:
			var members := 2 + floori(random.next() * 2)
			for k in members:
				if trees.size() >= count:
					break
				var off := 0.0
				if k > 0:
					var side := -1.0 if random.next() < 0.5 else 1.0
					off = side * (7.0 + random.next() * 10.0)
				trees.append(_tree(trees.size(), x + off, flora, random))
		else:
			trees.append(_tree(trees.size(), x, flora, random))
	return {"wanted": wanted, "trees": trees}


static func _tree(index: int, x: float, flora: Dictionary, random: Numbers) -> Dictionary:
	var all := 0.0
	for each in flora.kinds:
		all += each[1]
	var pick := random.next() * all
	var kind: String = flora.kinds[0][0]
	for each in flora.kinds:
		pick -= each[1]
		if pick < 0.0:
			kind = each[0]
			break
	return {"index": index, "x": floori(x + 0.5), "kind": kind, "size": 0.8 + 0.4 * random.next(), "flip": 1 if random.next() < 0.5 else -1,
		"seed": floori(random.next() * 1073741824.0), "rank": random.next()}


## Those of them that may stand where they are, each with the top of the dirt it stands on.
static func site(planted: Dictionary, terrain: Terrain, scenery: Dictionary, tanks: Array) -> Array[Dictionary]:
	var sited: Array[Dictionary] = []
	if planted.trees.is_empty():
		return sited
	var width := terrain.columns.size()
	var tops := PackedInt32Array()
	tops.resize(width)
	var highest := terrain.height
	var lowest := 0
	for x in width:
		tops[x] = terrain._ground_at(x)
		highest = mini(highest, tops[x])
		lowest = maxi(lowest, tops[x])
	for tree in planted.trees:
		if sited.size() >= planted.wanted:
			break
		var x: int = tree.x
		var shape: Dictionary = told.shapes[tree.kind]
		if x < EDGE_ROOM or x > width - EDGE_ROOM or x >= width:
			continue
		var base := tops[x]
		if base >= terrain.height - 1 or absi(tops[maxi(0, x - SLOPE_REACH)] - base) > SLOPE_MOST \
				or absi(tops[mini(width - 1, x + SLOPE_REACH)] - base) > SLOPE_MOST:
			continue
		if tanks.any(func(tank): return absf(tank.x - x) < tank.get("width", 28.0) / 2.0 + shape.half * tree.size + TANK_ROOM):
			continue
		if scenery.get("mountain", "") != "" and base < highest + MOUNTAIN_LOW * (lowest - highest):
			continue
		if terrain.ceiling:
			var column := terrain.columns[x]
			var hangs := column[1] if column.size() > 1 and column[0] == 0 else 0
			if base - hangs < shape.high * tree.size + 6.0:
				continue
		if sited.any(func(one): return absf(one.x - x) < (told.shapes[one.kind].half * one.size + shape.half * tree.size) * 0.5 + TREE_ROOM):
			continue
		var stands: Dictionary = tree.duplicate()
		stands.base = base
		sited.append(stands)
	return sited


## A number from 0 to 1 for four whole numbers (chance in client/components/fireFilm.ts).
static func chance(a: int, b: int, c: int, d: int) -> float:
	var h := Weather._times(a, 0x27d4eb2d) ^ Weather._times(b, 0x165667b1) ^ Weather._times(c, 0x9e3779b1) ^ Weather._times(d, 0x85ebca6b)
	h = Weather._times(h ^ (h >> 15), 0x85ebca6b)
	h = Weather._times(h ^ (h >> 13), 0xc2b2ae35)
	return (h ^ (h >> 16)) / 4294967296.0


## How the tank of a player ends: what flies from it as it blows up, and what is left of it.
static func end_of(seed: int, id: int) -> Dictionary:
	return {"blow": BLOWS[int(chance(seed, id, 1, 2990) * 3)], "wreck": WRECKS[int(chance(seed, id, 2, 2990) * 3)]}


## For two whole numbers, as in aurora.ts.
static func _hash2(a: int, b: int) -> float:
	var h := Weather._times(a, 0x27d4eb2d) ^ Weather._times(b, 0x165667b1)
	h = Weather._times(h ^ (h >> 15), 0x85ebca6b)
	h ^= h >> 13
	h = Weather._times(h, 0xc2b2ae35)
	return (h ^ (h >> 16)) / 4294967296.0


static func aurora_of(seed: int) -> String:
	var from := int(_hash2(seed, 2810) * 4294967296.0)
	if _hash2(from, 0) >= AURORA_CHANCE:
		return ""
	return "arc" if _hash2(from, 1) < ARC_SHARE else "pink"


## Tells a sky the aurora of its round, or that it has none (shaders/aurora.gdshaderinc).
static func tell_aurora(paint: ShaderMaterial, scenery: Dictionary) -> void:
	var seed := int(scenery.get("seed", 0))
	var look := aurora_of(seed) if scenery.get("sky") == "stars" else ""
	paint.set_shader_parameter("aurora_bands", 0)
	if look == "":
		return
	var aurora: Dictionary = told.auroras[look]
	var from := int(_hash2(seed, 281) * 4294967296.0)
	var drawn := 1
	var shapes := PackedVector4Array()
	var more := PackedVector4Array()
	var phases := PackedVector4Array()
	var rows: Array[Color] = []
	for band in aurora.bands:
		var of := PackedFloat32Array()
		for i in 6:
			of.append(TAU * _hash2(from, drawn))
			drawn += 1
		var middle := 0.5
		if band.span < 1.0:
			middle = 0.15 + 0.7 * _hash2(from, drawn)
			drawn += 1
		shapes.append(Vector4(band.level, band.base, band.swing, band.tall))
		more.append(Vector4(band.span, band.rays, middle, 0.0))
		phases.append_array([Vector4(of[0], of[1], of[2], of[3]), Vector4(of[4], of[5], 0.0, 0.0)])
		for i in 64:
			var up := i / 63.0
			var k := 1
			while k < band.colors.size() - 1 and band.colors[k][0] < up:
				k += 1
			var a: Array = band.colors[k - 1]
			var b: Array = band.colors[k]
			var mix: float = (up - a[0]) / (b[0] - a[0])
			rows.append(Color(lerpf(a[1], b[1], mix) / 255.0, lerpf(a[2], b[2], mix) / 255.0, lerpf(a[3], b[3], mix) / 255.0).srgb_to_linear())
	var strips := Image.create(64, aurora.bands.size(), false, Image.FORMAT_RGBAF)
	for i in rows.size():
		strips.set_pixel(i % 64, i / 64, rows[i])
	var haze: PackedFloat64Array = aurora.haze.split_floats(",")
	paint.set_shader_parameter("aurora_strips", ImageTexture.create_from_image(strips))
	paint.set_shader_parameter("aurora_shapes", shapes)
	paint.set_shader_parameter("aurora_more", more)
	paint.set_shader_parameter("aurora_phases", phases)
	paint.set_shader_parameter("aurora_pulse", Vector2(aurora.pulse, aurora.beat))
	paint.set_shader_parameter("aurora_haze", Color(haze[0] / 255.0, haze[1] / 255.0, haze[2] / 255.0))
	# The numbers of the shader have 32 bits with a sign
	paint.set_shader_parameter("aurora_seed", seed if seed < 0x80000000 else seed - 0x100000000)
	# So far into its movement: it goes on by the clock, and not by when the round was seen first
	paint.set_shader_parameter("aurora_from", fposmod(Time.get_unix_time_from_system(), 20000.0) + 1000.0 * _hash2(from, 0) - Time.get_ticks_msec() / 1000.0)
	paint.set_shader_parameter("aurora_bands", aurora.bands.size())


## The snow at a time in seconds: how far the clouds have come, how much of it falls, and how hard it is, from 0 to 3.
static func snow(seed: int, seconds: float, wind: float) -> Dictionary:
	var slot := floori(seconds / SHOWER_SLOT)
	if Weather._hash(seed, slot, 3870) >= 0.8:
		return {"cover": 0.0, "fall": 0.0, "strength": 0.0}
	var long := 75.0 + 40.0 * Weather._hash(seed, slot, 3871)
	var drawn := Weather._hash(seed, slot, 3872)
	var strength := 0.0 if drawn < 0.4 else 1.0 if drawn < 0.75 else 2.0 + smoothstep(52.0, 60.0, absf(wind))
	var into := seconds - (slot * SHOWER_SLOT + (SHOWER_SLOT - long) * Weather._hash(seed, slot, 3873))
	return {"cover": minf(smoothstep(0.0, 14.0, into), 1.0 - smoothstep(long - 14.0, long, into)),
		"fall": minf(smoothstep(9.0, 23.0, into), 1.0 - smoothstep(long - 36.0, long - 22.0, into)), "strength": strength}


## How much of the snow that makes the ground white falls in a second (whitens in newSnow.ts).
static func whitens(now: Dictionary) -> float:
	const AFTER := [80.0, 50.0, 32.0, 22.0]
	var low := clampi(floori(now.strength), 0, 2)
	return now.fall / lerpf(AFTER[low], AFTER[low + 1], clampf(now.strength - low, 0.0, 1.0))
