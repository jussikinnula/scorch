class_name Field
extends Node2D
## Draws the playing field. The sizes are those of shared/sim/field.ts, in pixels of the field.

const TANK_WIDTH := 28.0
const TANK_HEIGHT := 12.0
const TURRET_LENGTH := 18.0
const SHIELD_RADIUS := 30.0
const FALL_GRAVITY := 900.0
## How often the server tells where the shots are (SHOTS_INTERVAL): they are drawn on their way between two tellings.
const SHOTS_INTERVAL := 0.05
const TRAIL_TIME := 0.7
## How fast a tank that drives is shown to go, in pixels a second.
const SLIDE_SPEED := 160.0
## How bright the flames behind the wrecks are here: what is much brighter than the land turns white.
const FLAT_FIRE := 0.35
const MAX_LIGHTS := 8
## What stands in the light gets no brighter than this, however strong that is, so that it keeps its colour.
const MOST_LIT := 3.0
const FIRE_LIGHT := Color(1.0, 0.45, 0.14)
## How far past the field the sky and the dirt are drawn, as the picture shakes.
const MARGIN := 30.0
## How far the land and the sky go on beside the field and over it, for a window of another shape: enough for 32:9 and 4:3.
const BESIDES := 700.0
const OVER := 400.0
## The emblem of each team, in the order of Board.TEAMS.
const EMBLEMS: Array[Texture2D] = [preload("res://teams/vanguard.svg"), preload("res://teams/aegis.svg")]
const ExplosionScript := preload("res://explosion.gd")
## The colours of the players, as in client/colors.ts.
const COLORS: Array[Color] = [
	Color("e6194b"), Color("3cb44b"), Color("ffe119"), Color("4363d8"), Color("f58231"),
	Color("b45cf0"), Color("42d4f4"), Color("f032e6"), Color("bfef45"), Color("fabed4")
]
## Of each sky: its colours from the top down, the light of the sun and of everything else, and how high the sun is.
const SKIES := {
	"sunset": {"top": "1c1f52", "middle": "7a3f78", "low": "f0793a", "sun": "ff9a4a", "ambient": "8a78a8", "height": 0.70, "clouds": 0.72, "stars": 0.25},
	"plain": {"top": "2463b0", "middle": "6fa8dc", "low": "cfe2ee", "sun": "fff0d0", "ambient": "9fb8d8", "height": 0.16, "clouds": 0.62, "stars": 0.0},
	"shaded": {"top": "20385c", "middle": "557a9c", "low": "b9c4c4", "sun": "ffe2b0", "ambient": "a8b8cc", "height": 0.3, "clouds": 0.8, "stars": 0.0},
	"stars": {"top": "03050f", "middle": "0b1430", "low": "26345c", "sun": "b8c8f0", "ambient": "7484b8", "height": 0.2, "clouds": 0.42, "stars": 1.0},
	"storm": {"top": "0d1118", "middle": "2a323e", "low": "56606a", "sun": "8fa0b4", "ambient": "8492a4", "height": 0.3, "clouds": 1.05, "stars": 0.0},
	"cavern": {"top": "0a0706", "middle": "1c1210", "low": "4a2616", "sun": "ff8a40", "ambient": "8c7468", "height": 0.8, "clouds": 0.0, "stars": 0.0},
	"black": {"top": "000000", "middle": "010103", "low": "04050a", "sun": "90a0c8", "ambient": "7078a0", "height": 0.25, "clouds": 0.0, "stars": 0.0}
}
## How many steps are taken through the nearest clouds in each quality of the settings. With fewer than ten a pattern is seen
## in their edges, and little is saved.
const CLOUD_STEPS := {"high": 16, "medium": 12, "low": 10}
const GROUNDS := {
	"earth": ["a8744c", "6a4430"], "sand": ["e6b47c", "8a5434"], "grass": ["9c7a50", "5c4430"],
	"limestone": ["d8c8a0", "80684c"], "moss": ["8c7a58", "544636"], "meadow": ["b08a5c", "6e5238"],
	"snow": ["eef2f8", "8296b4"], "rock": ["9a9690", "46444a"], "ice": ["cfe6f4", "5f86ac"]
}

## The body of each type of tank: how high it starts and ends, how wide its top is against its bottom, how wide its turret
## is against it, and how high the turret is. What it stands on is drawn in _draw_wheels.
## Around a tank. In linear light this hides as much of a bright sky as 55 % does in a browser, see Look.cover.
const OUTLINE := Color(0.02, 0.02, 0.03, 0.83)
const TYPES := {
	"tank": [4.8, 8.4, 0.72, 0.46, 4.6], "heavy": [4.8, 9.4, 0.84, 0.5, 5.4], "car": [4.4, 9.0, 0.6, 0.34, 3.6],
	"halftrack": [4.6, 8.6, 0.8, 0.36, 3.8], "hover": [3.4, 7.8, 0.55, 0.42, 4.2], "bunker": [3.0, 5.0, 0.95, 0.85, 7.4],
	"triple": [4.8, 8.4, 0.76, 0.56, 4.4]
}

@export var dirt_shader: Shader

