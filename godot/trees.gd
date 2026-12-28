class_name Trees
extends Node2D
## The trees of a round, which are only seen: shots fly through them. They stand where those of the web game do, and the
## same happens to them (client/components/trees.ts): explosions snap them and blow them away, nukes, Napalm and lightning
## light them, dirt buries them and tanks run them over. In the flat field they are drawn from pictures of the models that
## the field with depth has (depth/plants.gd).

const FLIES := 1.4
const FALLS := 260.0
const SHAKES := 1.6
const SHAKE_REACH := 30.0
const BOLT_REACH := 8.0
const STUMP := 0.32
const WIND_LEAN := 0.08
const SWAY := 0.025
## The kinds of weapons that have a ball of fire: what only digs or makes dirt breaks no trees.
const BREAKS := ["blast", "mirv", "roller", "leapfrog", "sandhog", "funky", "plasma"]
const CROWN := [[-0.3, 0.7], [0.28, 0.6], [0.0, 1.0]]
const STUMP_FIRE := [[0.0, 0.6]]

var field: Node2D
var scenery := {}
var all: Array[Dictionary] = []
var time := 0.0
## Whether this field draws them itself, and the pictures it does that with.
var flat := true
var studio: SubViewport


func start(of: Dictionary, terrain: Terrain, tanks: Array) -> void:
	scenery = of
	all.clear()
	if scenery.has("seed"):
		for tree in Land.site(Land.plant(scenery, terrain.columns.size()), terrain, scenery, tanks):
			all.append({"tree": tree, "base": float(tree.base), "state": "standing", "charred": false, "fire": -1.0, "shook": INF, "shake": 0.0,
				"flying": {}, "buried": 0.0, "speed": 0.0, "high": Land.told.shapes[tree.kind].high * tree.size, "half": Land.told.shapes[tree.kind].half * tree.size})
	if flat:
		_photograph()


## Goes on with those of another field, which has seen what happened to them.
func take(other: Trees) -> void:
	if other.scenery.get("seed") == scenery.get("seed") and other.all.size() == all.size():
		for i in all.size():
			all[i] = other.all[i].duplicate(true)


## After a round that was joined on its way: what stood where the ground is gone now went with it, and nothing falls.
func settle(terrain: Terrain) -> void:
	for one in all:
		var top := terrain._ground_at(one.tree.x)
		if top > one.base + 2.0 or one.base - top > one.high * 0.75:
			one.state = "gone"
		one.base = maxf(one.base, top)


func _blow_away(one: Dictionary, from: float, whole: bool, push: float) -> void:
	var away := 1.0 if one.tree.x >= from else -1.0
	one.state = "gone" if whole else "snapped"
	one.flying = {"age": 0.0, "whole": whole, "speed": Vector2(away * (40.0 + 60.0 * push), -(70.0 + 90.0 * push)), "spin": away * (3.0 + 4.0 * push),
		"burnt": one.charred or one.fire >= 0.0}
	if whole:
		one.fire = -1.0


func _catch_fire(one: Dictionary) -> void:
	if one.state != "gone" and not one.charred and one.fire < 0.0:
		one.fire = 0.0


func explode(at: Vector2, radius: float, weapon: String, kind: String) -> void:
	if not kind in BREAKS and weapon != "plasma-blast":
		return
	for one in all:
		if one.state == "gone":
			continue
		var far := at.distance_to(Vector2(one.tree.x, one.base - one.high / 2.0))
		var push := clampf(1.0 - far / (radius + one.high), 0.0, 1.0)
		if far < radius + 2.0:
			_blow_away(one, at.x, true, push)
		elif far < radius + one.high * 0.6 + 6.0 and one.state == "standing":
			_blow_away(one, at.x, not Land.told.shapes[one.tree.kind].snaps, push)
		elif far < 2.0 * radius + SHAKE_REACH:
			one.shook = 0.0
			one.shake = clampf(1.0 - (far - radius) / (radius + SHAKE_REACH), 0.0, 1.0)
		if weapon in ["baby-nuke", "nuke"] and far < 1.8 * radius + 20.0:
			_catch_fire(one)


