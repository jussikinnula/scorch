extends Node2D
## An explosion: a ball of fire that turns to smoke, sparks and stones, and the light it throws on everything. Plasma and
## the bombs of a Funky Bomb glow in colours of their own, and what only moves dirt is a cloud of dust without light.

## How much larger than the explosion the square of the fire is, as REACH in fireball.gdshader.
const REACH := 2.2
const WAVE_TIME := 0.55
const DUSTY := ["dirt-clod", "dirt-ball", "ton-of-dirt", "riot-bomb", "heavy-riot-bomb", "riot-charge", "riot-blast",
	"baby-digger", "digger", "heavy-digger", "dirt-charge", "liquid-dirt", "earth-disrupter"]
const FIRE := [Vector3(4.6, 1.35, 0.26), Vector3(1.7, 2.7, 4.2), Color(1.0, 0.45, 0.14)]
const PLASMA := [Vector3(2.0, 0.55, 4.8), Vector3(2.4, 3.6, 1.5), Color(0.62, 0.25, 1.0)]
## The four colours of the bombs of a Funky Bomb.
const FUNKY := [
	[Vector3(0.5, 4.0, 1.0), Vector3(3.6, 1.6, 3.0), Color(0.25, 1.0, 0.4)],
	[Vector3(0.4, 1.7, 4.8), Vector3(3.8, 2.4, 1.5), Color(0.2, 0.55, 1.0)],
	[Vector3(4.6, 0.4, 2.6), Vector3(1.6, 3.8, 2.3), Color(1.0, 0.2, 0.65)],
	[Vector3(4.4, 3.0, 0.3), Vector3(1.6, 1.9, 4.0), Color(1.0, 0.8, 0.2)]
]

var radius := 40.0
var age := 0.0
var life := 2.0
var fire := ColorRect.new()
var dusty := false
var look: Array = FIRE


func setup(at: Vector2, how_large: float, weapon: String, part: int, ground: Color, volume: Texture3D, palette: Dictionary, sun: Vector2) -> void:
	position = at
	radius = how_large
	dusty = weapon in DUSTY
	life = clampf(radius / 150.0 * 4.4, 1.3, 5.0) * (0.75 if dusty else 1.0)
	if weapon == "plasma-blast":
		look = PLASMA
	elif part >= 0:
		look = FUNKY[part % FUNKY.size()]
	fire.size = Vector2.ONE * radius * REACH * 2.0
	fire.position = -fire.size / 2.0
	fire.material = ShaderMaterial.new()
	fire.material.shader = load("res://shaders/fireball.gdshader")
	fire.material.set_shader_parameter("volume", volume)
	fire.material.set_shader_parameter("life", life)
	fire.material.set_shader_parameter("seed", randf() * 10.0)
	fire.material.set_shader_parameter("sky_light", Color(palette.ambient))
	fire.material.set_shader_parameter("sun_color", Color(palette.sun))
	fire.material.set_shader_parameter("glow", look[0])
	fire.material.set_shader_parameter("cooling", look[1])
	fire.material.set_shader_parameter("dust", 1.0 if dusty else 0.0)
	fire.material.set_shader_parameter("dust_color", ground)
	fire.material.set_shader_parameter("sun_side", signf(sun.x - at.x))


func _ready() -> void:
	var size := radius / 150.0
	var hot: Color = look[2]
	if not dusty:
		_throw(int(50 + 210 * size), 1.7, 260 + 620 * size, Color(hot.r * 8.0, hot.g * 8.0, hot.b * 8.0), Vector2(1.6, 9), Vector2(0.4, 1.3), 520, true)
	_throw(int(24 + 90 * size), 2.4, 180 + 440 * size, Color(0.10, 0.075, 0.06), Vector2(5, 4), Vector2(0.4, 1.7), 760, false)
	add_child(fire)


func _process(delta: float) -> void:
	age += delta
	fire.material.set_shader_parameter("age", age)
	if age > maxf(life, 2.6):
		queue_free()


## How bright it is to what is around it: a flash, and then the fire for as long as it burns.
func brightness() -> float:
	if dusty:
		return 0.0
	var flicker := 0.88 + 0.12 * sin(age * 37.0) * sin(age * 23.0)
	return (9.0 * exp(-age * 7.0) + 4.2 * exp(-age * 3.4 / life) * maxf(0.0, 1.0 - age / life)) * flicker


func color() -> Color:
	return look[2]


func reach() -> float:
	return radius * 4.2 + 160.0


func flash() -> float:
	if dusty:
		return 0.0
	return exp(-age * 6.0) * clampf(radius / 150.0, 0.0, 1.0)


## The wave of pressure: where it is, how far it has come and how much it bends what is behind it.
func wave() -> Vector4:
	var t := age / WAVE_TIME
	return Vector4(position.x, position.y, radius * (0.4 + 3.4 * t), 0.026 * clampf(radius / 150.0, 0.2, 1.0) * maxf(0.0, 1.0 - t))


func _throw(count: int, time: float, speed: float, color: Color, shape: Vector2, sizes: Vector2, pull: float, glows: bool) -> void:
	var how := ParticleProcessMaterial.new()
	how.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_SPHERE
	how.emission_sphere_radius = radius * 0.35
	how.direction = Vector3(0, -1, 0)
	how.spread = 105.0
	how.initial_velocity_min = speed * 0.15
	how.initial_velocity_max = speed
	how.gravity = Vector3(0, pull, 0)
	how.damping_min = 20.0
	how.damping_max = 90.0
	how.scale_min = sizes.x
	how.scale_max = sizes.y
	how.color = color
	how.particle_flag_disable_z = true
	how.particle_flag_align_y = glows
	if not glows:
		how.angle_max = 360.0
		how.angular_velocity_min = -500.0
		how.angular_velocity_max = 500.0
	var fade := Gradient.new()
	fade.set_color(0, Color.WHITE)
	fade.set_color(1, Color(1.0, 0.35, 0.2, 0.0) if glows else Color(1, 1, 1, 0))
	fade.add_point(0.6, Color(1.0, 0.7, 0.5, 0.9) if glows else Color.WHITE)
	var ramp := GradientTexture1D.new()
	ramp.gradient = fade
	how.color_ramp = ramp
	var particles := GPUParticles2D.new()
	particles.process_material = how
	particles.amount = count
	particles.lifetime = time
	particles.one_shot = true
	# They keep to the explosion, also when it is drawn a pixel large to warm up
	particles.local_coords = true
	particles.explosiveness = 0.96
	particles.visibility_rect = Rect2(-2000, -2000, 4000, 4000)
	var image := Image.create(int(shape.x) + 2, int(shape.y) + 2, false, Image.FORMAT_RGBA8)
	image.fill_rect(Rect2i(1, 1, int(shape.x), int(shape.y)), Color.WHITE)
	particles.texture = ImageTexture.create_from_image(image)
	if glows:
		var add := CanvasItemMaterial.new()
		add.blend_mode = CanvasItemMaterial.BLEND_MODE_ADD
		particles.material = add
	add_child(particles)
	particles.emitting = true