var size := Vector2(1280, 720)
var terrain: Terrain
var tanks: Array = []
var names := {}
var types := {}
## The team of each player, or -1 in a game without teams.
var teams := {}
var ground_color := Color.WHITE
## How long the dirt has been falling, in seconds, or less than nothing when none is.
var falling_for := -1.0
## By the id of the player: how high its tank is shown and how fast it falls, and its shield.
var falls := {}
var shields := {}
## By the id of the shot: where it was, where it is and where it has been.
var shots := {}
var shots_age := 0.0
var trails: Array[Dictionary] = []
var bomb_icon := "big"
var burns := {}
var shake := 0.0
var sun := Vector2(600, 520)
var palette: Dictionary = SKIES.sunset
var noise := _noise(FastNoiseLite.TYPE_SIMPLEX_SMOOTH, 512, 0.012)
var cells := _noise(FastNoiseLite.TYPE_CELLULAR, 512, 0.03)
var volume := ImageTexture3D.new()
var sky := Polygon2D.new()
var dirt := Polygon2D.new()
var blasts := Node2D.new()
var dust := Dust.new()
var air := Polygon2D.new()
var lens := ColorRect.new()
## What is drawn over the tones of the land, which would make bright colours pale: the names, by which the players are
## told apart, and in the flat field the flames.
var labels := Node2D.new()
var toned: Array[Node2D] = []
## The strongest lights of this moment: where each is, how far it reaches and how strong it is, and its colour.
var lit_by: Array[Dictionary] = []
## Whether the sun of this round shines past the hills, and which quality of the settings this field is shown in.
var sunny := false
var quality := ""
var traces := Traces.new()
var beams := Beams.new()
var weather := Weather.new()
var marks := Marks.new()
var sounds := Sounds.new()
var projectiles := Projectiles.new()
var trees := Trees.new()
var wrecks := Wrecks.new()
var fires := Fires.new()
var soil := Soil.new()
var shielding := Shields.new()


func _ready() -> void:
	_mix()
	dirt.material.set_shader_parameter("cells", cells)
	for each in [sky, dirt, traces, trees]:
		each.show_behind_parent = true
		add_child(each)
	marks.field = self
	projectiles.field = self
	dust.field = self
	_add_land()
	for each in [dust, projectiles, blasts, air, beams, weather, marks, sounds]:
		add_child(each)
	fires.back.material.set_shader_parameter("tone", FLAT_FIRE)
	fires.remove_child(fires.front)
	toned.append(fires.front)
	_add_lens()
	labels.draw.connect(_draw_names)

	# What is brighter than white glows
	var world := WorldEnvironment.new()
	var environment := Environment.new()
	environment.background_mode = Environment.BG_CANVAS
	environment.tonemap_mode = Environment.TONE_MAPPER_ACES
	environment.tonemap_white = 5.0
	environment.tonemap_exposure = 1.15
	environment.glow_enabled = true
	environment.glow_intensity = 0.55
	environment.glow_bloom = 0.02
	environment.glow_hdr_threshold = 1.3
	environment.glow_blend_mode = Environment.GLOW_BLEND_MODE_ADDITIVE
	for level in [1, 3, 5]:
		environment.set_glow_level(level, 1.0)
	world.environment = environment
	add_child(world)
	_warm_up()


## What grows on the land and what is left of the tanks. The smoke and the flames behind the wrecks are behind the tanks.
func _add_land() -> void:
	for each in [trees, wrecks, fires]:
		each.field = self
	add_child(wrecks)
	add_child(fires)
	for each in [fires.soot, fires.back]:
		fires.remove_child(each)
		each.show_behind_parent = true
		add_child(each)


## What both this and the field with depth are painted with.
func _mix() -> void:
	# The block of round lumps on lumps that the fire of the web game is made of: its layers are above each other
	var layers: Array[Image] = []
	var billows: Image = load("res://billows.png").get_image()
	billows.convert(Image.FORMAT_L8)
	for i in billows.get_width():
		layers.append(billows.get_region(Rect2i(0, i * billows.get_width(), billows.get_width(), billows.get_width())))
	volume.create(Image.FORMAT_L8, billows.get_width(), billows.get_width(), billows.get_width(), false, layers)

	for each in [[sky, load("res://shaders/sky.gdshader")], [dirt, dirt_shader], [air, load("res://shaders/air.gdshader")]]:
		each[0].material = _paint(each[1])


func _add_lens() -> void:
	var over := CanvasLayer.new()
	lens.material = ShaderMaterial.new()
	lens.material.shader = load("res://shaders/lens.gdshader")
	lens.set_anchors_preset(Control.PRESET_FULL_RECT)
	# The mouse goes through it, to the field
	lens.mouse_filter = Control.MOUSE_FILTER_IGNORE
	toned.append(labels)
	for each in toned:
		over.add_child(each)
	over.add_child(lens)
	add_child(over)
	# What is in a layer does not hear that the field is not shown
	visibility_changed.connect(func():
		for each in toned:
			each.visible = is_visible_in_tree())


## Goes on with a round that is on its way: from how it began, and what has changed in its dirt since. It is quiet.
func restore(field: Dictionary, changes: Array, now: Array) -> void:
	start(field)
	for each in changes:
		terrain.apply(each)
	terrain.falling.clear()
	tanks = now
	soil.change(terrain)
	trees.settle(terrain)
	wrecks.moved()
	_upload()


## Where its corner is in a window of another shape than its own: in the middle, and as low as it goes, so that the bar is
## over the sky that is more than the field.
func corner() -> Vector2:
	var room := get_viewport_rect().size - size * scale
	return Vector2(room.x / 2.0, room.y)


## What the window shows, in pixels of the field: the whole field and what is beside it or over it.
func seen() -> Rect2:
	return Rect2(-corner() / scale, get_viewport_rect().size / scale)


