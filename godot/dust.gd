class_name Dust
extends Node2D
## What the weapons throw up that is no fire: puffs of dust and of smoke, which hang and are blown by the wind, and clods
## and crumbs of the ground, which fall and settle into it. With them each weapon that moves dirt has a look of its own,
## as in the web game (dirtSpray.ts, dirtWeapons.ts, chargeJets.ts and deathSparks.ts in client/components): the burst of a
## riot bomb, the wedge of a charge, the splash of a ball of dirt, the dust over the tunnels of a digger as they fall in,
## the pulse of an Earth Disrupter through the ground, and the sparks that a tank goes up in. It only shows: the dirt moves
## as the server tells. It is drawn over the flat field and over the field with depth alike.

const GRAVITY := 520.0
const MOST_PUFFS := 90
const MOST_CLODS := 420
const SETTLE := 0.45
## How far from its hole the dirt that falls is over the tunnels of a digger, how fast the pulse of an Earth Disrupter
## runs and how far apart it raises dust, and the holes that a tank burns as it goes up in sparks (shared/sim/shots.ts).
const HOLE_REACH := 320.0
const PULSE_SPEED := 700.0
const PULSE_STEP := 56.0
const SPARK_HOLE := 4
const SPARK_STEP := 8.0
const SPARK_REACH := 120.0
const RING_TIME := 0.42
## How long the wedge of a charge and the rays of sparks are waited for: their dirt changes right after they are told.
const WAITS := 1.5

var field: Node2D
var row := 720.0 / 440.0
var clouds := Node2D.new()
var puffs: Array[Dictionary] = []
var clods: Array[Dictionary] = []
var sparks: Array[Dictionary] = []
var rims: Array[Dictionary] = []
var rings: Array[Dictionary] = []
## What waits for the dirt: charges, and the holes of the diggers. And the pulses that run.
var charges: Array[Dictionary] = []
var holes: Array[Dictionary] = []
var pulses: Array[Dictionary] = []
var tones: Array[Color] = []
var dust := Color.WHITE
var smoke := Color(0.2, 0.17, 0.16)
var number := 0


func _ready() -> void:
	clouds.material = ShaderMaterial.new()
	clouds.material.shader = load("res://shaders/dust.gdshader")
	clouds.draw.connect(_draw_puffs)
	add_child(clouds)


func start(ground: Array, palette: Dictionary, sun: Vector2, volume: Texture3D) -> void:
	for each in [puffs, clods, sparks, rims, rings, charges, holes, pulses]:
		each.clear()
	for each in get_children():
		if each is Plasma:
			each.queue_free()
	row = field.size.y / 440.0
	var lit := Color(palette.ambient).lerp(Color(palette.sun), 0.4).lightened(0.25)
	var light := Color(ground[0])
	var dark := Color(ground[1])
	# A clod in the air is in its own shadow: darker than the ground that is lit from above
	tones = [light.darkened(0.12) * lit, light.lerp(dark, 0.5) * lit, light * lit, dark * lit]
	dust = light.lerp(Color(0.86, 0.84, 0.82), 0.55)
	# One of each, too small to see: the graphics chip makes its programs then, and not as the first weapon goes off
	_puff({"at": Vector2.ONE, "goes": Vector2.ZERO, "up": 0.0, "size": 0.4, "life": 0.4, "thick": 0.02, "color": dust})
	plasma(Vector2.ONE, 0.4, volume, [])
	clouds.material.set_shader_parameter("volume", volume)
	clouds.material.set_shader_parameter("sun_color", Color(palette.sun))
	clouds.material.set_shader_parameter("sky_light", Color(palette.ambient))
	clouds.material.set_shader_parameter("sun_side", 1.0 if sun.x > field.size.x / 2.0 else -1.0)


