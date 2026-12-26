class_name Wrecks
extends Node2D
## The tanks that were destroyed, as in client/components/wrecks.ts: such a tank burns until it blows up, and then its
## plates or its turret fly from it and lie where they fall, and it is a wreck that burns for a while. Which of the ways and
## which of the wrecks it is comes from the seed of the round and the id of the player, so every screen shows the same. It
## is only seen: the explosion and its harm are those of the rules.

## How long after it was destroyed a tank blows up (DEATH_DELAY), how much sooner that may be seen, and how much later it
## is taken to have gone with nothing to be seen.
const DELAY := 1.2
const EARLY := 0.3
const PATIENCE := 0.16
const BALL := 17.0
const PLATES := {"drop": 2, "plates": 6, "turret": 3}
const FALLS := 330.0
const BOUNCE := 0.28
const STEP := 1.0 / 240.0
const REST := 6 * 240
const BEHIND_TURRET := 5.0
const BARREL := 17.0
const STEEP := 6.0
const ROOM := 70.0
const FLAMES_BEHIND := [[-0.24, 0.75], [0.27, 0.62], [0.02, 1.0]]
const FLAMES_OVER := [[-0.2, 0.4], [0.22, 0.3]]
const HATCH := [[-0.2, 0.7], [0.1, 1.0]]
## Of each wreck: how far its turret has tipped to the front, in degrees, and where it has slid, how high the hull still
## stands, how burnt it is, and how far its barrel hangs down and how much of it is left (RUINS in client/wreckPaint.ts).
const RUINS := {
	"burnt": {"tip": 4.0, "slid": Vector2(0.3, 1.1), "stands": 0.95, "burnt": 0.8, "down": 9.0, "left": 0.85},
	"open": {"tip": 15.0, "slid": Vector2(2.4, 1.9), "stands": 0.9, "burnt": 0.86, "down": 24.0, "left": 0.8},
	"heap": {"tip": -24.0, "slid": Vector2(-3.4, 4.6), "stands": 0.6, "burnt": 0.95, "down": 12.0, "left": 0.5}
}

var field: Node2D
var seed := 0
## By the id of the player.
var dead := {}
var land := 0
var fresh := true
## Whether this field draws what lies around the wrecks itself.
var flat := true


func start(of: int) -> void:
	seed = of
	dead.clear()
	fresh = true
	land += 1


func take(other: Wrecks) -> void:
	dead = other.dead.duplicate(true)
	fresh = false
	for one in dead.values():
		for bit in one.bits:
			bit.rests = -1


## The dirt has changed: what lies on it may fall on.
func moved() -> void:
	land += 1


func is_wreck(id: int) -> bool:
	return dead.has(id) and dead[id].blew


## An explosion at a place, or the beam that a tank goes up in: whose own it is, if it is that of a tank that waits for it.
func hear(at: Vector2, fire: bool) -> void:
	for tank in field.tanks:
		if tank.energy > 0 or not dead.has(int(tank.id)):
			continue
		var one: Dictionary = dead[int(tank.id)]
		if not one.blew and one.waited >= DELAY - EARLY and absf(at.x - tank.x) <= 4.0 and absf(at.y - (tank.y - 6.0)) <= 12.0:
			_blow(one, tank, not fire)


func hear_burn(x: int, wide: int) -> void:
	for tank in field.tanks:
		var one: Dictionary = dead.get(int(tank.id), {})
		if tank.energy <= 0 and not one.is_empty() and not one.blew and one.waited >= DELAY - EARLY and tank.x >= x - 6 and tank.x <= x + wide + 6:
			_blow(one, tank, true)


func _blow(one: Dictionary, tank: Dictionary, ball: bool) -> void:
	one.blew = true
	one.seconds = 0.0
	one.bits = _bits(tank, one.end.blow)
	if ball:
		# Nothing of its own explosion is a fire
		field._blast(Vector2(tank.x, tank.y - 6.0), BALL, "missile", -1, false)