func start(field: Dictionary) -> void:
	size = Vector2(field.width, field.height)
	scale = Vector2.ONE * 1280.0 / size.x
	var scenery: Dictionary = field.get("scenery", {})
	var kind: String = scenery.get("sky", "plain")
	terrain = Terrain.from_json(field.terrain, field.get("burnt", []), int(field.height), kind == "cavern")
	tanks = field.tanks
	for each in [falls, shots, burns]:
		each.clear()
	for each in [trails, beams, marks.bubbles]:
		each.clear()
	traces.start(field)
	shielding.start()
	projectiles.clear()
	sounds.start(size)
	marks.walls = field.get("walls", "none")
	bomb_icon = field.get("bombIcon", "big")
	for each in blasts.get_children():
		each.queue_free()
	palette = SKIES.get(kind, SKIES.plain)
	# The sun is somewhere between the sides, the same on every screen
	sun = size * Vector2(0.2 + 0.6 * fposmod(scenery.get("seed", 0) * 0.618034, 1.0), palette.height)
	# A scanned mountain is of its own kind of ground
	var ground: Array = ground_of(scenery)
	var box := Rect2(Vector2.ZERO, size).grow_individual(BESIDES, OVER, BESIDES, MARGIN)
	var corners := PackedVector2Array([box.position, Vector2(box.end.x, box.position.y), box.end, Vector2(box.position.x, box.end.y)])
	for each in [sky, dirt, air]:
		each.polygon = corners
		each.material.set_shader_parameter("size", size)
		each.material.set_shader_parameter("sun", sun)
		each.material.set_shader_parameter("sun_color", Color(palette.sun))
	for each in ["top", "middle", "low"]:
		sky.material.set_shader_parameter(each, Color(palette[each]))
	for each in ["clouds", "stars"]:
		sky.material.set_shader_parameter(each, palette[each])
	weather.start(scenery, corners)
	weather.high = size.y
	# A rainbow is opposite the sun, which is then behind the one who looks
	sunny = not kind in ["storm", "cavern", "black"] and weather.showers.is_empty()
	sky.material.set_shader_parameter("sun_size", 26.0 if sunny else 0.0)
	sky.material.set_shader_parameter("sun_glow", 1.0 if weather.showers.is_empty() else 0.0)
	_tell_shower()
	blow(field.wind)
	ground_color = Color(ground[0])
	dust.start(ground, palette, sun, volume)
	falling_for = -1.0
	projectiles.material.set_shader_parameter("sun", sun)
	projectiles.material.set_shader_parameter("sun_color", Color(palette.sun))
	projectiles.material.set_shader_parameter("ambient", Color(palette.ambient))
	dirt.material.set_shader_parameter("ambient", Color(palette.ambient))
	dirt.material.set_shader_parameter("light", Color(ground[0]))
	dirt.material.set_shader_parameter("dark", Color(ground[1]))
	_tell_rays()
	soil.start(terrain, scenery, _soiled())
	trees.start(scenery, terrain, tanks)
	wrecks.start(int(scenery.get("seed", 0)))
	fires.clear()
	fires.start(palette, sun)
	for each in _skies():
		Land.tell_aurora(each, scenery)
	_upload()


## Of each sky with a rain cloud: its lit and its shaded side, and the veil of its rain.
const SHOWERS := {"plain": ["d2d4e2", "4c5272", "7c86a8"], "shaded": ["d4d8e8", "5c6280", "8a92ae"], "sunset": ["ecaa96", "543860", "86607e"]}


## Tells the sky what the rain cloud of the round is like now. What does not change in a round is told as it begins.
func _tell_shower() -> void:
	var now: Dictionary = weather.shower
	for each in _skies():
		each.set_shader_parameter("shower", Vector3(now.get("cloud", 0.0), now.get("rain", 0.0), now.get("bow", 0.0)))
		if weather.showers.is_empty():
			continue
		if now.is_empty():
			var kind: String = weather.showers.sky
			var seed := int(weather.showers.seed)
			for i in 3:
				each.set_shader_parameter(["shower_lit", "shower_shade", "shower_veil"][i], Color(SHOWERS[kind][i]))
			each.set_shader_parameter("bow_strip", Rain.strip(kind))
			each.set_shader_parameter("bow_place", Rain.place(seed, kind, size))
			continue
		each.set_shader_parameter("shower_x", fposmod(now.x * size.x + weather.blown, size.x))
		each.set_shader_parameter("shower_shape", float(now.shape % 1000))
		each.set_shader_parameter("shower_lean", clampf(weather.wind * 0.0025, -0.35, 0.35))


## The two colours of the ground: of a scanned mountain by its kind, and else of the land of the web game.
static func ground_of(scenery: Dictionary) -> Array:
	if scenery.has("mountain"):
		return GROUNDS.get(scenery.mountain, GROUNDS.earth)
	return GROUNDS[Land.LANDS[Land.dirt_of(scenery)]]


## What the dirt is painted with.
func _soiled() -> Array:
	return [dirt.material]


## What the sky is painted with.
func _skies() -> Array:
	return [sky.material]


func blow(wind: float) -> void:
	sky.material.set_shader_parameter("wind", wind)
	weather.blow(wind)


