class_name DepthField
extends Field
## The field with depth, for issue 529. It takes the place of the flat field under main.gd: it hears the same messages, keeps
## the same dirt and lets the same things fall, for all of that is Field itself. Only what is seen is made anew, in 3D.
##
## The game stays flat. It is played in a plane, z = 0, and the camera is made so that this plane fills the window
## exactly as the flat field does, whatever the place of the eye: the eye is high and looks straight ahead, and the
## picture is a part of what it sees, to the side of its middle. So the ground is seen from above, and still no angle or
## distance in the plane of play is changed.

const PIXEL := 0.01
const BlastScript := preload("res://depth/blast.gd")
## Where the eye is: to the side of the middle of the field, under its top, and in front of it.
const EYE := Vector3(0, 40, 1500)
const CLOTH_STEP := 2
## How many shadows of shots and smoke there are at most, as in dirt.gdshader, and how dark those are.
const SHADES := 32
const SHOT_SHADE := 0.75
const SMOKE_SHADE := 0.72
const TANK_SHADE := 0.6

## Of each sky: how strong the sun, the light of the sky in front, the light from everywhere and the haze in the air are.
const LIGHTS := {
	"sunset": [2.0, 0.8, 0.45, 0.006], "plain": [2.0, 0.85, 0.5, 0.004], "shaded": [1.7, 0.85, 0.5, 0.005], "stars": [1.6, 0.95, 0.6, 0.004],
	"storm": [1.1, 0.8, 0.55, 0.008], "cavern": [0.0, 1.9, 1.1, 0.002], "black": [1.8, 1.3, 0.9, 0.0]
}

var eye := EYE
## What of the engine is left out, to see what it costs: fog, ssao, smooth, shadows, glow.
var without := PackedStringArray()
var space := Node3D.new()
var camera := Camera3D.new()
var pane := MeshInstance3D.new()
var cloth := MeshInstance3D.new()
var backdrop := MeshInstance3D.new()
var hills := MeshInstance3D.new()
var sunlight := DirectionalLight3D.new()
var filling := DirectionalLight3D.new()
var fires: Array[OmniLight3D] = []
var environment := Environment.new()
var body: Body
## By the id of the player its tank, and by that of the shot its shape.
var models := {}
var bodies := {}
var crater := Vector4.ZERO
## What casts a shadow now: its place and size, how dark it is, and to which side the light comes from.
var shades := PackedVector4Array()
var shade_dark := PackedFloat32Array()
var slant := 0.3
var time := 0.0
## For how many frames more there are lamps too weak to be seen, so that their shadows are ready before the first fire.
var warming := 0


func _ready() -> void:
	for argument in OS.get_cmdline_user_args():
		if argument.begins_with("--eye="):
			var told := argument.trim_prefix("--eye=").split_floats(",")
			if told.size() == 3:
				eye = Vector3(told[0], told[1], told[2])
		elif argument.begins_with("--without="):
			without = argument.trim_prefix("--without=").split(",")
		elif argument.begins_with("--window="):
			# Without a frame, so that it can be as high as the screen
			var told := argument.trim_prefix("--window=").split("x")
			get_window().borderless = true
			get_window().size = Vector2i(int(told[0]), int(told[-1]))
			get_window().position = DisplayServer.screen_get_position()
	# The flat sky, dirt and air are told what they always are, and are never drawn
	_mix()
	blasts.visible = false
	marks.field = self
	projectiles.field = self
	dust.field = self
	projectiles.visible = false
	traces.show_behind_parent = true
	for each in [traces, dust, projectiles, blasts, beams, weather, marks, sounds]:
		add_child(each)
	# The tanks are painted in dull colours, so the names tell whose they are
	name_light = 0.35
	_add_lens()
	_build()
	# What is in 3D does not hear that the field is not shown, and would be drawn behind the menu
	visibility_changed.connect(_show_space)
	_show_space()
	_smooth()


## What it asks of the window: it is asked again each time the field comes back into it.
func _enter_tree() -> void:
	if is_node_ready():
		_show_space()
		_smooth()