## What a weapon throws up as it goes off.
func explode(at: Vector2, radius: float, weapon: String, kind: String, last: bool) -> void:
	match kind:
		"riot":
			spray(at, radius, {"strength": 1.0 if radius < 75.0 else 1.25, "spread": 1.1, "lag": 0.08})
		"dirt", "liquid":
			spray(at, maxf(radius, 20.0), {"strength": 0.6 * minf(1.3, 0.75 + radius / 140.0), "spread": 1.75, "rim": 0.9, "dust": 1.4})
		"charge":
			charges.append({"at": at, "weapon": weapon, "radius": radius, "age": 0.0})
		"digger":
			holes.append({"at": at, "heads": 1 + int(weapon == "digger") + 2 * int(weapon == "heavy-digger")})
			spray(at, 14.0, {"strength": 0.35, "spread": 0.5, "dust": 0.6})
		"sandhog":
			if radius <= 4.0:
				holes.append({"at": at, "heads": 3})
				spray(at, 14.0, {"strength": 0.35, "spread": 0.5, "dust": 0.6})
			else:
				spray(at, radius, {"strength": 0.8, "spread": 0.9, "dust": 0.5, "lag": 0.1, "late": 0.6})
		"disrupter":
			spray(at, 26.0, {"strength": 0.45, "spread": 1.1, "dust": 0.8})
			pulses.append({"x": at.x, "age": 0.0, "raised": 0})
		"roller":
			# It lies on the ground as it goes off, and blows dust along it to both sides
			for side in [-1.0, 1.0]:
				spray(at, radius * 0.8, {"direction": -PI / 2 + side * 1.15, "strength": 0.45, "spread": 0.35, "dust": 0.7, "pieces": 0.7, "lag": 0.05, "low": true, "late": 0.35})
	if last or weapon in ["nuke", "baby-nuke"]:
		_mushroom(at, radius)
	elif kind in ["blast", "mirv", "leapfrog", "roller", "funky"]:
		_wisps(at, radius)


## Dust and clods from a place: how large what threw them is, which way, how wide and how hard. As dirtSpray.ts has it.
func spray(at: Vector2, large: float, how: Dictionary) -> void:
	var strength: float = how.get("strength", 1.0)
	var spread: float = how.get("spread", 1.0)
	var direction: float = how.get("direction", -PI / 2)
	var amount: float = strength * pow(clampf(large / 30.0, 0.5, 2.0), 0.7)
	var thick: float = how.get("dust", 1.0)
	var full := minf(1.0, strength)
	# Dust that keeps to the ground is wide and rises little
	var low: bool = how.get("low", false)
	for i in maxi(1, roundi((3 + 5 * full) * thick)):
		var angle := direction + (randf() + randf() - 1.0) * spread * 0.8
		_puff({
			"at": at + Vector2.from_angle(angle) * large * how.get("rim", 0.0),
			"goes": Vector2.from_angle(angle) * large * randf_range(0.25, 1.1) * sqrt(full),
			"up": large * randf_range(0.2, 0.6) * (0.4 if low else 1.0), "size": large * randf_range(0.36, 0.64) * (0.55 + 0.45 * full),
			"wide": randf_range(1.5, 2.1) if low else randf_range(1.0, 1.4), "age": -how.get("late", 0.0),
			"life": 3.2 * randf_range(0.7, 1.3) * (0.5 + 0.5 * full), "thick": 0.6 * (0.5 + 0.5 * full) * minf(1.0, thick), "color": dust
		})
	var count := roundi(42 * amount * how.get("pieces", 1.0))
	for i in count:
		var crumb := i > count * 0.38
		var angle := direction + (randf() + randf() - 1.0) * spread
		var power := randf_range(0.35, 1.0) * sqrt(minf(2.0, strength)) * (1.1 if crumb else 1.0)
		var way := Vector2.from_angle(angle)
		_clod(at + way * large * (how.get("rim", 0.3) + 0.45 * randf()), way * sqrt(3.0 * GRAVITY * row * large) * power,
			large * (randf_range(0.012, 0.024) if crumb else randf_range(0.025, 0.06)), -how.get("lag", 0.0) - randf() * 0.06)