## A parachute that opened takes its tank down at a steady speed, in twice the time of a fall (fallSeconds).
func change(changes: Array, now: Array, parachutes: Array) -> void:
	var before := tanks
	tanks = now
	if terrain == null:
		return
	for tank in tanks:
		var fall: Dictionary = falls.get(int(tank.id), {})
		if parachutes.has(tank.id) and not fall.is_empty() and tank.y > fall.y:
			fall.parachute = (tank.y - fall.y) / (2.0 * sqrt(2.0 * (tank.y - fall.y) / FALL_GRAVITY))
	terrain.falling.clear()
	for each in changes:
		terrain.apply(each)
	dust.change(changes, terrain.falling)
	soil.change(terrain)
	wrecks.moved()
	sounds.change(before, tanks, terrain.falling.size(), parachutes, types)
	if changes.is_empty():
		return
	falling_for = -1.0 if terrain.falling.is_empty() else 0.0
	_upload()


## What the rules tell of a round that is on, but its beginning (docs/PROTOCOL.md).
func hear(message: Dictionary) -> void:
	match message.type:
		"terrain":
			change(message.changes, message.tanks, message.get("parachutes", []))
		"aim":
			aim(int(message.id), message.angle)
		"shots":
			show_shots(message.shots)
		"explode":
			explode(Vector2(message.x, message.y), message.radius, message.weapon, int(message.get("part", -1)))
		"beam":
			beam(Vector2(message.x1, message.y1), Vector2(message.x2, message.y2), message.weapon)
		"burn":
			burn(int(message.id), int(message.x), message.depths, message.weapon)
		"say":
			say(int(message.id), message.text)


func aim(id: int, angle: float) -> void:
	for tank in tanks:
		if int(tank.id) == id:
			tank.angle = angle


## Which point of the field is at a place of the window.
func point_at(place: Vector2) -> Vector2:
	return get_global_transform_with_canvas().affine_inverse() * place


func show_shots(told: Array) -> void:
	var next := {}
	for shot in told:
		var at := Vector2(shot.x, shot.y)
		var part := int(shot.get("part", -1))
		# A bomb that was thrown comes from there
		var start := traces.thrown_from if part >= 0 and traces.thrown_from != Vector2.INF else at
		var was: Dictionary = shots.get(shot.id, {"to": start})
		next[shot.id] = {"from": was.to, "to": at, "landed": shot.has("landed"), "weapon": shot.weapon, "part": part,
			"owner": int(shot.owner)}
		# What goes through a wall comes in from the other side: it is not drawn across the field
		if at.distance_to(was.to) > size.x * 0.6:
			next[shot.id].from = at
	projectiles.follow(next, shots)
	shots = next
	shots_age = 0.0
	sounds.tell_shots(told, tanks, traces.thrown_from)
	shielding.tell_shots(told, tanks)
	traces.follow(told, sounds.weapons)


func explode(at: Vector2, radius: float, weapon: String, part: int) -> void:
	shake = maxf(shake, radius / 13.0)
	# A Funky Bomb goes off, throws its bombs, and goes off once more, larger, at the same place
	var last := false
	if part < 0 and sounds.weapons.get(weapon, {}).get("kind") == "funky":
		last = traces.thrown_from.is_equal_approx(at)
		traces.thrown_from = Vector2.INF if last else at
	var kind: String = sounds.weapons.get(weapon, {}).get("kind", "blast")
	trees.explode(at, radius, weapon, kind)
	if part < 0:
		wrecks.hear(at, kind in Trees.BREAKS and radius >= Wrecks.BALL)
	dust.explode(at, radius, weapon, kind, last)
	if weapon == "plasma-blast":
		dust.plasma(at, radius, volume, tanks)
	# A sandhog goes into the ground with no fire: that comes with its charges
	if not kind in ExplosionScript.NO_BALL and not (kind == "sandhog" and radius <= 4.0):
		_blast(at, radius, weapon, part, last)
	if part >= 0:
		traces.finish(at)
	elif last:
		traces.drop_thrown()
	traces.erase(at, radius, part >= 0)
	sounds.explode(at, radius, weapon, last, tanks)
	shielding.explode(at, radius, tanks)


func _blast(at: Vector2, radius: float, weapon: String, part: int, last: bool) -> void:
	var blast := ExplosionScript.new()
	blast.setup(at, radius, weapon, part, last, ground_color, volume, palette, sun)
	blasts.add_child(blast)


func beam(from: Vector2, to: Vector2, weapon: String) -> void:
	beams.add(from, to, weapon)
	if weapon == "lightning":
		trees.strike(to.x)
	elif weapon == "death-beam":
		wrecks.hear(from, false)
	sounds.beam(from, to, weapon, tanks)


func say(id: int, text: String) -> void:
	marks.say(id, text)
	for tank in tanks:
		if int(tank.id) == id:
			sounds.say(tank.x)


## Whether nothing is seen to happen any more.
func is_quiet() -> bool:
	return shots.is_empty() and burns.values().all(func(each): return not each.burns()) and beams.beams.is_empty() and falling_for < 0.0 \
		and blasts.get_children().all(func(blast): return blast.age > blast.life * 0.5)


func burn(id: int, x: int, depths: Array, weapon: String) -> void:
	sounds.burn(id, x, weapon)
	trees.burn(x, depths)
	wrecks.hear_burn(x, depths.size())
	if not burns.has(id):
		burns[id] = Napalm.new()
		burns[id].id = id
	burns[id].tell(x, depths)


