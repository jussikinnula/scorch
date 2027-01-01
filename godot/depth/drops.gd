class_name Drops
extends Node3D
## The rain and the snow of the field with depth, in the same rounds and as heavy as the flat ones (weather.gd), but in the
## room: they fall in front of the land and behind it, are hidden by what is before them, and are lit by the fires. Each
## drop has a place of its own that never changes, and its shader works out where it has come to.

## How far in front of the plane of play the nearest fall, and how far behind it the furthest, in pixels of the field.
const NEAREST := 420.0
const FURTHEST := -800.0
## How many there are at most in a picture of 1280 × 720, and how much of that each quality of the settings draws.
const MOST := {"rain": 1500, "snow": 2600}
const SHARES := {"high": 1.0, "medium": 0.7, "low": 0.3}
const PICTURE := 1280.0 * 720.0
## Room for windows that show more than the field.
const ROOM := 3.0
## How fast they fall in the plane of play, in pixels a second, and how far the wind takes them, as in weather.gdshader.
const SPEEDS := {"rain": Vector2(279, 620), "snow": Vector2(160, 38)}

## Those behind the plane of play are drawn before the smoke, the fire and the shields, and those in front of it after.
var behind := MultiMeshInstance3D.new()
var ahead := MultiMeshInstance3D.new()
var kind := ""
## How far a drop in the plane of play has fallen and been blown since the round began.
var gone := Vector2.ZERO


func _init() -> void:
	var shader: Shader = load("res://depth/drops.gdshader")
	for each in [behind, ahead]:
		each.material_override = ShaderMaterial.new()
		each.material_override.shader = shader
		each.material_override.render_priority = -1 if each == behind else 1
		each.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		# Where they are is known only to the shader
		each.custom_aabb = AABB(Vector3(-1000, -1000, -1000), Vector3(2000, 2000, 2000))
		each.visible = false
		add_child(each)


func start(weather: Weather) -> void:
	kind = weather.kind
	gone = Vector2.ZERO
	for each in [behind, ahead]:
		each.visible = kind != ""
		if kind != "":
			each.multimesh = _scatter(each == ahead)
			each.material_override.set_shader_parameter("snows", kind == "snow")


## Evenly in the room that is seen, which is wider the further away it is.
func _scatter(is_ahead: bool) -> MultiMesh:
	var from := DepthField.EYE.z - (NEAREST if is_ahead else 0.0)
	var to := DepthField.EYE.z - (0.0 if is_ahead else FURTHEST)
	var whole := pow(DepthField.EYE.z - FURTHEST, 3.0) - pow(DepthField.EYE.z - NEAREST, 3.0)
	var share := (pow(to, 3.0) - pow(from, 3.0)) / whole
	var random := RandomNumberGenerator.new()
	random.seed = 7 if is_ahead else 8
	var all := MultiMesh.new()
	all.transform_format = MultiMesh.TRANSFORM_3D
	all.use_custom_data = true
	all.mesh = QuadMesh.new()
	all.mesh.size = Vector2(2, 2)
	all.instance_count = int(MOST[kind] * share * ROOM)
	for i in all.instance_count:
		var far := pow(lerpf(pow(from, 3.0), pow(to, 3.0), random.randf()), 1.0 / 3.0)
		all.set_instance_transform(i, Transform3D.IDENTITY)
		all.set_instance_custom_data(i, Color(random.randf(), random.randf(), DepthField.EYE.z - far, random.randf()))
	return all


## Called for each frame, when the weather and the lights of it are known.
func follow(field: DepthField, delta: float) -> void:
	if kind == "":
		return
	var weather := field.weather
	var gusts := clampf(weather.wind / 100.0, -1.5, 1.5)
	var speed: Vector2 = SPEEDS[kind] * Vector2(gusts, 1.0)
	gone += speed * delta
	var shown := field.seen()
	var lights: ShaderMaterial = field.dirt.material
	var told := {"falls": weather.falls, "gone": gone, "way": speed.normalized(), "flash": weather.glow, "shown": Vector4(shown.position.x, shown.position.y, shown.size.x, shown.size.y),
		"eye": field._eye(), "high": field.size.y, "tint": tint(kind, Color(field.palette.ambient))}
	for each in ["lights", "light_colors", "light_count"]:
		told[each] = lights.get_shader_parameter(each)
	for each in [behind, ahead]:
		each.visible = weather.falls > 0.0
		each.multimesh.visible_instance_count = count(each.multimesh.instance_count, field.quality, shown.size)
		for what in told:
			each.material_override.set_shader_parameter(what, told[what])


## How many of all are drawn: as many for each part of the picture, however large that is.
static func count(all: int, quality: String, shown: Vector2) -> int:
	return mini(all, roundi(all / ROOM * SHARES[quality] * shown.x * shown.y / PICTURE))


## Snow takes a little of the colour of the light of its sky, and stays bright enough to be seen in the night.
static func tint(of: String, ambient: Color) -> Color:
	return Color(0.7, 0.78, 0.9) if of == "rain" else ambient.lerp(Color.WHITE, 0.65)
