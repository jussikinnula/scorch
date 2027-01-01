class_name Streams
extends MultiMeshInstance3D
## Napalm that runs down the slopes in front of the plane of play, in streams of their own length, and its flames. It is
## only seen: what burns in the game is told by the pool in the plane (napalm.gd). No flame comes up over the ground that is
## played on, so they hide neither the tanks nor the sky.

const PIXEL := 0.01
const MOST := 800
## How far apart the flames are, to the side and down the slope, and how near to the plane the first ones are.
const ASIDE := 6
const DOWN := 16.0
const NEAREST := 16.0
## How fast it runs, in pixels a second.
const RUNS := 130.0
## So long after a pool was last told all its streams have run down. No stream is as long as FAR.
const RUN_DOWN := 1.3
const FAR := 1000.0
## The ground is burnt so far beside a pool.
const BESIDE := 12
## One of so many flames smokes, in so many puffs.
const SMOKES := 6
const PUFFS := 6
## How brightly each flame lights the ground around it.
const SHINES := 0.5

var eye := Vector3.ZERO
var size := Vector2.ZERO
## By the pool: its flames, each with its place, how high it may be and when it is reached.
var pools := {}
var made := {}
## How far Napalm has run down from each column, for dirt.gdshader: the slope is burnt no further than that.
var come := PackedFloat32Array()
var told_come: ImageTexture


func _init() -> void:
	multimesh = MultiMesh.new()
	multimesh.transform_format = MultiMesh.TRANSFORM_3D
	multimesh.use_custom_data = true
	multimesh.mesh = QuadMesh.new()
	multimesh.instance_count = MOST
	multimesh.visible_instance_count = 0
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	# The flames are moved all the time
	custom_aabb = AABB(Vector3(-20, -20, -5), Vector3(60, 60, 20))


func start(field_size: Vector2, field_eye: Vector3) -> void:
	size = field_size
	eye = field_eye
	pools.clear()
	made.clear()
	come.clear()
	multimesh.visible_instance_count = 0


## How far down the slope it runs from a place in the plane. The same is in dirt.gdshader, which paints what is burnt.
static func reach(x: float) -> float:
	var long := 0.5 + 0.3 * sin(x * 0.19) + 0.2 * sin(x * 0.083 + 1.3)
	return 26.0 + 120.0 * long * long


## The dirt of the plane of play has changed. Where its top has not burnt, new Napalm has all of the slope to run down. Where
## it has, the slope stays as it is, whatever comes over it later: a second pool does not make black ground clean.
func change(terrain: Terrain, burns: Dictionary) -> void:
	come.resize(terrain.columns.size())
	for x in come.size():
		if not _is_burnt(terrain, x):
			come[x] = 0.0
		elif come[x] <= 0.0 and not burns.values().any(func(pool): return x >= pool.x - BESIDE and x < pool.x + pool.depths.size() + BESIDE):
			# Burnt before this was seen, or dug out again
			come[x] = FAR
	_tell_come()


## As burnt() in dirt.gdshader.
static func _is_burnt(terrain: Terrain, x: int) -> bool:
	var marks := terrain.burnt[x]
	var y := terrain._ground_at(x)
	for i in range(0, marks.size() - 1, 2):
		if y >= marks[i] - 1.5 and y < marks[i + 1] + 1.0:
			return true
	return false


## Each stream has come as far as it has had time for since its column caught fire.
func _run_down(burns: Dictionary) -> void:
	var runs := false
	for pool: Napalm in burns.values():
		if pool.age - pool.told > RUN_DOWN:
			continue
		runs = true
		var last := pool.x + pool.depths.size() - 1
		for x in range(maxi(0, pool.x - BESIDE), mini(come.size(), last + BESIDE + 1)):
			var began: float = pool.caught.get(clampi(x, pool.x, last), pool.age)
			come[x] = maxf(come[x], (pool.age - began) * RUNS)
	if runs:
		_tell_come()


func _tell_come() -> void:
	var row := Image.create_from_data(come.size(), 1, false, Image.FORMAT_RF, come.to_byte_array())
	if told_come == null or told_come.get_width() != come.size():
		told_come = ImageTexture.create_from_image(row)
	else:
		told_come.update(row)


## The ground has changed, and so the flames are laid anew.
func settle() -> void:
	made.clear()


func _lay(pool: Napalm, body: Body, terrain: Terrain) -> Array[Dictionary]:
	var laid: Array[Dictionary] = []
	for i in pool.depths.size():
		var x := pool.x + i
		if pool.depths[i] <= 0 or x % ASIDE != 0 or x < 0 or x >= terrain.columns.size():
			continue
		var z := NEAREST + DOWN * Land.chance(x, 1, 5, 77)
		while z < reach(x):
			var at := Vector2(x + 9.0 * (Land.chance(x, roundi(z), 5, 78) - 0.5), z)
			var y := Growth.ground_at(body, at)
			var nearer := eye.z / (eye.z - z)
			# As high as the ground of the plane is seen over it
			var above := terrain._ground_at(clampi(roundi(eye.x + (at.x - eye.x) * nearer), 0, terrain.columns.size() - 1))
			var room := (eye.y + (y - eye.y) * nearer - above) / nearer
			if room > 4.0:
				laid.append({"at": at, "y": y, "room": room, "column": x, "deep": pool.depths[i], "number": (x * 17 + roundi(z) * 5 + pool.id) % 97,
					"own": 0.35 + 1.1 * Land.chance(x, roundi(z), 5, 79), "thins": 1.0 - 0.45 * z / reach(x)})
			z += DOWN * (0.6 + 0.8 * Land.chance(x, roundi(z), 5, 80))
	return laid


func follow(burns: Dictionary, body: Body, terrain: Terrain, around: SlopeFires = null) -> void:
	_run_down(burns)
	var shown := 0
	for id in burns:
		var pool: Napalm = burns[id]
		# They flicker together, and each flame by its shape
		var flickers := randf_range(0.85, 1.0)
		# It is told again while it spreads. The slopes are not read while the threads lay them
		if made.get(id, -1.0) != pool.told and body.task < 0:
			made[id] = pool.told
			pools[id] = _lay(pool, body, terrain)
		for each in pools.get(id, []):
			var began: float = pool.caught.get(each.column, 0.0) + each.at.y / RUNS
			var fire := pool._fire(began)
			var level := Fires.level(pool.age - began, fire)
			if around != null:
				if level > 0.0:
					around.shine(each.at, SHINES * level * each.own * each.thins * flickers)
				if each.number % SMOKES == 0:
					around.smoke(Vector3(each.at.x, each.y - 8.0, each.at.y + 3.0), fire, pool.age - began, each.number + each.column, PUFFS)
			var tall: float = minf((10.0 + 2.5 * minf(each.deep, 8.0)) * each.own * each.thins, each.room) * level
			if tall < 1.5 or shown >= MOST:
				continue
			multimesh.set_instance_transform(shown, Transform3D(Basis.from_scale(Vector3((6.0 + tall * 0.55) * PIXEL, tall * PIXEL, 1.0)),
				Vector3(each.at.x, size.y - each.y - 1.0 + tall / 2.0, each.at.y + 2.0) * PIXEL))
			multimesh.set_instance_custom_data(shown, Color(each.number, 0, 0))
			shown += 1
	multimesh.visible_instance_count = shown