func _process(delta: float) -> void:
	shots_age += delta
	for each in trails + burns.values():
		each.age += delta
	trails = trails.filter(func(each): return each.age < TRAIL_TIME)
	for id in burns.keys():
		if burns[id].is_out():
			burns.erase(id)
	for id in shots:
		var each: Dictionary = shots[id]
		var shape := projectiles.shape_of(id, each)
		if not each.landed and bomb_icon == "big" and shape.has("flame"):
			# The smoke of the engine, from where its flame ends
			var behind: float = (shape.flame.x - shape.flame.length * 0.8) * Projectiles.SIZE
			trails.append({"at": shot_at(each) + Vector2.from_angle(projectiles.heading(id)) * behind, "age": TRAIL_TIME * 0.25})
	for tank in tanks:
		_let_fall(tank, delta)
	shielding.follow(delta, tanks)
	_let_dirt_fall(delta)
	_let_burn(delta)
	if quality != Settings.level():
		_look_as(Settings.level())
	shake = maxf(0.0, shake - delta * (4.0 + shake * 2.5))
	position = corner() + Vector2(randf_range(-1, 1), randf_range(-1, 1)) * minf(shake, MARGIN * 0.6)
	_light()
	if not weather.shower.is_empty():
		_tell_shower()
	for each in toned:
		each.transform = get_global_transform()
	labels.queue_redraw()
	queue_redraw()


func shot_at(shot: Dictionary) -> Vector2:
	return shot.from.lerp(shot.to, minf(1.0, shots_age / SHOTS_INTERVAL))


## The quality of the settings has changed. The flat field has only the rays of the sun to leave out.
func _look_as(now: String) -> void:
	quality = now
	sky.material.set_shader_parameter("cloud_steps", CLOUD_STEPS[quality])
	_tell_rays()


func _tell_rays() -> void:
	lens.material.set_shader_parameter("rays", 0.55 if sunny and quality != "low" else 0.0)


## What burns and what lies on the land goes on.
func _let_burn(delta: float) -> void:
	if terrain == null:
		return
	trees.follow(delta, terrain, tanks, falling_for >= 0.0)
	wrecks.follow(delta)
	fires.clear()
	wrecks.tell_fires(fires)
	for each in burns.values():
		each.tell_fires(fires, terrain)
	if Settings.values.trees:
		trees.tell_fires(fires)
	fires.redraw()
	soil.process(delta, weather, shots.values().any(func(shot): return shot.landed and sounds.weapons.get(shot.weapon, {}).get("kind") == "liquid"))
	if weather.kind == "snow":
		for each in _skies():
			each.set_shader_parameter("clouds", lerpf(palette.clouds, maxf(palette.clouds, 1.15), weather.cover))


## The server tells where a tank ends up: it is shown falling there.
func _let_fall(tank: Dictionary, delta: float) -> void:
	var fall: Dictionary = falls.get_or_add(int(tank.id), {"x": tank.x, "y": tank.y, "speed": 0.0})
	fall.x = move_toward(fall.x, tank.x, SLIDE_SPEED * delta)
	if fall.y >= tank.y:
		falls[int(tank.id)] = {"x": fall.x, "y": tank.y, "speed": 0.0}
		return
	fall.speed = fall.get("parachute", fall.speed + FALL_GRAVITY * delta)
	fall.y = minf(tank.y, fall.y + fall.speed * delta)


## The server tells how the dirt lies when it has fallen: until then it is shown on its way.
func _let_dirt_fall(delta: float) -> void:
	if falling_for < 0.0:
		return
	falling_for += delta
	var down := int(FALL_GRAVITY / 2.0 * falling_for * falling_for)
	var furthest := 0
	for each in terrain.falling.values():
		furthest = maxi(furthest, each.runs[0].falls)
	if down >= furthest:
		falling_for = -1.0
		terrain.falling.clear()
		shake = maxf(shake, minf(4.0, furthest / 30.0))
	_upload()


## Draws one of each thing that comes only later in a round, a pixel large in the corner: the graphics chip makes its
## programs then, and not in the middle of the first explosion.
func _warm_up() -> void:
	for weapon in ["missile", "riot-bomb"]:
		var blast := ExplosionScript.new()
		blast.setup(Vector2.ONE, 40.0, weapon, -1, false, ground_color, volume, palette, sun)
		blast.scale = Vector2.ONE * 0.004
		add_child(blast)