func follow(delta: float) -> void:
	for tank in field.tanks:
		var id := int(tank.id)
		if tank.energy > 0:
			dead.erase(id)
			continue
		if not dead.has(id):
			dead[id] = {"end": Land.end_of(seed, id), "waited": 0.0, "blew": false, "seconds": 0.0, "cold": fresh, "bits": [], "buried": false, "over": 0.0, "snow": 0.0}
			if fresh:
				# It was so before this screen came: what flew from it lies where it fell
				var old: Dictionary = dead[id]
				old.blew = true
				old.seconds = Fires.WRECK.smokes + 10.0
				old.bits = _bits(tank, old.end.blow)
				_move(old.bits, REST)
			continue
		var one: Dictionary = dead[id]
		if not one.blew:
			one.waited += delta
			if one.waited > DELAY + PATIENCE:
				_blow(one, tank, true)
			continue
		one.seconds += delta
		one.buried = one.buried or _top_under(roundi(tank.x), tank.y - 14.0) < tank.y - 14.0
		if one.seconds > Fires.WRECK.smokes:
			one.snow = minf(1.0, one.snow + field.weather.whitens * delta)
		one.over += delta
		var steps := floori(one.over / STEP)
		one.over -= steps * STEP
		_move(one.bits, mini(steps, 60))
	fresh = false
	if flat:
		queue_redraw()


func tell_fires(fires: Fires) -> void:
	for tank in field.tanks:
		var one: Dictionary = dead.get(int(tank.id), {})
		if one.is_empty() or one.cold or one.buried:
			continue
		var fire := Fires.WRECK if one.blew else Fires.CAUGHT
		var seconds: float = one.seconds if one.blew else one.waited
		var strong := Fires.level(seconds, fire)
		var at: Vector2 = field.shown_at(tank)
		var wide: float = tank.get("width", Field.TANK_WIDTH)
		var id := int(tank.id)
		fires.smoke(at - Vector2(0, 9.6), fire, seconds, id)
		if strong <= 0.0:
			continue
		fires.shine(at - Vector2(0, 7), 8.0 + fire.high, strong * (1.0 if one.blew else 0.6))
		if one.blew:
			fires.burn(FLAMES_BEHIND, at, wide * 0.8, fire.high * strong + 6.0, id, true)
			fires.burn(FLAMES_OVER, at - Vector2(0, 3.0 if one.end.wreck == "heap" else 6.0), wide * 0.8, fire.high * strong, id)
		else:
			fires.burn(HATCH, at - Vector2(0, 8.6), wide * 0.4, fire.high * strong, id)


## What flies from a tank that blows up.
func _bits(tank: Dictionary, blow: String) -> Array:
	var of: int = (seed if seed < 0x80000000 else seed - 0x100000000) + int(tank.id) * 7919
	var force := 0.55 if blow == "drop" else 1.0
	var width: float = tank.get("width", Field.TANK_WIDTH)
	var bits: Array = []
	for i in PLATES[blow]:
		var h := func(salt: int) -> float: return Land.chance(of, i, salt, 299)
		var side := 1.0 if (i + floori(h.call(1) * 1.4)) % 2 == 0 else -1.0
		bits.append({"at": Vector2(tank.x + side * h.call(2) * width * 0.35, tank.y - 12.0 * (0.4 + 0.4 * h.call(3))),
			"speed": Vector2(side * (18.0 + 46.0 * h.call(4)), -(95.0 + 85.0 * h.call(5))) * force, "turned": h.call(6) * 6.0, "spin": side * (3.0 + 8.0 * h.call(7)),
			"size": roundf((1.7 + 1.6 * h.call(8)) * 2.0) / 2.0, "which": floori(h.call(9) * 8.0), "turret": false, "way": 0.0, "lies": false, "rests": -1})
	if blow == "turret":
		var drawn := -1.0 if Land.chance(of, 50, 1, 299) < 0.5 else 1.0
		# Not onto a neighbour or out of the field, when there is room on the other side
		var free := func(side: float) -> bool:
			var there: float = tank.x + side * ROOM
			return there >= 0.0 and there <= field.size.x and not field.tanks.any(func(each): return (each.x - tank.x) * side > 0.0 and (each.x - tank.x) * side < ROOM)
		var side: float = drawn if free.call(drawn) or not free.call(-drawn) else -drawn
		bits.append({"at": Vector2(tank.x, tank.y - 9.0), "speed": Vector2(side * (25.0 + 8.0 * Land.chance(of, 50, 2, 299)), -(135.0 + 25.0 * Land.chance(of, 50, 3, 299))),
			"turned": 0.0, "spin": side * (2.2 + 1.2 * Land.chance(of, 50, 4, 299)), "size": 3.0, "which": 0, "turret": true,
			"way": -1.0 if tank.angle > 90 else 1.0, "lies": false, "rests": -1})
	return bits