func _puff(of: Dictionary) -> void:
	number = (number + 1) % 512
	# What it is told of itself is kept
	of.merge({"age": 0.0, "blown": 0.0, "number": number, "hot": 0.0, "drift": randf_range(0.6, 1.0), "wide": 1.15})
	puffs.append(of)
	if puffs.size() > MOST_PUFFS:
		puffs.pop_front()


func _clod(at: Vector2, speed: Vector2, large: float, age := 0.0) -> void:
	if clods.size() >= MOST_CLODS:
		return
	var shape := PackedVector2Array()
	for i in 5:
		shape.append(Vector2.from_angle(TAU * i / 5.0) * maxf(0.7, large) * randf_range(0.7, 1.25))
	clods.append({"at": at, "speed": speed, "shape": shape, "age": age, "turn": randf() * TAU, "spin": randf_range(-9, 9),
		"tone": tones[[0, 0, 1, 1, 2, 3].pick_random()], "landed": -1.0})


## The smoke that a fire leaves, for the wind to take.
func _wisps(at: Vector2, radius: float) -> void:
	for i in 3:
		_puff({"at": at + Vector2(randf_range(-0.4, 0.4), randf_range(-0.3, 0.1)) * radius, "goes": Vector2.ZERO, "up": radius * randf_range(0.7, 1.3),
			"size": radius * randf_range(0.35, 0.55), "life": randf_range(2.4, 3.6), "thick": 0.34, "color": smoke, "age": -0.8 * clampf(radius / 44.0, 1.2, 4.0)})


## The ring of the shock of a nuke, and its smoke: a stem that rises out of the fire, and a cap that rolls out over it.
func _mushroom(at: Vector2, radius: float) -> void:
	rings.append({"at": at, "radius": radius, "age": 0.0})
	# When the fire has begun to soot over (life in explosion.gd)
	var late := 0.45 * clampf(radius / 44.0, 1.2, 4.0)
	for i in 5:
		_puff({"at": at + Vector2(randf_range(-0.12, 0.12) * radius, 0), "goes": Vector2.ZERO, "up": radius * (0.35 + 0.3 * i),
			"size": radius * randf_range(0.26, 0.36), "life": 4.4, "thick": 0.6, "color": smoke, "hot": 1.0, "age": -late, "wide": 0.95})
	for i in 7:
		var side := (i - 3) / 3.0
		_puff({"at": at, "goes": Vector2(side * radius * 0.85, 0), "up": radius * (1.95 - 0.35 * side * side + randf_range(-0.08, 0.08)),
			"size": radius * randf_range(0.36, 0.46), "life": 4.8, "thick": 0.62, "color": smoke, "hot": 0.8, "age": -late, "wide": 1.25})


## The dirt has changed: the charges and the holes that waited for it are shown. `falling` is that of the terrain.
func change(changes: Array, falling: Dictionary) -> void:
	for charge in charges:
		if not _rays(charge, changes):
			_wedge(charge, changes)
	charges = charges.filter(func(charge): return not charge.has("shown"))
	if falling.is_empty() or holes.is_empty():
		return
	for hole in holes:
		var over := falling.keys().filter(func(x): return absf(x - hole.at.x) <= HOLE_REACH and falling[x].runs[0].falls >= 1)
		if over.is_empty():
			continue
		hole.shown = true
		over.sort()
		var step := maxi(34, over.size() / 16)
		for i in range(step / 2 % over.size(), over.size(), step):
			var x: int = over[i]
			# It rises when the dirt has come down
			var wait: float = sqrt(2.0 * falling[x].runs[0].falls / 900.0)
			var from := Vector2(x, field.terrain._ground_at(x))
			spray(from, 40.0 * (0.85 + 0.05 * hole.heads), {"direction": _out_of(x), "strength": 0.9, "spread": 0.6, "pieces": 0.12, "rim": 0.3, "lag": wait, "late": wait})
	holes = holes.filter(func(hole): return not hole.has("shown"))