## Tells the shaders where there is fire, the brightest first, and where the waves of pressure are.
func _light() -> void:
	var lights: Array[Dictionary] = []
	var waves: Array[Vector4] = []
	var flash := 0.0
	var shown := seen()
	for blast in blasts.get_children():
		lights.append({"at": Vector4(blast.position.x, blast.position.y, blast.reach(), blast.brightness()), "color": blast.color()})
		flash = maxf(flash, blast.flash())
		if blast.wave().w > 0.0 and waves.size() < 4:
			var wave: Vector4 = blast.wave()
			waves.append(Vector4(wave.x - shown.position.x, wave.y - shown.position.y, wave.z, wave.w * shown.size.y) / shown.size.y)
	for each in burns.values().filter(func(pool): return pool.strong() > 0.0):
		var deepest: int = each.depths.find(each.depths.max())
		var x := clampi(each.x + deepest, 0, terrain.columns.size() - 1)
		var strong: float = 2.6 * each.strong() * randf_range(0.85, 1.0)
		lights.append({"at": Vector4(x, terrain._ground_at(x) - 14, 360, strong), "color": FIRE_LIGHT})
	for id in shots:
		var each: Dictionary = shots[id]
		var shape := projectiles.shape_of(id, each)
		if each.landed or not (shape.has("flame") or shape.has("light")):
			continue
		var at := shot_at(each)
		var hue: Color = Color8(int(shape.light.color[0]), int(shape.light.color[1]), int(shape.light.color[2])) if shape.has("light") else FIRE_LIGHT
		lights.append({"at": Vector4(at.x, at.y, 130, 0.45), "color": hue})
	lights.append_array(beams.lights())
	lights.append_array(dust.lights())
	lights.append_array(fires.lights())
	lights.sort_custom(func(a, b): return a.at.w * a.at.z > b.at.w * b.at.z)
	lit_by = lights.slice(0, MAX_LIGHTS)
	var count := lit_by.size()
	var places := PackedVector4Array()
	var colors := PackedVector3Array()
	for each in lit_by:
		var color: Color = each.color.srgb_to_linear()
		places.append(each.at)
		colors.append(Vector3(color.r, color.g, color.b))
	places.resize(MAX_LIGHTS)
	colors.resize(MAX_LIGHTS)
	for each in [dirt, air, projectiles]:
		each.material.set_shader_parameter("lights", places)
		each.material.set_shader_parameter("light_colors", colors)
		each.material.set_shader_parameter("light_count", count)
	sky.material.set_shader_parameter("flash", maxf(flash, maxf(beams.flash(), weather.glow)))
	var wave_count := waves.size()
	waves.resize(4)
	lens.material.set_shader_parameter("sun", (sun - shown.position) / shown.size)
	lens.material.set_shader_parameter("aspect", shown.size.aspect())
	lens.material.set_shader_parameter("waves", waves)
	lens.material.set_shader_parameter("wave_count", wave_count)


## The light that comes to a point of the field from the fires, the beams and the shots, in their colours.
func light_at(at: Vector2) -> Color:
	var light := Color(0, 0, 0, 0)
	for each in lit_by:
		light += each.color * each.at.w * pow(maxf(0.0, 1.0 - at.distance_to(Vector2(each.at.x, each.at.y)) / each.at.z), 2.0)
	light.a = 0.0
	return light


## The same on what stands there.
func shine_at(at: Vector2) -> Color:
	var light := light_at(at)
	return light / (1.0 + maxf(light.r, maxf(light.g, light.b)) / MOST_LIT)


func _draw() -> void:
	if terrain == null:
		return
	for each in trails:
		var old: float = each.age / TRAIL_TIME
		draw_circle(each.at + Vector2(0, -5.0 * old), 0.8 + 3.0 * old, Color(0.75, 0.68, 0.66, 0.13 * (1.0 - old)), true, -1.0, true)
	for tank in tanks:
		_draw_tank(tank)
	projectiles.draw_fire(self)


## The light on what stands on the field, never so dark that the players are not told apart.
func _lit() -> Color:
	return Color(palette.ambient).lerp(Color(palette.sun), 0.35).lightened(0.6)


## Where a tank is shown: it may be on its way to where the server says it is.
func shown_at(tank: Dictionary) -> Vector2:
	var fall: Dictionary = falls.get(int(tank.id), tank)
	return Vector2(fall.x, fall.y)


func _draw_tank(tank: Dictionary) -> void:
	var id := int(tank.id)
	var type: String = types.get(id, "tank")
	var foot := shown_at(tank)
	# It stands as it was until it blows up
	var whole := not wrecks.is_wreck(id)
	var lit := _lit()
	var light := Color(lit.r * 1.25, lit.g * 1.25, lit.b * 1.25) + shine_at(foot)
	if not whole:
		wrecks.draw_wreck(tank, type, foot, light)
		_show_shield(id, foot, tank)
		return
	var color := COLORS[id % COLORS.size()]
	var half: float = tank.get("width", TANK_WIDTH) / 2.0
	var side := signf(sun.x - foot.x)
	var rim := Color(palette.sun) * 1.7
	# The parts of each type: how high the body starts and ends, how wide its top is, and the turret
	var body: Array = TYPES.get(type, TYPES.tank)
	var turret := foot + Vector2(0, -body[1] - body[4] * 0.35)

	if whole:
		# A dark edge all around it, against bright dirt and a bright sky
		var around := PackedVector2Array([foot + Vector2(half + 1.2, 0.6), foot + Vector2(-half - 1.2, 0.6),
			foot + Vector2(-half - 1.2, -body[0] - 0.8), foot + Vector2(-half * body[2] - 0.6, -body[1] - 1.1)])
		for i in 13:
			around.append(foot + Vector2(0, -body[1] - 0.2) + Vector2.from_angle(PI + PI * i / 12.0) * Vector2(half * body[3] + 1.2, body[4] + 1.2))
		around.append_array([foot + Vector2(half * body[2] + 0.6, -body[1] - 1.1), foot + Vector2(half + 1.2, -body[0] - 0.8)])
		draw_colored_polygon(around, OUTLINE)
		for turn in ([-9.0, 0.0, 9.0] if type == "triple" else [0.0]):
			_draw_gun(turret, tank.angle + turn, 2.3 if type == "heavy" else 1.7, color, light)
	_draw_wheels(type, foot, half, light)

	# The hull and the turret, lighter at the top
	_shape([foot + Vector2(-half, -body[0]), foot + Vector2(-half * body[2], -body[1]), foot + Vector2(half * body[2], -body[1]), foot + Vector2(half, -body[0])],
		[color.darkened(0.4), color.lightened(0.12), color.lightened(0.12), color.darkened(0.4)], light)
	var dome: Array[Vector2] = []
	var shades: Array[Color] = []
	for i in 13:
		var way := Vector2.from_angle(PI + PI * i / 12.0)
		dome.append(foot + Vector2(0, -body[1] + 0.2) + way * Vector2(half * body[3], body[4]))
		shades.append(color.darkened(0.25).lerp(color.lightened(0.35), clampf(-way.y * 0.7 + way.x * side * 0.4, 0.0, 1.0)))
	_shape(dome, shades, light)
	# The sun on the edge that is towards it
	draw_polyline(PackedVector2Array(dome.slice(6, 12) if side > 0 else dome.slice(1, 7)), rim, 0.9, true)
	draw_line(foot + Vector2(half * body[2] * side, -body[1]), foot + Vector2(half * side, -body[0]), rim, 0.9, true)

	_show_shield(id, foot, tank)
	if falls.has(id) and falls[id].has("parachute"):
		_draw_parachute(foot + Vector2(0, -TANK_HEIGHT), COLORS[id % COLORS.size()], light)


