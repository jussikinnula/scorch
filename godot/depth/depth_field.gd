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
## How far behind the plane of play the middle of a tank is: its front is in the plane.
const TANK_BEHIND := 9.0
const CLOTH_STEP := 2

var eye := EYE
## How far the eye goes from side to side, in pixels, to show the depth. The plane of play does not move.
var sway := 0.0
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
var time := 0.0
## For how many frames more there are lamps too weak to be seen, so that their shadows are ready before the first fire.
var warming := 0


func _ready() -> void:
	for argument in OS.get_cmdline_user_args():
		if argument.begins_with("--eye="):
			var told := argument.trim_prefix("--eye=").split_floats(",")
			if told.size() == 3:
				eye = Vector3(told[0], told[1], told[2])
		elif argument.begins_with("--sway="):
			sway = float(argument.trim_prefix("--sway="))
		elif argument.begins_with("--without="):
			without = argument.trim_prefix("--without=").split(",")
		elif argument.begins_with("--window="):
			# Without a frame, so that it can be as high as the screen
			var told := argument.trim_prefix("--window=").split("x")
			get_window().borderless = true
			get_window().size = Vector2i(int(told[0]), int(told[-1]))
			get_window().position = DisplayServer.screen_get_position()
	var layers: Array[Image] = []
	var billows: Image = load("res://billows.png").get_image()
	billows.convert(Image.FORMAT_L8)
	for i in billows.get_width():
		layers.append(billows.get_region(Rect2i(0, i * billows.get_width(), billows.get_width(), billows.get_width())))
	volume.create(Image.FORMAT_L8, billows.get_width(), billows.get_width(), billows.get_width(), false, layers)

	# The flat sky, dirt and air are told what they always are, and are never drawn
	for each in [[sky, load("res://shaders/sky.gdshader")], [dirt, dirt_shader], [air, load("res://shaders/air.gdshader")]]:
		each[0].material = _paint(each[1])
	blasts.visible = false
	marks.field = self
	projectiles.field = self
	projectiles.visible = false
	traces.show_behind_parent = true
	for each in [traces, projectiles, blasts, beams, weather, marks, sounds]:
		add_child(each)
	var over := CanvasLayer.new()
	lens.material = ShaderMaterial.new()
	lens.material.shader = load("res://shaders/lens.gdshader")
	lens.set_anchors_preset(Control.PRESET_FULL_RECT)
	over.add_child(lens)
	add_child(over)
	_build()


func _exit_tree() -> void:
	if body != null:
		body.stop()
	BlastScript.kept.clear()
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
	get_viewport().msaa_3d = Viewport.MSAA_4X
	# The edges of the dirt are found by its shader, where only this smooths them
	get_viewport().screen_space_aa = Viewport.SCREEN_SPACE_AA_SMAA
	if "fog" in without:
		environment.volumetric_fog_enabled = false
	if "ssao" in without:
		environment.ssao_enabled = false
	if "glow" in without:
		environment.glow_enabled = false
	if "smooth" in without:
		get_viewport().msaa_3d = Viewport.MSAA_DISABLED
		get_viewport().screen_space_aa = Viewport.SCREEN_SPACE_AA_DISABLED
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
	return Vector3(size.x / 2 + eye.x + sway * sin(time * 0.6), eye.y, eye.z)


## Where behind the plane of play a thing has to be to be seen at a place of the plane, and as large as it would be there.
func _seen_at(at: Vector2, behind: float) -> Vector3:
	var from := _eye()
	var here := Vector2(from.x, from.y)
	return place(here + (at - here) * _larger(behind), -behind)