func burn(x: int, depths: Array) -> void:
	for one in all:
		var i: int = one.tree.x - x
		if i >= 0 and i < depths.size() and depths[i] > 0:
			_catch_fire(one)


func strike(x: float) -> void:
	for one in all:
		if absf(one.tree.x - x) <= BOLT_REACH:
			_catch_fire(one)
			one.shook = 0.0
			one.shake = 0.6


func follow(delta: float, terrain: Terrain, tanks: Array, dirt_falls: bool) -> void:
	time += delta
	for one in all:
		if not one.flying.is_empty():
			one.flying.age += delta
			if one.flying.age > FLIES:
				one.flying = {}
		if one.state == "gone":
			continue
		one.shook += delta
		if one.fire >= 0.0:
			one.fire += delta
			if one.fire > Fires.TREE.out:
				one.charred = true
		# It falls with the dirt under it, and dirt that has come over it buries it
		var top := terrain._ground_at(one.tree.x)
		if top > one.base:
			one.speed += Field.FALL_GRAVITY * delta
			one.base = minf(top, one.base + one.speed * delta)
			one.buried = 0.0
		else:
			one.speed = 0.0
			if not dirt_falls:
				one.buried = one.base - top
		var run_over := func(tank: Dictionary) -> bool:
			return tank.energy > 0 and absf(tank.x - one.tree.x) < tank.get("width", Field.TANK_WIDTH) / 2.0 - 2.0 and absf(tank.y - one.base) < 5.0
		if one.buried > one.high * (0.3 if one.state == "snapped" else 0.75) or tanks.any(run_over):
			one.state = "gone"
			one.fire = -1.0


## Tells what of them burns and smokes.
func tell_fires(fires: Fires) -> void:
	for one in all:
		if one.fire < 0.0 or one.state == "gone":
			continue
		var stump: bool = one.state == "snapped"
		var top: float = one.high * (STUMP if stump else 1.0)
		var strong := Fires.level(one.fire, Fires.TREE)
		var x := float(one.tree.x)
		if strong > 0.0:
			fires.shine(Vector2(x, one.base - top * 0.6), 5.0 + top * 0.7, 0.8 * strong)
			fires.burn(STUMP_FIRE if stump else CROWN, Vector2(x, one.base - top * (0.6 if stump else 0.3)), one.half * 1.7,
				Fires.TREE.high * one.tree.size * (0.6 if stump else 1.0) * strong, one.tree.seed % 1000)
		fires.smoke(Vector2(x, one.base - top * 0.8), Fires.TREE, one.fire, one.tree.seed % 1000, 0.5)


## How burnt one is, from 0 to 1: while it burns its leaves go.
static func burnt(one: Dictionary) -> float:
	return 1.0 if one.charred else 0.0 if one.fire < 0.0 else smoothstep(1.0, Fires.TREE.out - 1.0, one.fire)


## How far one leans, in radians to the right: with the wind, swaying, and shaken by an explosion.
func lean_of(one: Dictionary, wind: float) -> float:
	var flex: float = Land.told.shapes[one.tree.kind].flex * (0.25 if one.state == "snapped" or one.charred else 1.0)
	var blown := clampf(wind / 100.0, -1.5, 1.5)
	var phase: float = (one.tree.seed % 1000) / 159.0
	var lean := flex * (WIND_LEAN * blown + SWAY * (0.35 + absf(blown)) * (sin(time * 1.4 + phase) * 0.7 + sin(time * 3.1 + phase * 2.0) * 0.3))
	if one.shook < SHAKES:
		lean += 0.3 * one.shake * exp(-one.shook * 3.0) * sin(one.shook * 20.0)
	return lean


## Where the part that flies is, and how far it has turned.
static func flown(one: Dictionary) -> Array:
	var t: float = one.flying.age
	var cut: float = 0.0 if one.flying.whole else one.high * STUMP
	return [Vector2(one.tree.x, one.base - cut) + one.flying.speed * t + Vector2(0, FALLS * t * t / 2.0), one.flying.spin * t,
		1.0 - smoothstep(FLIES * 0.45, FLIES, t)]


# In the flat field