## The top of the dirt that a height of a column is in, or of the first under it.
func _top_under(x: int, y: float) -> float:
	var columns: Array[PackedInt32Array] = field.terrain.columns
	var column := columns[clampi(x, 0, columns.size() - 1)]
	for i in range(0, column.size() - 1, 2):
		if column[i + 1] > y:
			return column[i]
	return field.terrain.height


## How something lies at its place: how it leans, and how high what it lies on is.
func _lay(bit: Dictionary) -> Vector2:
	var here := _top_under(roundi(bit.at.x), bit.at.y - 4.0)
	var beside := func(far: float) -> float:
		var height := _top_under(roundi(bit.at.x + far), bit.at.y - 4.0) - here
		return 0.0 if absf(height) > 1.8 * absf(far) + 3.0 else height
	var way := -1.0 if bit.way * cos(bit.turned) < 0.0 else 1.0
	var back := -way * BEHIND_TURRET if bit.turret else -4.0
	var ahead := way * BARREL if bit.turret else 4.0
	var steep := clampf((beside.call(ahead) - beside.call(back)) / (ahead - back), -1.6, 1.6)
	var lowest := here
	if bit.turret:
		for i in 5:
			var far := lerpf(back, ahead, i / 4.0)
			lowest = minf(lowest, here + beside.call(far) - steep * far)
	return Vector2(atan(steep), lowest)


func _move(bits: Array, steps: int) -> void:
	for bit in bits:
		for step in steps:
			if bit.rests == land:
				break
			var from: float = bit.at.x
			bit.speed.y += FALLS * STEP
			if not bit.lies:
				bit.at.x += bit.speed.x * STEP
				bit.turned += bit.spin * STEP
			bit.at.y += bit.speed.y * STEP
			var column := roundi(bit.at.x)
			if column < 0 or column >= field.size.x:
				if bit.at.y > field.size.y + 60.0:
					bit.rests = land
				continue
			var top := _top_under(column, bit.at.y)
			if bit.at.y < top - 3.0 * BARREL:
				continue
			var lay := _lay(bit)
			if bit.lies:
				var level := roundf(bit.turned / PI) * PI + lay.x
				bit.turned += (level - bit.turned) * STEP * 14.0
			# A turret stands on its barrel while that points down
			var stands: float = bit.size + 13.0 * maxf(0.0, bit.way * sin(bit.turned - lay.x)) if bit.turret else bit.size * 0.45
			var floor := lay.y - stands
			if bit.at.y < floor:
				continue
			if not bit.lies and bit.at.y > top + STEEP:
				# Into the side of a hill: it falls down along it
				bit.at.x = from
				bit.speed.x *= -0.3
				continue
			bit.at.y = floor
			if bit.lies or absf(bit.speed.y) < 70.0:
				if bit.lies and absf(sin(bit.turned - lay.x)) < 0.001:
					bit.rests = land
				bit.lies = true
				bit.speed.y = 0.0
				continue
			bit.speed *= Vector2(0.45, -BOUNCE)
			bit.spin *= 0.4


## A torn plate, by which of the eight it is.
static func plate(bit: Dictionary) -> PackedVector2Array:
	var outline := PackedVector2Array()
	for i in 5:
		outline.append(Vector2.from_angle(TAU * i / 5.0 + Land.chance(bit.which, i, 1, 7) * 0.7) * Vector2(bit.size * 1.25, bit.size * 0.62) * (0.75 + 0.5 * Land.chance(bit.which, i, 2, 7)))
	return outline


## The colour of a wreck: of the coat of the player little is left.
static func burnt_color(color: Color, burnt: float) -> Color:
	return color.darkened(0.35).lerp(Color(0.25, 0.21, 0.185), burnt)