func _smooth() -> void:
	if "smooth" in without:
		return
	get_viewport().msaa_3d = Viewport.MSAA_4X
	# The edges of the dirt are found by its shader, where only this smooths them
	get_viewport().screen_space_aa = Viewport.SCREEN_SPACE_AA_SMAA


func _show_space() -> void:
	space.visible = visible
	get_viewport().disable_3d = not visible


func _exit_tree() -> void:
	if body != null:
		body.stop()
	BlastScript.kept.clear()
	get_viewport().disable_3d = false
	get_viewport().msaa_3d = Viewport.MSAA_DISABLED
	get_viewport().screen_space_aa = Viewport.SCREEN_SPACE_AA_DISABLED


func _notification(what: int) -> void:
	if what == NOTIFICATION_PREDELETE:
		for each in [sky, dirt, air]:
			each.free()


func _build() -> void:
	add_child(space)
	space.add_child(camera)
	for each in [[pane, "dirt"], [cloth, "caster"], [backdrop, "sky"], [hills, "hills"]]:
		each[0].material_override = _paint(load("res://depth/%s.gdshader" % each[1]))
		each[0].cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		each[0].extra_cull_margin = 100.0
		space.add_child(each[0])
	pane.material_override.set_shader_parameter("cells", cells)
	cloth.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY
	backdrop.mesh = QuadMesh.new()
	pane.mesh = QuadMesh.new()

	sunlight.shadow_enabled = true
	sunlight.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	sunlight.directional_shadow_max_distance = 30.0
	sunlight.shadow_bias = 0.03
	sunlight.shadow_normal_bias = 1.0
	sunlight.shadow_blur = 1.6
	sunlight.light_angular_distance = 0.8
	filling.light_specular = 0.25
	for each in [sunlight, filling]:
		space.add_child(each)
	for i in MAX_LIGHTS:
		var light := OmniLight3D.new()
		light.visible = false
		light.omni_attenuation = 1.1
		# The strongest one casts shadows
		light.shadow_enabled = i == 0
		light.shadow_bias = 0.06
		light.shadow_blur = 1.5
		light.light_size = 0.12
		space.add_child(light)
		fires.append(light)

	environment.background_mode = Environment.BG_COLOR
	environment.background_color = Color.BLACK
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	environment.sky = Sky.new()
	environment.sky.sky_material = ProceduralSkyMaterial.new()
	environment.sky.radiance_size = Sky.RADIANCE_SIZE_128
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
	environment.ssao_enabled = true
	environment.ssao_radius = 0.35
	environment.ssao_intensity = 2.2
	environment.ssao_light_affect = 0.25
	# The haze between the field and the hills, and around the fires
	environment.volumetric_fog_enabled = true
	environment.volumetric_fog_density = 0.012
	environment.volumetric_fog_length = 32.0
	environment.volumetric_fog_anisotropy = 0.55
	environment.volumetric_fog_ambient_inject = 0.0
	environment.volumetric_fog_sky_affect = 0.0
	var world := WorldEnvironment.new()
	world.environment = environment
	space.add_child(world)
	if "fog" in without:
		environment.volumetric_fog_enabled = false
	if "ssao" in without:
		environment.ssao_enabled = false
	if "glow" in without:
		environment.glow_enabled = false
	if "shadows" in without:
		sunlight.shadow_enabled = false
		fires[0].shadow_enabled = false
	RenderingServer.directional_shadow_atlas_set_size(4096, true)
	RenderingServer.directional_soft_shadow_filter_set_quality(RenderingServer.SHADOW_QUALITY_SOFT_MEDIUM)
	RenderingServer.positional_soft_shadow_filter_set_quality(RenderingServer.SHADOW_QUALITY_SOFT_MEDIUM)


## A place of the field in the world: y goes up there, and z towards the viewer.
func place(at: Vector2, z := 0.0) -> Vector3:
	return Vector3(at.x, size.y - at.y, z) * PIXEL


func _eye() -> Vector3:
	return Vector3(size.x / 2 + eye.x, eye.y, eye.z)