const CELL := Vector2(24, 26)
const FINE := 5.0


## Pictures of the models, whole and burnt, beside each other: they are taken once in a round.
func _photograph() -> void:
	if studio != null:
		studio.queue_free()
		studio = null
	if all.is_empty() or DisplayServer.get_name() == "headless":
		return
	studio = SubViewport.new()
	studio.own_world_3d = true
	studio.transparent_bg = true
	studio.use_hdr_2d = true
	studio.msaa_3d = Viewport.MSAA_4X
	studio.size = Vector2i(CELL * Vector2(all.size(), 2) * FINE)
	studio.render_target_update_mode = SubViewport.UPDATE_ONCE
	var camera := Camera3D.new()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = CELL.y * 2 * Plants.PIXEL
	camera.position = Vector3(CELL.x * all.size() / 2.0, -CELL.y, 100) * Plants.PIXEL
	studio.add_child(camera)
	var palette: Dictionary = field.palette
	var side := 1.0 if field.sun.x > field.size.x / 2.0 else -1.0
	for light in [[Vector3(side, 0.9, 0.35), Color(palette.sun), 1.5], [Vector3(-side, 0.6, 1.2), Color(palette.ambient), 0.9]]:
		var lamp := DirectionalLight3D.new()
		lamp.look_at_from_position(light[0], Vector3.ZERO)
		lamp.light_color = light[1]
		lamp.light_energy = light[2]
		studio.add_child(lamp)
	var world := WorldEnvironment.new()
	world.environment = Environment.new()
	world.environment.background_mode = Environment.BG_COLOR
	world.environment.background_color = Color(0, 0, 0, 0)
	world.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	world.environment.ambient_light_color = Color(palette.ambient)
	world.environment.ambient_light_energy = 0.7
	studio.add_child(world)
	for i in all.size():
		for burnt_too in 2:
			var plant := Plants.make(all[i].tree, field.noise)
			plant.position = Vector3(CELL.x * (i + 0.5), -CELL.y * (burnt_too + 1) + 2.0, 0) * Plants.PIXEL
			Plants.show_burnt(plant, float(burnt_too))
			studio.add_child(plant)
	add_child(studio)


func _process(_delta: float) -> void:
	if flat:
		queue_redraw()


func _draw() -> void:
	if studio == null or not Settings.values.trees:
		return
	var picture := studio.get_texture()
	for i in all.size():
		var one := all[i]
		var lit := Color.WHITE + Color(1.0, 0.45, 0.15, 0.0) * minf(1.5, field._fire_at(Vector2(one.tree.x, one.base)))
		if one.state != "gone":
			var top: float = STUMP * one.high if one.state == "snapped" else CELL.y - 2.0
			var under := minf(one.buried, top)
			# Leaned from its foot
			draw_set_transform_matrix(Transform2D(Vector2.RIGHT, Vector2(-tan(lean_of(one, field.weather.wind)), 1), Vector2(one.tree.x, one.base)))
			var charred := burnt(one)
			for burnt_too in 2:
				var clear := charred if burnt_too == 1 else 1.0 - charred
				if clear > 0.0:
					_place(picture, i, burnt_too, under if under > 0.0 else -2.0, top, Color(lit, clear))
		if not one.flying.is_empty():
			var there := flown(one)
			var cut: float = 0.0 if one.flying.whole else one.high * STUMP
			draw_set_transform_matrix(Transform2D(there[1], there[0]) * Transform2D(0.0, Vector2(0, cut)))
			_place(picture, i, int(one.flying.burnt), cut if cut > 0.0 else -2.0, CELL.y - 2.0, Color(lit, there[2]))
	draw_set_transform_matrix(Transform2D.IDENTITY)


## The part of a picture from a height to another, with the foot at 0.
func _place(picture: Texture2D, i: int, row: int, from: float, to: float, tint: Color) -> void:
	var foot := Vector2(CELL.x * (i + 0.5), CELL.y * (row + 1) - 2.0)
	var part := Rect2(-CELL.x / 2.0, -to, CELL.x, to - from)
	draw_texture_rect_region(picture, part, Rect2((foot + part.position) * FINE, part.size * FINE), tint)
