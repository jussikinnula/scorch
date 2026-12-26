extends Node2D
## An explosion: a ball of fire that turns to smoke, sparks and stones, and the light it throws on everything. Each weapon
## burns in its own way, and a riot bomb is a ball of dust without light. What has no ball at all is in dust.gd, and of a
## Plasma Blast only the light is here (plasma.gd).

## How much larger than the explosion the square of the fire is, as REACH in fireball.gdshader.
const REACH := 1.7
const WAVE_TIME := 0.55
## The kinds of weapons that have no ball: they are the dirt they move (dust.gd).
const NO_BALL := ["dirt", "charge", "digger", "disrupter", "liquid"]
## The light of each fire on what is around it. The bombs of a Funky Bomb have the four hues of the web game.
const FIRE := Color(1.0, 0.45, 0.14)
const PLASMA := Color(0.55, 0.22, 1.0)
const FUNKY := [Color8(255, 168, 36), Color8(150, 60, 255), Color8(255, 36, 24), Color8(255, 70, 175)]
## The ways to burn that are not that of a shell (BURNS in client/components/fireFilm.ts).
const NUKE := {"hot": 0.84, "soot": 0.08, "soot_end": 0.66, "fine": 1.5, "parts": 0.76, "darkness": 0.85}
## How each weapon burns, our own: in the web game all but the nukes and the Funky Bomb burn alike. How large and how
## harmful they are is not told by it. `sparks` and `stones` are how many of them fly, of the usual.
const WAYS := {
	"baby-missile": {"hot": 0.92, "soot": 0.2, "soot_end": 0.72, "parts": 0.6, "sparks": 0.7, "stones": 0.6},
	"missile": {},
	# Small and sharp: white-hot, with many sparks
	"mirv": {"hot": 0.95, "soot": 0.18, "fine": 1.35, "sparks": 1.7, "stones": 0.7},
	# Deep red under black smoke
	"deaths-head": {"hot": 0.68, "soot": 0.42, "soot_end": 0.98, "fine": 1.3, "darkness": 0.28, "sparks": 1.4, "stones": 1.4, "light": Color(1.0, 0.36, 0.1)},
	# Quick and yellow, as it goes on at once
	"leap-frog": {"hot": 0.98, "soot": 0.12, "soot_end": 0.6, "parts": 0.55, "sparks": 1.3, "stones": 0.4, "light": Color(1.0, 0.6, 0.18)},
	# On the ground: more of it flies
	"baby-roller": {"soot": 0.34, "sparks": 0.7, "stones": 1.5},
	"roller": {"soot": 0.34, "sparks": 0.8, "stones": 1.7},
	"heavy-roller": {"soot": 0.38, "soot_end": 0.92, "darkness": 0.4, "sparks": 0.9, "stones": 2.0},
	# In the ground: half of what is seen is dirt
	"baby-sandhog": {"soot": 0.44, "dust": 0.35, "glows": 0.35, "sparks": 0.4, "stones": 2.0},
	"sandhog": {"soot": 0.44, "dust": 0.35, "glows": 0.35, "sparks": 0.4, "stones": 2.2},
	"heavy-sandhog": {"soot": 0.44, "dust": 0.35, "glows": 0.35, "sparks": 0.5, "stones": 2.4}
}
const BOMB := {"soot": 0.31, "soot_end": 0.91, "dyed": 1.0}

var radius := 40.0
var age := 0.0
var life := 2.0
var fire := ColorRect.new()
var dusty := false
var light := FIRE
## Whether there is a ball to see: a Plasma Blast is only its light.
var burning := true
var sparks := 1.0
var stones := 1.0
## How much of the usual light it throws: many charges of a sandhog go off at once, and in the ground.
var glows := 1.0


func setup(at: Vector2, how_large: float, weapon: String, part: int, last: bool, ground: Color, volume: Texture3D, palette: Dictionary, sun: Vector2) -> void:
	position = at
	radius = how_large
	dusty = weapon in ["riot-bomb", "heavy-riot-bomb"]
	life = clampf(radius / 150.0 * 3.4, 1.2, 4.0) * (0.75 if dusty else 1.0)
	var burns := {}
	if weapon == "plasma-blast":
		light = PLASMA
		burning = false
		life = (0.4 + radius * 0.005) * 2.0
	elif part >= 0:
		light = FUNKY[part % FUNKY.size()]
		burns = BOMB
	elif weapon in ["nuke", "baby-nuke"] or last:
		burns = NUKE
	else:
		burns = WAYS.get(weapon, {})
		light = burns.get("light", FIRE)
	sparks = burns.get("sparks", 1.0)
	stones = burns.get("stones", 1.0)
	glows = burns.get("glows", 1.0)
	fire.size = Vector2.ONE * radius * REACH * 2.0
	fire.position = -fire.size / 2.0
	fire.material = ShaderMaterial.new()
	fire.material.shader = load("res://shaders/fireball.gdshader")
	fire.material.set_shader_parameter("volume", volume)
	fire.material.set_shader_parameter("life", life)
	fire.material.set_shader_parameter("seed", randf() * 10.0)
	fire.material.set_shader_parameter("sky_light", Color(palette.ambient))
	fire.material.set_shader_parameter("sun_color", Color(palette.sun))
	fire.material.set_shader_parameter("hue", light)
	fire.material.set_shader_parameter("dust", 1.0 if dusty else 0.0)
	for each in burns:
		if not each in ["light", "sparks", "stones", "glows"]:
			fire.material.set_shader_parameter(each, burns[each])
	fire.material.set_shader_parameter("dust_color", ground)
	fire.material.set_shader_parameter("sun_side", signf(sun.x - at.x))