## The camera sees exactly the field in the plane of play, wherever the eye is. When the picture shakes, so does this.
func _frame() -> void:
	var from := _eye()
	var near := 2.0
	var share := near / (from.z * PIXEL)
	var middle := size / 2.0 - position / scale
	camera.position = place(Vector2(from.x, from.y), from.z)
	camera.set_frustum(size.y * PIXEL * share, Vector2(middle.x - from.x, from.y - middle.y) * PIXEL * share, near, 80.0)
	hills.material_override.set_shader_parameter("eye", Vector3(size.x / 2 + eye.x, eye.y, eye.z))


func start(field: Dictionary) -> void:
	if body != null:
		body.stop()
	body = null
	super.start(field)
	body = Body.new(terrain, int(field.get("scenery", {}).get("seed", 0)))
	for each in models.values() + bodies.values():
		each.queue_free()
	models.clear()
	bodies.clear()
	crater = Vector4.ZERO

	var ground: Array = GROUNDS.get(field.get("scenery", {}).get("mountain", field.get("scenery", {}).get("ground", "earth")), GROUNDS.earth)
	pane.mesh.size = (size + Vector2.ONE * MARGIN * 2) * PIXEL
	pane.position = place(size / 2)
	var lights: Array = LIGHTS.get(field.get("scenery", {}).get("sky", "plain"), LIGHTS.plain)
	var far := 34.0 / PIXEL
	var larger := (eye.z + far) / eye.z
	backdrop.mesh.size = size * 1.5 * larger * PIXEL
	var here := Vector2(size.x / 2 + eye.x, eye.y)
	backdrop.position = place(here + (size / 2 - here) * larger, -far)
	if cloth.get_meta("width", 0) != size.x:
		cloth.mesh = _cloth(int(size.x))
		cloth.set_meta("width", size.x)
	if hills.mesh == null:
		hills.mesh = _grid(420, 170)
	hills.material_override.set_shader_parameter("beyond", ImageTexture.create_from_image(body.beyond))
	hills.material_override.set_shader_parameter("nearest", float(-Body.DEEP[-1]))
	hills.material_override.set_shader_parameter("furthest", Body.BEYOND)
	var deep := PackedFloat32Array(Body.DEEP)
	deep.insert(Body.IN_FRONT, 0.0)
	for each in [pane, cloth, backdrop, hills]:
		var paint: ShaderMaterial = each.material_override
		paint.set_shader_parameter("size", size)
		paint.set_shader_parameter("deep", deep)
		paint.set_shader_parameter("plane", Body.IN_FRONT)
		paint.set_shader_parameter("beside", float(Body.BESIDE))
		paint.set_shader_parameter("sun", sun)
		paint.set_shader_parameter("sun_color", Color(palette.sun))
		paint.set_shader_parameter("light", Color(ground[0]))
		paint.set_shader_parameter("dark", Color(ground[1]))
		for color in ["top", "middle", "low"]:
			paint.set_shader_parameter(color, Color(palette[color]))
		for name_of in ["clouds", "stars", "sun_size", "sun_glow"]:
			paint.set_shader_parameter(name_of, sky.material.get_shader_parameter(name_of))

	# The sun is behind the field, to the side of most of it, and higher than it looks so that it reaches the ground
	var side := clampf((sun.x - size.x / 2) / size.x * 1.6, -0.8, 0.8)
	if absf(side) < 0.45:
		side = 0.45 if side >= 0.0 else -0.45
	sunlight.look_at_from_position(Vector3(side, 0.62, -0.62) * 10.0, Vector3.ZERO)
	slant = side * 0.6
	pane.material_override.set_shader_parameter("slant", slant)
	sunlight.light_color = Color(palette.sun)
	sunlight.light_energy = lights[0]
	sunlight.visible = lights[0] > 0.0
	# The sky in front of the field lights what faces the viewer
	filling.look_at_from_position(Vector3(-side * 0.8, 0.7, 1.0) * 10.0, Vector3.ZERO)
	filling.light_color = Color(palette.ambient).lightened(0.25)
	filling.light_energy = lights[1]
	environment.ambient_light_color = Color(palette.ambient)
	environment.ambient_light_energy = lights[2]
	environment.volumetric_fog_density = lights[3]
	var above: ProceduralSkyMaterial = environment.sky.sky_material
	above.sky_top_color = Color(palette.top)
	above.sky_horizon_color = Color(palette.low)
	above.ground_horizon_color = Color(palette.low)
	above.ground_bottom_color = Color(ground[1]).darkened(0.5)
	_upload()
	_show_body()
	_frame()
	_warm()