## A canopy of six gores, every other in the colour of the player, 34 by 20 pixels as in the web game.
func _draw_parachute(at: Vector2, color: Color, light: Color) -> void:
	var sway := sin(Time.get_ticks_msec() / 260.0) * 1.6
	var hem := func(t: float) -> Vector2: return at + Vector2(lerpf(-17, 17, t) + sway, -12.0 + 1.4 * sin(t * PI))
	for i in 7:
		draw_line(at + Vector2(signf(i - 3) * 5.0, 0), hem.call(i / 6.0), Color(0.9, 0.9, 0.92, 0.7) * light, 0.6, true)
	for i in 6:
		var gore := PackedVector2Array()
		for step in 5:
			var t := (i + step / 4.0) / 6.0
			gore.append(at + Vector2(-cos(t * PI) * 17.0 + sway, -12.0 - sin(t * PI) * 9.0))
		for step in range(4, -1, -1):
			var t := (i + step / 4.0) / 6.0
			gore.append(at + Vector2(-cos(t * PI) * 17.0 + sway, -11.6 + 1.6 * sin(t * PI) - 1.2 * sin(step / 4.0 * PI)))
		var cloth := (color if i % 2 == 0 else Color(0.95, 0.95, 0.93)).darkened(0.05 * absf(i - 2.0))
		draw_colored_polygon(gore, cloth * light)


func _draw_gun(from: Vector2, angle: float, thick: float, color: Color, light: Color) -> void:
	var way := Vector2.from_angle(-deg_to_rad(angle))
	var out := way.orthogonal()
	draw_line(from, from + way * (TURRET_LENGTH + 1.2), OUTLINE, thick * 2.0 + 2.2, true)
	_shape([from - out * thick, from + out * thick, from + way * TURRET_LENGTH + out * thick * 0.7, from + way * TURRET_LENGTH - out * thick * 0.7],
		[color.darkened(0.35), color, color.lightened(0.3), color.darkened(0.25)], light)
	draw_line(from + way * (TURRET_LENGTH - 3.0), from + way * (TURRET_LENGTH + 0.5), Color(0.2, 0.2, 0.22) * light, thick * 2.1, true)


## What a type stands on: tracks, wheels, both, a cushion of air or a foot of concrete.
func _draw_wheels(type: String, foot: Vector2, half: float, light: Color) -> void:
	var steel := Color(0.17, 0.17, 0.19) * light
	var hub := Color(0.45, 0.45, 0.48) * light
	match type:
		"bunker":
			draw_rect(Rect2(foot + Vector2(-half - 1.5, -3.2), Vector2(half * 2 + 3, 3.2)), Color(0.5, 0.48, 0.45) * light)
		"hover":
			_draw_track(foot, -half, half, 2.0, Color(0.1, 0.1, 0.12) * light)
			for i in 6:
				var x := lerpf(-half + 3, half - 3, i / 5.0)
				draw_line(foot + Vector2(x, 0), foot + Vector2(x * 1.08, 2.0 + randf() * 1.4), Color(0.7, 1.9, 3.0, 0.7), 1.6, true)
		"car":
			for x in [-half + 4.2, -half * 0.28, half * 0.28, half - 4.2]:
				draw_circle(foot + Vector2(x, -3.3), 3.3, steel, true, -1.0, true)
				draw_circle(foot + Vector2(x, -3.3), 1.5, hub, true, -1.0, true)
		"halftrack":
			_draw_track(foot, -half, half * 0.3, 2.6, steel)
			for i in 3:
				draw_circle(foot + Vector2(lerpf(-half + 3.0, half * 0.3 - 3.0, i / 2.0), -2.6), 1.6, hub, true, -1.0, true)
			draw_circle(foot + Vector2(half - 4.0, -3.4), 3.4, steel, true, -1.0, true)
			draw_circle(foot + Vector2(half - 4.0, -3.4), 1.5, hub, true, -1.0, true)
		_:
			var count := 7 if type == "heavy" else 5
			_draw_track(foot, -half, half, 2.7, steel)
			for i in count:
				draw_circle(foot + Vector2(lerpf(-half + 3.2, half - 3.2, i / (count - 1.0)), -2.7), 1.7, hub, true, -1.0, true)


func _draw_track(foot: Vector2, from: float, to: float, r: float, color: Color) -> void:
	var outline := PackedVector2Array()
	for i in 7:
		outline.append(foot + Vector2(from + r, -r) + Vector2.from_angle(PI / 2 + PI * i / 6.0) * r)
	for i in 7:
		outline.append(foot + Vector2(to - r, -r) + Vector2.from_angle(-PI / 2 + PI * i / 6.0) * r)
	draw_colored_polygon(outline, color)