func _larger(behind: float) -> float:
	var far := _eye().z
	return (far + behind) / far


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
	var far := 34.0 / PIXEL
	var larger := (eye.z + far) / eye.z
	backdrop.mesh.size = size * 1.5 * larger * PIXEL
	var here := Vector2(size.x / 2 + eye.x, eye.y)
	backdrop.position = place(here + (size / 2 - here) * larger, -far)
	cloth.mesh = _cloth(int(size.x))
	hills.mesh = _grid(420, 90)
	for each in [pane, cloth, backdrop, hills]:
		var paint: ShaderMaterial = each.material_override
		paint.set_shader_parameter("size", size)
		paint.set_shader_parameter("apart", float(Body.APART))
		paint.set_shader_parameter("slices", Body.SLICES)
		paint.set_shader_parameter("sun", sun)
		paint.set_shader_parameter("sun_color", Color(palette.sun))
		paint.set_shader_parameter("light", Color(ground[0]))
		paint.set_shader_parameter("dark", Color(ground[1]))
		for color in ["top", "middle", "low"]:
			paint.set_shader_parameter(color, Color(palette[color]))
		for name_of in ["clouds", "stars", "sun_size"]:
			paint.set_shader_parameter(name_of, sky.material.get_shader_parameter(name_of))

	# The sun is behind the field, to the side of most of it, and higher than it looks so that it reaches the ground
	var side := clampf((sun.x - size.x / 2) / size.x * 1.6, -0.8, 0.8)
	if absf(side) < 0.45:
		side = 0.45 if side >= 0.0 else -0.45
	sunlight.look_at_from_position(Vector3(side, 0.62, -0.62) * 10.0, Vector3.ZERO)
	sunlight.light_color = Color(palette.sun)
	sunlight.light_energy = 2.6
	# The sky in front of the field lights what faces the viewer
	filling.look_at_from_position(Vector3(-side * 0.8, 0.7, 1.0) * 10.0, Vector3.ZERO)
	filling.light_color = Color(palette.ambient).lightened(0.25)
	filling.light_energy = 1.25
	environment.ambient_light_color = Color(palette.ambient)
	environment.ambient_light_energy = 0.55
	var above: ProceduralSkyMaterial = environment.sky.sky_material
	above.sky_top_color = Color(palette.top)
	above.sky_horizon_color = Color(palette.low)
	above.ground_horizon_color = Color(palette.low)
	above.ground_bottom_color = Color(ground[1]).darkened(0.5)
	_upload()
	_show_body()
	_frame()
	_warm()


## A cloth over the slices, see caster.gdshader: its corners are told only by which column and which slice they are.
static func _cloth(width: int) -> ArrayMesh:
	var columns := width / CLOTH_STEP + 1
	return _sheet(columns, Body.SLICES + 3, func(x: int, y: int) -> Vector2: return Vector2(minf(x * CLOTH_STEP + 0.5, width - 0.5), y))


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


func change(changes: Array, now: Array, parachutes: Array) -> void:
	super.change(changes, now, parachutes)
	if body != null and not changes.is_empty():
		body.change(changes, terrain)


func explode(at: Vector2, radius: float, weapon: String, part: int) -> void:
	super.explode(at, radius, weapon, part)
	var flat: Node2D = blasts.get_child(-1)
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
	_show_tanks()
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
	var told := ImageTexture.create_from_image(Body.picture(terrain, body.first[0]))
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
		light.position = place(Vector2(places[i].x, places[i].y), clampf(places[i].z * 0.11, 12.0, 90.0))
		light.omni_range = places[i].z * 1.25 * PIXEL
		light.light_color = Color(colors[i].x, colors[i].y, colors[i].z).linear_to_srgb()
		light.light_energy = places[i].w * 1.5
	warming = maxi(0, warming - 1)
	for each in [backdrop, hills]:
		each.material_override.set_shader_parameter("flash", sky.material.get_shader_parameter("flash"))
		each.material_override.set_shader_parameter("wind", sky.material.get_shader_parameter("wind"))


func _show_tanks() -> void:
	for tank in tanks:
		var id := int(tank.id)
		var alive: bool = tank.energy > 0
		var type: String = types.get(id, "tank")
		var look := "%s %s %s" % [type, tank.get("width", TANK_WIDTH), alive]
		if not models.has(id) or models[id].get_meta("look") != look:
			if models.has(id):
				models[id].queue_free()
			var color := COLORS[id % COLORS.size()] if alive else Color(0.09, 0.08, 0.075)
			models[id] = Models.tank(type, tank.get("width", TANK_WIDTH), color)
			models[id].set_meta("look", look)
			space.add_child(models[id])
		# It stands on the ground behind the plane of play, and its gun is seen to turn at the very place of the flat one
		var foot := shown_at(tank)
		models[id].scale = Vector3.ONE * _larger(TANK_BEHIND)
		models[id].position = _seen_at(foot, TANK_BEHIND)
		models[id].position.y = place(foot).y
		var parts: Array = TYPES.get(type, TYPES.tank)
		var gun: Node3D = models[id].get_node("Gun")
		gun.global_position = _seen_at(foot + Vector2(0, -parts[1] - parts[4] * 0.35), TANK_BEHIND)
		gun.rotation.z = deg_to_rad(tank.angle)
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
			_draw_label(shown_at(tank) + Vector2(0, -44 if parachute else -34), names.get(id, ""), tank.energy, COLORS[id % COLORS.size()])


## Whether a ball of fire is in front of a place: what is written there would be seen through it.
func _in_fire(at: Vector2) -> bool:
	return blasts.get_children().any(func(blast): return blast.age < blast.life * 0.8 and blast.position.distance_to(at) < blast.radius)