## Up, and leaning out of a slope.
func _out_of(x: int) -> float:
	var most: int = field.terrain.columns.size() - 1
	return -PI / 2 + 0.5 * atan((field.terrain._ground_at(mini(most, x + 8)) - field.terrain._ground_at(maxi(0, x - 8))) / 16.0)


## A charge clears a wedge of dirt, or throws one: which way it goes and how far is read from the circles that the server
## cuts (chargeJets.ts).
func _wedge(charge: Dictionary, changes: Array) -> void:
	var throws: bool = charge.weapon == "dirt-charge"
	var near := INF
	var far := -1.0
	var end := {}
	for each in changes:
		if each.op != ("fill" if throws else "carve"):
			continue
		var distance: float = charge.at.distance_to(Vector2(each.x, each.y))
		if distance > 260.0:
			continue
		near = minf(near, distance)
		if distance > far:
			far = distance
			end = each
	if far <= 0.0:
		return
	charge.shown = true
	var reach: float = far + end.r
	var direction: float = (Vector2(end.x, end.y) - charge.at).angle()
	var spread := deg_to_rad(30.0)
	var large := clampf(reach / 72.0, 0.5, 2.2)
	if not throws:
		near = 0.0
	for i in maxi(3, roundi((3.0 if throws else 11.0) * sqrt(large))):
		var angle := direction + (randf() + randf() - 1.0) * spread
		var out := near + (reach - near) * randf_range(0.55 if throws else 0.25, 1.05)
		_puff({"at": charge.at, "goes": Vector2.from_angle(angle) * out, "fast": 0.16, "up": reach * randf_range(0.1, 0.35),
			"size": reach * randf_range(0.17, 0.26), "life": 2.6 * randf_range(0.65, 1.35) * (0.7 if throws else 1.0), "thick": 0.6, "color": dust})
	if throws:
		# As from a hose: each clod flies to its place in the wedge, and becomes the dirt that is there
		for i in roundi(90 * large):
			var angle := direction + randf_range(-0.85, 0.85) * spread
			var distance := near + (reach - near) * sqrt(randf()) * 0.92
			var takes := 0.1 + distance / 1000.0
			var to := Vector2.from_angle(angle) * distance
			_clod(charge.at, to / takes - Vector2(0, 0.5 * GRAVITY * row * takes), minf(3.4, reach * randf_range(0.012, 0.034)), -randf() * 0.24)
			clods[-1].ends = takes
	else:
		spray(charge.at, reach * 0.85, {"direction": direction, "spread": spread * 0.85, "strength": 0.6, "dust": 0.2})


## A tank that goes up in sparks is told as a Riot Blast, but burns rays of small holes (deathSparks.ts).
func _rays(charge: Dictionary, changes: Array) -> bool:
	if charge.weapon != "riot-blast":
		return false
	var rays: Array[Array] = []
	var last := INF
	for each in changes:
		if each.op != "carve" or int(each.r) != SPARK_HOLE:
			continue
		var at := Vector2(each.x, each.y)
		var distance: float = charge.at.distance_to(at)
		if distance > SPARK_REACH + SPARK_STEP:
			continue
		if distance < last - SPARK_STEP / 2.0 or rays.is_empty():
			rays.append([])
		rays[-1].append(at)
		last = distance
	if rays.is_empty():
		return false
	charge.shown = true
	for ray in rays:
		var to: Vector2 = ray[-1] - charge.at
		var takes := 0.28 * randf_range(0.85, 1.15) * (0.6 + 0.4 * to.length() / SPARK_REACH)
		for i in 3:
			sparks.append({"from": charge.at, "to": to * (1.0 - i * 0.12), "takes": takes * (1.0 + i * 0.35), "age": -0.03 * i, "wide": 1.0 - i * 0.25})
		for at in ray:
			rims.append({"at": at, "age": -takes * charge.at.distance_to(at) / maxf(1.0, to.length())})
	rings.append({"at": charge.at, "pop": true, "age": 0.0, "radius": 22.0})
	return true


