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
## What running() tells when nothing runs: a place beside the field.
const NOWHERE := Vector3(-1000, -1000, 0)

var eye := Vector3.ZERO
var size := Vector2.ZERO
## By the pool: its flames, each with its place, how high it may be and when it is reached.
var pools := {}
var made := {}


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
	multimesh.visible_instance_count = 0


## How far down the slope it runs from a place in the plane. The same is in dirt.gdshader, which paints what is burnt.
static func reach(x: float) -> float:
	var long := 0.5 + 0.3 * sin(x * 0.19) + 0.2 * sin(x * 0.083 + 1.3)
	return 26.0 + 120.0 * long * long


## Where a pool still runs down, from one x to another, and how far it has come: the ground is burnt no further than that.
func running(burns: Dictionary) -> Vector3:
	if burns.is_empty():
		return NOWHERE
	var newest: Napalm = burns[burns.keys().max()]
	return Vector3(newest.x, newest.x + newest.depths.size(), newest.age * RUNS)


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


func follow(burns: Dictionary, body: Body, terrain: Terrain) -> void:
	var shown := 0
	for id in burns:
		var pool: Napalm = burns[id]
		if pool.strong() <= 0.0:
			continue
		# It is told again while it spreads. The slopes are not read while the threads lay them
		if made.get(id, -1.0) != pool.told and body.task < 0:
			made[id] = pool.told
			pools[id] = _lay(pool, body, terrain)
		for each in pools.get(id, []):
			var began: float = pool.caught.get(each.column, 0.0)
			var level := Fires.level(pool.age - began - each.at.y / RUNS, pool._fire(began + each.at.y / RUNS))
			var tall: float = minf((10.0 + 2.5 * minf(each.deep, 8.0)) * each.own * each.thins, each.room) * level
			if tall < 1.5 or shown >= MOST:
				continue
			multimesh.set_instance_transform(shown, Transform3D(Basis.from_scale(Vector3((6.0 + tall * 0.55) * PIXEL, tall * PIXEL, 1.0)),
				Vector3(each.at.x, size.y - each.y - 1.0 + tall / 2.0, each.at.y + 2.0) * PIXEL))
			multimesh.set_instance_custom_data(shown, Color(each.number, 0, 0))
			shown += 1
	multimesh.visible_instance_count = shown
