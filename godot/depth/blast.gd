extends Node3D
## An explosion in the field with depth. When it burns, how bright it is and what it is made of is told by the flat one
## (explosion.gd), which runs unseen: here are the ball of fire, the sparks, the stones and the smoke that is left.

const PIXEL := 0.01
const FlatBlast := preload("res://explosion.gd")

## What the first ones were made of: the engine forgets the programs of a material when the last one like it is gone, and
## takes 20 ms to make them again, in the very frame of the next explosion.
static var kept: Array[Resource] = []

var flat: Node2D
var fire := MeshInstance3D.new()
var paint := ShaderMaterial.new()


func setup(of: Node2D, at: Vector3) -> void:
	flat = of
	position = at
	# Its own sparks and stones are not needed
	for each in flat.get_children():
		if each is CPUParticles2D:
			each.queue_free()
	paint.shader = load("res://depth/fireball.gdshader")
	_keep(paint.shader)
	for each in ["volume", "life", "seed", "sky_light", "sun_color", "sun_side", "hue", "dust", "dust_color",
			"hot", "soot", "soot_end", "fine", "parts", "darkness", "dyed", "dyed_fire"]:
		var value = flat.fire.material.get_shader_parameter(each)
		if value != null:
			paint.set_shader_parameter(each, value)
	var radius: float = flat.radius * PIXEL
	paint.set_shader_parameter("middle", at)
	paint.set_shader_parameter("radius", radius)
	var pane := QuadMesh.new()
	pane.size = Vector2.ONE * radius * FlatBlast.REACH * 2.0
	fire.mesh = pane
	fire.material_override = paint
	fire.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	fire.sorting_offset = 2.0
	add_child(fire)

	var size: float = flat.radius / 150.0
	if not flat.dusty:
		_throw_sparks(int((60 + 420 * size) * flat.sparks), 1.6, (2.6 + 6.0 * size), flat.color())
	_throw_stones(int((26 + 150 * size) * flat.stones), (2.0 + 4.2 * size), radius)


## A small copy in the corner, so that the graphics chip has made its programs before the first explosion.
func shrink() -> void:
	scale = Vector3.ONE * 0.004
	paint.set_shader_parameter("radius", flat.radius * PIXEL * 0.004)


static func _keep(each: Resource) -> void:
	if kept.size() < 24:
		kept.append(each)


func _process(_delta: float) -> void:
	if not is_instance_valid(flat) or flat.is_queued_for_deletion():
		queue_free()
		return
	paint.set_shader_parameter("age", flat.age)


func _particles(count: int, time: float, speed: float, pull: float) -> GPUParticles3D:
	var made := GPUParticles3D.new()
	var how := ParticleProcessMaterial.new()
	how.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_SPHERE
	how.emission_sphere_radius = flat.radius * PIXEL * 0.35
	how.direction = Vector3(0, 1, 0.15)
	how.spread = 100.0
	how.initial_velocity_min = speed * 0.15
	how.initial_velocity_max = speed
	how.gravity = Vector3(0, -pull, 0)
	how.damping_min = 0.2
	how.damping_max = 0.9
	made.process_material = how
	made.amount = count
	made.lifetime = time
	made.one_shot = true
	made.explosiveness = 0.96
	made.local_coords = true
	made.visibility_aabb = AABB(Vector3.ONE * -12, Vector3.ONE * 24)
	add_child(made)
	return made


func _throw_sparks(count: int, time: float, speed: float, color: Color) -> void:
	var sparks := _particles(count, time, speed, 5.2)
	var fade := Gradient.new()
	fade.set_color(0, Color.WHITE)
	fade.set_color(1, Color(1.0, 0.35, 0.2, 0.0))
	fade.add_point(0.6, Color(1.0, 0.7, 0.5, 0.9))
	var ramp := GradientTexture1D.new()
	ramp.gradient = fade
	sparks.process_material.color_ramp = ramp
	sparks.process_material.scale_min = 0.4
	sparks.process_material.scale_max = 1.2
	sparks.transform_align = GPUParticles3D.TRANSFORM_ALIGN_Z_BILLBOARD_Y_TO_VELOCITY
	var streak := QuadMesh.new()
	streak.size = Vector2(1.6, 10.0) * PIXEL
	var glow := StandardMaterial3D.new()
	glow.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	glow.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	glow.vertex_color_use_as_albedo = true
	glow.albedo_color = Color(color.r * 4.5, color.g * 4.5, color.b * 4.5)
	glow.cull_mode = BaseMaterial3D.CULL_DISABLED
	streak.material = glow
	sparks.draw_pass_1 = streak
	_keep(glow)
	_keep(sparks.process_material)
	sparks.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF


## Lumps of the ground that turn over as they fly, in the light of the fire.
func _throw_stones(count: int, speed: float, radius: float) -> void:
	var stones := _particles(count, 2.4, speed, 7.6)
	var how: ParticleProcessMaterial = stones.process_material
	how.scale_min = 0.3
	how.scale_max = 1.5
	how.angle_min = -180.0
	how.angle_max = 180.0
	how.angular_velocity_min = -500.0
	how.angular_velocity_max = 500.0
	var less := Curve.new()
	less.add_point(Vector2(0, 1))
	less.add_point(Vector2(0.75, 1))
	less.add_point(Vector2(1, 0))
	var shrinks := CurveTexture.new()
	shrinks.curve = less
	how.scale_curve = shrinks
	var lump := SphereMesh.new()
	lump.radius = 2.6 * PIXEL
	lump.height = 3.8 * PIXEL
	lump.radial_segments = 5
	lump.rings = 2
	var rock := StandardMaterial3D.new()
	rock.albedo_color = Color(0.20, 0.13, 0.09)
	rock.roughness = 0.95
	lump.material = rock
	stones.draw_pass_1 = lump
	_keep(rock)
	_keep(how)