func plasma(at: Vector2, radius: float, volume: Texture3D, tanks: Array) -> void:
	var cloud := Plasma.new()
	cloud.setup(at, radius, volume, tanks)
	add_child(cloud)


## The light of what burns here, for the field: the pop of a tank that goes up in sparks.
func lights() -> Array[Dictionary]:
	var made: Array[Dictionary] = []
	for each in rings:
		if each.has("pop"):
			made.append({"at": Vector4(each.at.x, each.at.y, 260, 3.5 * exp(-each.age * 5.0)), "color": Color(1.0, 0.55, 0.2)})
	return made


func _solid(at: Vector2) -> bool:
	var x := int(at.x)
	if x < 0 or x >= field.terrain.columns.size():
		return false
	var column: PackedInt32Array = field.terrain.columns[x]
	for i in range(0, column.size() - 1, 2):
		if at.y >= column[i] and at.y < column[i + 1]:
			return true
	return false


func _process(delta: float) -> void:
	if field.terrain == null:
		return
	for each in charges:
		each.age += delta
	charges = charges.filter(func(each): return each.age < WAITS)
	_run_pulses(delta)
	var wind: float = field.weather.wind / 100.0 * 18.0 * row * delta
	for each in puffs:
		each.age += delta
		if each.age > 0.0:
			each.blown += wind * each.drift
	puffs = puffs.filter(func(each): return each.age < each.life)
	for each in clods:
		_fly(each, delta)
	clods = clods.filter(func(each): return each.landed < SETTLE and each.age < 3.0 and each.at.y < field.size.y)
	for list in [sparks, rims, rings]:
		for each in list:
			each.age += delta
	sparks = sparks.filter(func(each): return each.age < each.takes + 0.45)
	rims = rims.filter(func(each): return each.age < 1.0)
	rings = rings.filter(func(each): return each.age < RING_TIME)
	clouds.queue_redraw()
	queue_redraw()


func _fly(each: Dictionary, delta: float) -> void:
	each.age += delta
	if each.age <= 0.0:
		return
	if each.landed >= 0.0:
		each.landed += delta
		return
	each.speed.y += GRAVITY * row * delta
	each.speed.x *= exp(-0.7 * delta)
	each.at += each.speed * delta
	each.turn += each.spin * delta
	if each.has("ends"):
		if each.age >= each.ends:
			each.landed = SETTLE
	elif each.speed.y > 0.0 and _solid(each.at):
		each.landed = 0.0


func _run_pulses(delta: float) -> void:
	for each in pulses:
		each.age += delta
		while (each.raised + 1) * PULSE_STEP <= each.age * PULSE_SPEED:
			each.raised += 1
			for side in [-1, 1]:
				var x := int(each.x + side * each.raised * PULSE_STEP)
				if x >= 0 and x < field.terrain.columns.size() and field.terrain._ground_at(x) < field.size.y:
					spray(Vector2(x, field.terrain._ground_at(x)), 44.0, {"strength": 0.55, "spread": 0.9, "dust": 0.8, "pieces": 0.6, "low": true})
	pulses = pulses.filter(func(each): return each.age * PULSE_SPEED < field.size.x)


