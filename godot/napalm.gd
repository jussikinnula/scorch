class_name Napalm
extends RefCounted
## One pool of burning Napalm: which columns it lies on, since when each of them burns, and the flames and the smoke of it,
## which fires.gd draws like those of the wrecks. The server tells the pool again while it spreads, all of it each time.

## In seconds how long it burns after it was last told, which the game waits for, and how long it then dies down and smokes.
const BURN_TIME := 0.9
const DIES := 1.6
const SMOKES := 3.0
## How far apart the tongues are, along the ground and down a cliff that it runs down, and the places it smokes from.
const APART := 3
const DOWN := 4.0
const SMOKE_APART := 24

var id := 0
var x := 0
var depths: Array = []
## Since it began, and when it was last told.
var age := 0.0
var told := 0.0
## When each column caught fire.
var caught := {}


func tell(at: int, deep: Array) -> void:
	x = at
	depths = deep
	told = age
	for i in deep.size():
		if deep[i] > 0 and not caught.has(at + i):
			caught[at + i] = age


## Whether the game waits for it still, and whether nothing of it is seen any more.
func burns() -> bool:
	return age - told < BURN_TIME


func is_out() -> bool:
	return age - told > BURN_TIME + DIES + SMOKES + Fires.PUFF_LIFE


## How bright it is to what is around it, from 0 to 1.
func strong() -> float:
	return Fires.level(age, _fire(0.0))


func tell_fires(fires: Fires, terrain: Terrain) -> void:
	var before := Vector2.INF
	for i in depths.size():
		var column := x + i
		if column % APART != 0:
			continue
		if depths[i] <= 0 or column < 0 or column >= terrain.columns.size():
			before = Vector2.INF
			continue
		var foot := Vector2(column, terrain._ground_at(column) + 1.5)
		var began: float = caught.get(column, 0.0)
		var fire := _fire(began)
		var high: float = (11.0 + 3.5 * minf(depths[i], 8.0)) * Fires.level(age - began, fire)
		_tongue(fires, foot, high, column)
		# Down a cliff there are more of them than columns
		if before != Vector2.INF:
			for n in range(1, floori(absf(foot.y - before.y) / DOWN)):
				_tongue(fires, before.lerp(foot, n * DOWN / absf(foot.y - before.y)), high * 0.8, column * 31 + n)
		before = foot
		if column % SMOKE_APART == 0:
			fires.shine(foot - Vector2(0, 5), 24.0, 0.5 * Fires.level(age - began, fire))
			fires.smoke(foot - Vector2(0, high * 0.7), fire, age - began, id * 13 + column)


## Where it burns longest it is as old as the pool, and it dies down everywhere at the same time.
func _fire(began: float) -> Dictionary:
	var full := told - began + BURN_TIME
	return {"full": full, "out": full + DIES, "smokes": full + DIES + SMOKES, "thick": 0.8}


func _tongue(fires: Fires, foot: Vector2, high: float, number: int) -> void:
	var own := 0.55 + 0.75 * Land.chance(id, number, 5, 733)
	if high * own >= 1.0:
		fires.flames.append({"foot": foot + Vector2((own - 0.9) * 5.0, 0), "tall": high * own, "half": 5.0 + high * own * 0.3, "number": posmod(number * 17 + id, 97), "strong": 1.0})