func _skies() -> Array:
	return [backdrop.material_override]


## A cloth over the slices, see caster.gdshader: its corners are told only by which column and which slice they are.
static func _cloth(width: int) -> ArrayMesh:
	var columns := (width + 2 * Body.BESIDE) / CLOTH_STEP + 1
	return _sheet(columns, Body.DEEP.size() + 3, func(x: int, y: int) -> Vector2: return Vector2(x * CLOTH_STEP - Body.BESIDE + 0.5, y))


static func _grid(wide: int, deep: int) -> ArrayMesh:
	return _sheet(wide, deep, func(x: int, y: int) -> Vector2: return Vector2(x / (wide - 1.0), y / (deep - 1.0)))


static func _sheet(wide: int, high: int, tell: Callable) -> ArrayMesh:
	var points := PackedVector3Array()
	var places := PackedVector2Array()
	var corners := PackedInt32Array()
	for y in high:
		for x in wide:
			points.append(Vector3(x, y, 0) * PIXEL)
			places.append(tell.call(x, y))
			if x > 0 and y > 0:
				var at := y * wide + x
				corners.append_array([at - wide - 1, at - wide, at, at - wide - 1, at, at - 1])
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = points
	arrays[Mesh.ARRAY_TEX_UV] = places
	arrays[Mesh.ARRAY_INDEX] = corners
	var made := ArrayMesh.new()
	made.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return made


## One of each thing that comes only later, a pixel large in the corner.
func _warm() -> void:
	for weapon in ["nuke", "riot-bomb"]:
		var flat := ExplosionScript.new()
		flat.setup(Vector2(6, 6), 150.0, weapon, -1, false, ground_color, volume, palette, sun)
		flat.life = 0.4
		blasts.add_child(flat)
		var blast := BlastScript.new()
		blast.setup(flat, place(Vector2(6, 6)))
		blast.shrink()
		space.add_child(blast)
	warming = 20


## The land beside the plane of play is made from how the round began, and dug as it was.
func restore(field: Dictionary, changes: Array, now: Array) -> void:
	super.restore(field, changes, now)
	body.change(changes, terrain)


func change(changes: Array, now: Array, parachutes: Array) -> void:
	super.change(changes, now, parachutes)
	if body != null and not changes.is_empty():
		body.change(changes, terrain)


func _blast(at: Vector2, radius: float, weapon: String, part: int, last: bool) -> void:
	super._blast(at, radius, weapon, part, last)
	var flat: Node2D = blasts.get_child(-1)
	if not flat.burning:
		return
	var blast := BlastScript.new()
	blast.setup(flat, place(at))
	space.add_child(blast)
	if not flat.dusty:
		crater = Vector4(at.x, at.y, radius, 1.0)


func _process(delta: float) -> void:
	time += delta
	super._process(delta)
	if terrain == null:
		return
	if body != null and body.finished():
		_show_body()
		body._begin()
	crater.w = maxf(0.0, crater.w - delta / 4.5)
	pane.material_override.set_shader_parameter("heat", crater)
	_frame()
	_shade()
	_show_tanks()
	_tell_shades()
	_show_flying()


func _show_body() -> void:
	var layers := body.texture()
	for each in [pane, cloth]:
		each.material_override.set_shader_parameter("back", layers)


## While dirt falls only how far it has come is told: the runs know how far each of them goes.
func _upload() -> void:
	if body == null:
		return
	var down := FALL_GRAVITY / 2.0 * falling_for * falling_for if falling_for >= 0.0 else 1e6
	for each in [pane, cloth]:
		each.material_override.set_shader_parameter("down", floorf(down))
	if falling_for > 0.0:
		return
	var told := ImageTexture.create_from_image(Body.picture(terrain, body.level))
	for each in [pane, cloth]:
		each.material_override.set_shader_parameter("front", told)
	pane.material_override.set_shader_parameter("marks", _texture_of(terrain.burnt))