func _draw_puffs() -> void:
	for each in puffs:
		if each.age <= 0.0:
			continue
		var t: float = each.age / each.life
		var at: Vector2 = each.at + each.goes * (1.0 - exp(-each.age / each.get("fast", 0.3))) + Vector2(each.blown, -each.up * (1.0 - exp(-each.age / 1.2)))
		var large: float = each.size * (0.6 + 0.9 * (1.0 - exp(-each.age / 0.5)))
		var alpha: float = each.thick * 1.5 * minf(1.0, each.age / 0.1) * pow(1.0 - t, 1.5)
		if alpha < 0.01:
			continue
		var color: Color = each.color
		if each.hot > 0.0:
			# The fire under it is seen through it at first
			color += Color(0.75, 0.2, 0.03) * each.hot * exp(-each.age * 2.2)
		var fire: float = minf(1.2, field._fire_at(at) * 0.12)
		color = Color(color.r * (1.0 + fire), color.g * (1.0 + fire * 0.5), color.b * (1.0 + fire * 0.2), minf(0.94, alpha))
		var half := Vector2(large * each.wide, large)
		var number_at := Vector2(each.number * 2, floorf(each.age * 10.0) * 2)
		clouds.draw_polygon(PackedVector2Array([at - half, at + Vector2(half.x, -half.y), at + half, at + Vector2(-half.x, half.y)]), PackedColorArray([color]),
			PackedVector2Array([number_at, number_at + Vector2(1, 0), number_at + Vector2.ONE, number_at + Vector2(0, 1)]))


func _draw() -> void:
	for each in clods:
		if each.age <= 0.0:
			continue
		var left := sqrt(1.0 - maxf(0.0, each.landed) / SETTLE)
		if left < 0.15:
			continue
		draw_set_transform(each.at, each.turn, Vector2.ONE * left)
		draw_primitive(each.shape.slice(0, 4), PackedColorArray([each.tone, each.tone, each.tone.darkened(0.25), each.tone.darkened(0.25)]), PackedVector2Array())
	draw_set_transform(Vector2.ZERO)
	for each in rims:
		if each.age > 0.0 and field.terrain != null:
			var part: float = each.age
			var hot := Color(5.0, 3.6, 1.4).lerp(Color(3.0, 0.7, 0.08), minf(1.0, part / 0.35))
			hot.a = (1.0 - part) * (1.0 - part)
			for i in 8:
				var way := Vector2.from_angle(TAU * i / 8.0) * 5.0
				if _solid(each.at + way * 1.3):
					draw_circle(each.at + way, 1.5, hot)
	for each in rings:
		var t: float = each.age / RING_TIME
		if each.has("pop"):
			for i in 4:
				draw_circle(each.at, each.radius * (1.0 - i * 0.22), Color(1.8, 1.0, 0.4, 0.16 * exp(-each.age * 9.0)), true, -1.0, true)
			continue
		var far: float = each.radius * (0.35 + 1.25 * (1.0 - pow(1.0 - t, 3.0)))
		draw_arc(each.at, far, 0, TAU, 96, Color(1.1, 0.8, 0.55, 0.16 * (1.0 - t)), each.radius * 0.1, true)
		draw_arc(each.at, far, 0, TAU, 96, Color(1.5, 1.35, 1.1, 0.5 * pow(1.0 - t, 1.5)), maxf(1.2, each.radius * 0.014), true)
	for each in sparks:
		if each.age > 0.0:
			_draw_spark(each)


func _spark_at(each: Dictionary, age: float) -> Vector2:
	var u := clampf(age / each.takes, 0.0, 1.0)
	var at: Vector2 = each.from + each.to * u * (1.4 - 0.4 * u)
	var after := maxf(0.0, age - each.takes)
	return at + each.to / each.takes * 0.6 * 0.55 * (1.0 - exp(-after / 0.55)) + Vector2(0, 0.5 * GRAVITY * after * after)


func _draw_spark(each: Dictionary) -> void:
	var left: float = 1.0 - clampf((each.age - each.takes) / 0.45, 0.0, 1.0)
	var head := _spark_at(each, each.age)
	var tail := _spark_at(each, maxf(0.0, each.age - 0.09))
	draw_line(tail, head, Color(2.2, 0.7, 0.1, 0.55 * left), 1.8 * each.wide, true)
	draw_line(tail.lerp(head, 0.5), head, Color(3.4, 2.1, 0.8, left), 1.0 * each.wide, true)