# In the flat field

func _draw() -> void:
	if field.terrain == null:
		return
	for tank in field.tanks:
		var one: Dictionary = dead.get(int(tank.id), {})
		if one.is_empty():
			continue
		var color := burnt_color(Field.COLORS[int(tank.id) % Field.COLORS.size()], 0.8)
		var type: String = field.types.get(int(tank.id), "tank")
		for bit in one.bits:
			draw_set_transform(bit.at, bit.turned)
			if bit.turret:
				var body: Array = Field.TYPES.get(type, Field.TYPES.tank)
				draw_line(Vector2.ZERO, Vector2(bit.way * BARREL * 0.9, -0.5), color.darkened(0.3), 2.4, true)
				_dome(self, Vector2(0, 2.4), tank.get("width", Field.TANK_WIDTH) / 2.0 * body[3], body[4], color)
			else:
				draw_colored_polygon(plate(bit), color.lightened(0.06))
	draw_set_transform_matrix(Transform2D.IDENTITY)


static func _dome(on: Node2D, foot: Vector2, half: float, high: float, color: Color) -> void:
	var outline := PackedVector2Array()
	for i in 11:
		outline.append(foot + Vector2.from_angle(PI + PI * i / 10.0) * Vector2(half, high))
	on.draw_colored_polygon(outline, color)


## A wreck in the flat field, in the light there: burnt out, blown open or fallen in.
func draw_wreck(tank: Dictionary, type: String, foot: Vector2, lit: Color) -> void:
	var one: Dictionary = dead[int(tank.id)]
	var ruin: Dictionary = RUINS[one.end.wreck]
	var body: Array = Field.TYPES.get(type, Field.TYPES.tank)
	var half: float = tank.get("width", Field.TANK_WIDTH) / 2.0
	var color := burnt_color(Field.COLORS[int(tank.id) % Field.COLORS.size()], ruin.burnt) * lit
	color.a = 1.0
	var dark := color.darkened(0.45)
	var way := -1.0 if tank.angle > 90 else 1.0
	var low: float = body[0] * ruin.stands
	var top: float = body[1] * ruin.stands
	var there: Dictionary = {}
	for bit in one.bits:
		if bit.turret:
			there = bit
	if there.is_empty():
		var at := foot + Vector2(ruin.slid.x * way, -body[1] + ruin.slid.y * 0.8)
		field.draw_set_transform(at, deg_to_rad(ruin.tip) * way)
		field.draw_line(Vector2(0, -body[4] * 0.35), Vector2(0, -body[4] * 0.35) + Vector2.from_angle(deg_to_rad(ruin.down - ruin.tip)) * Vector2(way, 1) * Field.TURRET_LENGTH * ruin.left, dark, 2.6, true)
		_dome(field, Vector2.ZERO, half * body[3], body[4], color)
		field.draw_set_transform_matrix(Transform2D.IDENTITY)
	if type != "hover":
		field._draw_wheels(type, foot, half, lit * Color(0.55, 0.52, 0.5))
	# The hull, whose top is torn where a plate or the turret was
	var hull := PackedVector2Array([foot + Vector2(-half, -low)])
	var pieces := 9
	for i in pieces:
		var x := lerpf(-half * body[2], half * body[2], i / (pieces - 1.0))
		var torn: float = {"burnt": 0.6, "open": 3.0, "heap": 2.2}[one.end.wreck] * Land.chance(seed, int(tank.id), i, 41)
		if not there.is_empty() and absf(x) < half * body[3]:
			torn += 1.8
		hull.append(foot + Vector2(x, -maxf(low + 0.4, top - torn)))
	hull.append(foot + Vector2(half, -low))
	hull.append(foot + Vector2(half * 0.96, -low * 0.5))
	hull.append(foot + Vector2(-half * 0.96, -low * 0.5))
	field.draw_colored_polygon(hull, color)
	field.draw_polyline(hull.slice(0, pieces + 2), color.lightened(0.18), 0.6, true)
	if one.snow > 0.0:
		field.draw_polyline(hull.slice(0, pieces + 2), Color(0.95, 0.98, 1.05, one.snow), 0.6 + 1.6 * one.snow, true)