## The lights of the flat field, as lamps a little in front of the plane of play.
func _light() -> void:
	super._light()
	if terrain == null:
		return
	var from: ShaderMaterial = dirt.material
	var places: PackedVector4Array = from.get_shader_parameter("lights")
	var colors: PackedVector3Array = from.get_shader_parameter("light_colors")
	var count: int = from.get_shader_parameter("light_count")
	for i in MAX_LIGHTS:
		var light := fires[i]
		if warming > 0 and count == 0 and i < 2:
			light.visible = true
			light.position = place(size / 2, 60)
			light.omni_range = 6.0
			light.light_energy = 0.0005
			continue
		light.visible = i < count and places[i].w > 0.01
		if not light.visible:
			continue
		light.position = place(Vector2(places[i].x, places[i].y), clampf(places[i].z * 0.11, 30.0, 110.0))
		light.omni_range = places[i].z * 1.25 * PIXEL
		light.light_color = Color(colors[i].x, colors[i].y, colors[i].z).linear_to_srgb()
		light.light_energy = places[i].w * 1.5
	warming = maxi(0, warming - 1)
	for each in [backdrop, hills, pane]:
		each.material_override.set_shader_parameter("flash", sky.material.get_shader_parameter("flash"))
		each.material_override.set_shader_parameter("wind", sky.material.get_shader_parameter("wind"))


## The smoke of the explosions and the shots cast shadows. The engine cannot work them out, for the smoke is a pane whose
## shader makes the ball, and a shot is a few pixels large.
func _shade() -> void:
	shades.clear()
	shade_dark.clear()
	for blast in blasts.get_children():
		if not blast.burning:
			continue
		var t: float = clampf(blast.age / blast.life, 0.0, 1.0)
		# It grows and goes as in fireball.gdshader, and as long as it burns it lights the ground instead
		var large: float = blast.radius * (1.0 - exp(-blast.age * 9.0 / maxf(1.0, blast.life * 0.5)))
		var dark: float = SMOKE_SHADE * clampf(1.0 - blast.brightness() / 3.0, 0.0, 1.0) * (1.0 - smoothstep(0.6, 1.0, t))
		if dark > 0.01:
			_add_shade(blast.position, large, dark)
	for id in shots:
		var shot: Dictionary = shots[id]
		if bomb_icon != "invisible" and not shot.landed:
			_add_shade(shot_at(shot), maxf(3.5, projectiles.shape_of(id, shot).get("half", 2.0) * Projectiles.SIZE * 1.3), SHOT_SHADE)


func _tell_shades() -> void:
	# Under a tank it is dark: only the ground is told of it, and not the tank itself
	for tank in tanks:
		_add_shade(shown_at(tank) - Vector2(0, 7), tank.get("width", TANK_WIDTH) * 0.42, TANK_SHADE)
	var count := shades.size()
	var paint: ShaderMaterial = pane.material_override
	paint.set_shader_parameter("shade_count", count)
	if count > 0:
		var places := shades.duplicate()
		var darks := shade_dark.duplicate()
		places.resize(SHADES)
		darks.resize(SHADES)
		paint.set_shader_parameter("shades", places)
		paint.set_shader_parameter("shade_dark", darks)


func _add_shade(at: Vector2, large: float, dark: float) -> void:
	if shades.size() < SHADES:
		shades.append(Vector4(at.x, at.y, 0.0, large))
		shade_dark.append(dark)


## How much light is left at a place, as light_left in dirt.gdshader: for the tanks.
func light_left(at: Vector2) -> float:
	var up := Vector2(slant, -1.0).normalized()
	var left := 1.0
	for i in shades.size():
		var there := Vector2(shades[i].x, shades[i].y) - at
		var along := there.dot(up)
		var r := shades[i].w
		if along < -r:
			continue
		var wide := 1.5 + r * 0.45 + maxf(along, 0.0) * 0.022
		var cover := 1.0 - smoothstep(maxf(0.0, r - wide), r + wide, (there - up * along).length())
		left *= 1.0 - shade_dark[i] * cover * clampf(r * 1.6 / (r + wide), 0.0, 1.0) * smoothstep(-r, 0.0, along)
	return left