## A shape whose corners have colours of their own, in a light.
func _shape(corners: Array[Vector2], colors: Array[Color], light: Color) -> void:
	var shades := PackedColorArray()
	for color in colors:
		shades.append(Color(color.r * light.r, color.g * light.g, color.b * light.b))
	draw_polygon(PackedVector2Array(corners), shades)


## The name and the energy of each tank that is left, over its parachute when it has one. They are not told as long as a
## ball of fire is in front of them.
func _draw_names() -> void:
	if terrain == null:
		return
	for tank in tanks:
		var id := int(tank.id)
		if tank.energy > 0 and not _in_fire(shown_at(tank)):
			_draw_label(labels, shown_at(tank) + Vector2(0, -44 if falls.get(id, {}).has("parachute") else -34), names.get(id, ""), tank.energy, COLORS[id % COLORS.size()], teams.get(id, -1))


## Whether a ball of fire is in front of a place: what is written there would be seen through it.
func _in_fire(at: Vector2) -> bool:
	return blasts.get_children().any(func(blast): return blast.age < blast.life * 0.8 and blast.position.distance_to(at) < blast.radius)


func _draw_label(on: Node2D, at: Vector2, text: String, energy: float, color: Color, team := -1) -> void:
	var font := ThemeDB.fallback_font
	var wide := font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, 13).x
	# On a huge field it is as large on the screen as on a large one
	on.draw_set_transform(at, 0.0, Vector2.ONE * maxf(1.0, 1.0 / scale.x))
	at = Vector2.ZERO
	on.draw_string_outline(font, at + Vector2(-wide / 2, -5), text, HORIZONTAL_ALIGNMENT_LEFT, -1, 13, 5, Color(0, 0, 0, 0.9))
	on.draw_string(font, at + Vector2(-wide / 2, -5), text, HORIZONTAL_ALIGNMENT_LEFT, -1, 13, color.lightened(0.35) * 1.4)
	if team >= 0:
		on.draw_texture_rect(EMBLEMS[team], Rect2(at + Vector2(-wide / 2 - 17, -17), Vector2(14, 14)), false)
	on.draw_rect(Rect2(at + Vector2(-17, 0), Vector2(34, 4)), Color(0, 0, 0, 0.55))
	on.draw_rect(Rect2(at + Vector2(-16, 1), Vector2(32 * energy / 100.0, 2)), Color(0.9, 0.2, 0.15).lerp(Color(0.35, 1.0, 0.5), energy / 100.0))
	on.draw_set_transform(Vector2.ZERO)


func _show_shield(id: int, foot: Vector2, tank: Dictionary) -> void:
	if not shields.has(id):
		var bubble := ColorRect.new()
		bubble.material = _paint(load("res://shaders/shield.gdshader"))
		bubble.size = Vector2.ONE * SHIELD_RADIUS * 2.0 * Shields.ROOM
		bubble.mouse_filter = Control.MOUSE_FILTER_IGNORE
		add_child(bubble)
		shields[id] = bubble
	shields[id].position = foot - shields[id].size / 2
	shields[id].visible = shielding.show_on(shields[id].material, tank)


func _upload() -> void:
	var shown := terrain.columns
	var burnt := terrain.burnt
	if falling_for >= 0.0:
		shown = shown.duplicate()
		burnt = burnt.duplicate()
		var down := int(FALL_GRAVITY / 2.0 * falling_for * falling_for)
		for x in terrain.falling:
			var now := terrain.fallen(x, down)
			shown[x] = now[0]
			burnt[x] = now[1]
	var runs := _texture_of(shown)
	dirt.material.set_shader_parameter("runs", runs)
	air.material.set_shader_parameter("runs", runs)
	dirt.material.set_shader_parameter("marks", _texture_of(burnt))


func _paint(shader: Shader) -> ShaderMaterial:
	var paint := ShaderMaterial.new()
	paint.shader = shader
	paint.set_shader_parameter("noise", noise)
	return paint


static func _noise(type: FastNoiseLite.NoiseType, pixels: int, frequency: float) -> NoiseTexture2D:
	var source := FastNoiseLite.new()
	source.noise_type = type
	source.frequency = frequency
	source.cellular_return_type = FastNoiseLite.RETURN_DISTANCE2_SUB
	if type == FastNoiseLite.TYPE_CELLULAR:
		source.fractal_type = FastNoiseLite.FRACTAL_NONE
	var texture := NoiseTexture2D.new()
	texture.width = pixels
	texture.height = pixels
	texture.seamless = true
	texture.generate_mipmaps = true
	texture.noise = source
	return texture


## The pairs of the columns as a texture: a column of the field is a column of it, and a pair is a pixel.
static func _texture_of(columns: Array[PackedInt32Array]) -> ImageTexture:
	var rows := 1
	for column in columns:
		rows = maxi(rows, column.size() / 2)
	var width := columns.size()
	var values := PackedFloat32Array()
	values.resize(width * rows * 2)
	for x in width:
		var column := columns[x]
		for i in range(0, column.size() - 1, 2):
			var at := i * width + x * 2
			values[at] = column[i]
			values[at + 1] = column[i + 1]
	return ImageTexture.create_from_image(
		Image.create_from_data(width, rows, false, Image.FORMAT_RGF, values.to_byte_array())
	)