func _ready() -> void:
	if not burning:
		return
	var size := radius / 150.0
	var hot := light
	if not dusty:
		_throw(int((36 + 130 * size) * sparks), 1.7, 260 + 620 * size, Color(hot.r * 4.5, hot.g * 4.5, hot.b * 4.5), Vector2(1.6, 9), Vector2(0.4, 1.3), 520, true)
	_throw(int((24 + 90 * size) * stones), 2.4, 180 + 440 * size, Color(0.10, 0.075, 0.06), Vector2(5, 4), Vector2(0.4, 1.7), 760, false)
	add_child(fire)


func _process(delta: float) -> void:
	age += delta
	fire.material.set_shader_parameter("age", age)
	if age > (maxf(life, 2.6) if burning else life):
		queue_free()


## How bright it is to what is around it: a flash, and then the fire for as long as it burns.
func brightness() -> float:
	if dusty:
		return 0.0
	if not burning:
		# It gathers, stays, and goes as the cloud does
		var t := age / life
		return 3.2 * smoothstep(0.02, 0.2, t) * (1.0 - smoothstep(0.6, 1.0, t)) * (0.94 + 0.06 * sin(age * 50.0))
	var flicker := 0.88 + 0.12 * sin(age * 37.0) * sin(age * 23.0)
	return (9.0 * exp(-age * 7.0) + 4.2 * exp(-age * 3.4 / life) * maxf(0.0, 1.0 - age / life)) * flicker * glows


func color() -> Color:
	return light


func reach() -> float:
	return radius * 4.2 + 160.0


func flash() -> float:
	if dusty or not burning:
		return 0.0
	return exp(-age * 6.0) * clampf(radius / 150.0, 0.0, 1.0) * glows


## The wave of pressure: where it is, how far it has come and how much it bends what is behind it.
func wave() -> Vector4:
	var t := age / WAVE_TIME
	return Vector4(position.x, position.y, radius * (0.4 + 3.4 * t), 0.026 * clampf(radius / 150.0, 0.2, 1.0) * maxf(0.0, 1.0 - t))


## The processor moves the particles: a browser takes seconds to make the program that moves them on the graphics chip.
func _throw(count: int, time: float, speed: float, color: Color, shape: Vector2, sizes: Vector2, pull: float, glows: bool) -> void:
	var particles := CPUParticles2D.new()
	particles.emission_shape = CPUParticles2D.EMISSION_SHAPE_SPHERE
	particles.emission_sphere_radius = radius * 0.35
	particles.direction = Vector2(0, -1)
	particles.spread = 105.0
	particles.initial_velocity_min = speed * 0.15
	particles.initial_velocity_max = speed
	particles.gravity = Vector2(0, pull)
	particles.damping_min = 20.0
	particles.damping_max = 90.0
	particles.scale_amount_min = sizes.x
	particles.scale_amount_max = sizes.y
	particles.color = color
	particles.particle_flag_align_y = glows
	if not glows:
		particles.angle_max = 360.0
		particles.angular_velocity_min = -500.0
		particles.angular_velocity_max = 500.0
	var fade := Gradient.new()
	fade.set_color(0, Color.WHITE)
	fade.set_color(1, Color(1.0, 0.35, 0.2, 0.0) if glows else Color(1, 1, 1, 0))
	fade.add_point(0.6, Color(1.0, 0.7, 0.5, 0.9) if glows else Color.WHITE)
	particles.color_ramp = fade
	particles.amount = count
	particles.lifetime = time
	particles.one_shot = true
	# They keep to the explosion, also when it is drawn a pixel large to warm up
	particles.local_coords = true
	particles.explosiveness = 0.96
	var image := Image.create(int(shape.x) + 2, int(shape.y) + 2, false, Image.FORMAT_RGBA8)
	image.fill_rect(Rect2i(1, 1, int(shape.x), int(shape.y)), Color.WHITE)
	particles.texture = ImageTexture.create_from_image(image)
	if glows:
		var add := CanvasItemMaterial.new()
		add.blend_mode = CanvasItemMaterial.BLEND_MODE_ADD
		particles.material = add
	add_child(particles)
	particles.emitting = true