func _show_tanks() -> void:
	for tank in tanks:
		var id := int(tank.id)
		var alive: bool = tank.energy > 0
		var type: String = types.get(id, "tank")
		var look := "%s %s %s" % [type, tank.get("width", TANK_WIDTH), alive]
		if not models.has(id) or models[id].get_meta("look") != look:
			if models.has(id):
				models[id].queue_free()
			var color := COLORS[id % COLORS.size()] if alive else Color(0.2, 0.15, 0.12)
			# The front is towards the middle of the field
			models[id] = Tanks.make(type, tank.get("width", TANK_WIDTH), color, alive, 1.0 if tank.x < size.x / 2.0 else -1.0)
			models[id].set_meta("look", look)
			space.add_child(models[id])
		# It stands in the middle of the plane of play
		models[id].position = place(shown_at(tank))
		Models.shade(models[id], light_left(shown_at(tank) - Vector2(0, TANK_HEIGHT / 2.0)))
		Tanks.aim(models[id], tank.angle)
		_show_bubble(id, tank)


func _show_bubble(id: int, tank: Dictionary) -> void:
	if not shields.has(id):
		var bubble := MeshInstance3D.new()
		bubble.mesh = QuadMesh.new()
		# A little larger than the bubble, as shield.gdshader knows
		bubble.mesh.size = Vector2.ONE * SHIELD_RADIUS * 2.0 * 1.05 * PIXEL
		bubble.material_override = _paint(load("res://depth/shield.gdshader"))
		bubble.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		space.add_child(bubble)
		shields[id] = bubble
	shields[id].position = place(shown_at(tank))
	shields[id].visible = tank.energy > 0 and tank.shield > 0
	var color := Color("ffd786") if tank.get("laserproof", false) else Color("ffff5d") if tank.get("repels", 0) > 0 \
		else Color("ff5dff") if tank.get("deflects", false) else Color("bfe4ff")
	shields[id].material_override.set_shader_parameter("color", color)
	shields[id].material_override.set_shader_parameter("thick", tank.get("laserproof", false) or tank.shieldMax >= 200)
	shields[id].material_override.set_shader_parameter("strength", tank.shield / maxf(1.0, tank.shieldMax))


func _show_flying() -> void:
	for id in bodies.keys():
		if not shots.has(id):
			bodies[id].queue_free()
			bodies.erase(id)
	for id in shots:
		var shot: Dictionary = shots[id]
		var shape := projectiles.shape_of(id, shot)
		var warhead: bool = projectiles.flights.get(id, {}).get("warhead", false)
		if bodies.has(id) and bodies[id].get_meta("warhead") != warhead:
			bodies[id].queue_free()
			bodies.erase(id)
		if not bodies.has(id):
			bodies[id] = Models.shot(shot.weapon, shape, warhead)
			bodies[id].set_meta("warhead", warhead)
			space.add_child(bodies[id])
		bodies[id].visible = bomb_icon == "big" and not shape.is_empty()
		bodies[id].position = place(shot_at(shot))
		bodies[id].rotation.z = -projectiles.heading(id)


## What is written and drawn over the picture is in the plane of play, and so at the same pixels as in the flat field.
func _draw() -> void:
	if terrain == null:
		return
	for each in trails:
		var old: float = each.age / TRAIL_TIME
		draw_circle(each.at + Vector2(0, -5.0 * old), 0.8 + 3.0 * old, Color(0.75, 0.68, 0.66, 0.13 * (1.0 - old)), true, -1.0, true)
	for each in burns.values():
		_draw_burn(each)
	projectiles.draw_fire(self)
	for tank in tanks:
		var id := int(tank.id)
		var parachute: bool = falls.get(id, {}).has("parachute")
		if parachute:
			_draw_parachute(shown_at(tank) + Vector2(0, -TANK_HEIGHT), COLORS[id % COLORS.size()], _lit())
		if tank.energy > 0 and not _in_fire(shown_at(tank)):
			_draw_label(shown_at(tank) + Vector2(0, -44 if parachute else -34), names.get(id, ""), tank.energy, COLORS[id % COLORS.size()], teams.get(id, -1))


## Whether a ball of fire is in front of a place: what is written there would be seen through it.
func _in_fire(at: Vector2) -> bool:
	return blasts.get_children().any(func(blast): return blast.age < blast.life * 0.8 and blast.position.distance_to(at) < blast.radius)
