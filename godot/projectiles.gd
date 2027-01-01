class_name Projectiles
extends Node2D
## The weapons in flight. Their shapes are those of the web game, written as pictures by shapes.mjs, and the light of the
## sun and of the fires falls on them here (shaders/projectile.gdshader). How they turn, and which are the warheads of
## a weapon that has split, is worked out as in client/components/projectiles.ts.

## How many times the size of their shapes they are drawn, and how long the case of a MIRV is seen as it falls away.
const SIZE := 0.75
const CASE_TIME := 0.65
const INTERVAL := 0.05

var field: Field
var shapes: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://shapes.json"))
var picture: Texture2D
var glow := GradientTexture2D.new()
## By the id of the shot: which way it flew and flies, how far it has turned over, and whether it is a warhead.
var flights := {}
var cases: Array[Dictionary] = []


func _ready() -> void:
	# They are drawn smaller than they are: without smaller copies they would flicker
	var image: Image = load("res://shapes.png").get_image()
	image.generate_mipmaps()
	picture = ImageTexture.create_from_image(image)
	texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	material = ShaderMaterial.new()
	material.shader = load("res://shaders/projectile.gdshader")
	material.set_shader_parameter("colors", picture)
	material.set_shader_parameter("numbers", picture)
	var fade := Gradient.new()
	fade.set_color(0, Color.WHITE)
	fade.set_color(1, Color(1, 1, 1, 0))
	fade.add_point(0.25, Color(1, 1, 1, 0.45))
	fade.add_point(0.6, Color(1, 1, 1, 0.1))
	glow.gradient = fade
	glow.fill = GradientTexture2D.FILL_RADIAL
	glow.fill_from = Vector2(0.5, 0.5)
	glow.fill_to = Vector2(1.0, 0.5)


func clear() -> void:
	flights.clear()
	cases.clear()


## Follows the shots from one telling to the next.
func follow(shots: Dictionary, before: Dictionary) -> void:
	var next := {}
	var fresh: Array = []
	for id in shots:
		var shot: Dictionary = shots[id]
		var was: Dictionary = flights.get(id, {})
		var gone: Vector2 = shot.to - shot.from
		var to: float = gone.angle() if gone.length() > 0.5 else was.get("to", _barrel(shot.owner))
		next[id] = {"from": was.get("to", to), "to": to, "turned": was.get("turned", 0.0) + was.get("turning", 0.0),
			"turning": gone.length() * (-1.0 if gone.x < 0.0 else 1.0), "warhead": was.get("warhead", false)}
		if was.is_empty() and shapes.has(shot.weapon + "|warhead"):
			fresh.append(shot)
	# Two or more new ones of the same weapon and player at once are warheads, and so is the one they came from
	for shot in fresh:
		if fresh.filter(_same.bind(shot)).size() < 2:
			continue
		for id in shots:
			if not _same(shots[id], shot) or next[id].warhead:
				continue
			next[id].warhead = true
			if before.has(id):
				cases.append({"at": shots[id].to, "angle": next[id].to, "speed": (shots[id].to - shots[id].from) / INTERVAL, "age": 0.0})
	flights = next


static func _same(a: Dictionary, b: Dictionary) -> bool:
	return a.weapon == b.weapon and a.owner == b.owner


func _barrel(owner_id: int) -> float:
	for tank in field.tanks:
		if int(tank.id) == owner_id:
			return -deg_to_rad(tank.angle)
	return -PI / 2.0


func shape_of(id, shot: Dictionary) -> Dictionary:
	if shot.part >= 0:
		return shapes["part|%d" % (shot.part % 4)]
	if flights.get(id, {}).get("warhead", false):
		return shapes[shot.weapon + "|warhead"]
	return shapes.get(shot.weapon, {})


func heading(id) -> float:
	var flight: Dictionary = flights.get(id, {"from": 0.0, "to": 0.0})
	return lerp_angle(flight.from, flight.to, minf(1.0, field.shots_age / INTERVAL))


func _process(delta: float) -> void:
	for each in cases:
		each.age += delta
	cases = cases.filter(func(each): return each.age < CASE_TIME)
	queue_redraw()


## The colour of the light that a shape throws around itself, and how strong it is.
static func hue_of(light: Dictionary) -> Color:
	var tint := Color8(int(light.color[0]), int(light.color[1]), int(light.color[2]))
	return Color(tint.r * 1.6, tint.g * 1.6, tint.b * 1.6, light.strength)


## The fire of the engines, what shines around a shot, and the dots: drawn by the field, under the shapes. The field with
## depth puts what shines behind its models by itself.
func draw_fire(on: Node2D, halos := true) -> void:
	if field.bomb_icon == "invisible":
		return
	for id in field.shots:
		var shot: Dictionary = field.shots[id]
		var shape := shape_of(id, shot)
		if shot.landed:
			continue
		# The tracers, and all of them with the small icon, are dots
		if shape.is_empty() or field.bomb_icon == "small":
			on.draw_circle(field.shot_at(shot), 1.6, Color(4.5, 4.5, 5.0), true, -1.0, true)
			continue
		var at := field.shot_at(shot)
		var way := Vector2.from_angle(heading(id))
		if halos and shape.has("light"):
			_shine(on, at + way * shape.light.x * SIZE, shape.light.reach * SIZE * 1.3, hue_of(shape.light))
		if shape.has("flame"):
			var root: Vector2 = at + way * shape.flame.x * SIZE
			var long: float = shape.flame.length * SIZE * randf_range(0.85, 1.25)
			var side: Vector2 = way.orthogonal() * shape.flame.width * SIZE
			_shine(on, root - way * 2.0, shape.flame.width * 2.8 * SIZE, Color(2.0, 1.1, 0.45, 0.5))
			for layer in [[1.0, Color(2.6, 0.75, 0.12)], [0.62, Color(5.5, 3.0, 0.9)]]:
				var points := PackedVector2Array()
				var colors := PackedColorArray()
				for step in [0.0, 0.25, 1.0, -0.25, -0.0001]:
					var t: float = absf(step)
					points.append(root - way * long * t * layer[0] + side * signf(step + 0.00001) * (1.0 - t) * (0.5 + 0.6 * sqrt(t)) * layer[0])
					colors.append(Color(layer[1], 1.0 - t))
				on.draw_polygon(points, colors)


func _shine(on: Node2D, at: Vector2, reach: float, color: Color) -> void:
	on.draw_texture_rect(glow, Rect2(at - Vector2.ONE * reach, Vector2.ONE * reach * 2.0), false, color)


func _draw() -> void:
	material.set_shader_parameter("field_scale", field.scale.x)
	for id in field.shots:
		var place := place_of(id, field.shots[id])
		if not place.is_empty():
			_place(place.shape, place.at, place.angle, place.size, 1.0)
	for each in falling_cases():
		_place(shapes["case"], each.at, each.angle, SIZE, each.left)


## Where the shape of a shot is now, how it is turned and its size, or nothing when it is not seen. The field with depth
## asks it too.
func place_of(id, shot: Dictionary) -> Dictionary:
	var shape := shape_of(id, shot)
	if field.bomb_icon != "big" or shape.is_empty():
		return {}
	var kind: String = field.sounds.weapons.get(shot.weapon, {}).get("kind", "")
	# What has spilled or pours out is seen by itself
	if shot.landed and kind in ["napalm", "liquid"]:
		return {}
	var size := SIZE * (0.6 if shot.landed and kind in ["digger", "sandhog"] else 1.0)
	var at := field.shot_at(shot)
	var angle := heading(id)
	if shape.tumbles:
		var past := minf(1.0, field.shots_age / INTERVAL)
		angle = (flights[id].turned + flights[id].turning * past) / (shape.half * size if shot.landed else 45.0)
	if shot.landed and kind == "roller":
		# A ball that is larger than the server knows rolls on the ground, not in it
		at.y -= shape.half * size - 3.0
	return {"shape": shape, "at": at, "angle": angle, "size": size}


## The two halves of the case of each MIRV that has just opened, and how much of them is left to be seen.
func falling_cases() -> Array[Dictionary]:
	var halves: Array[Dictionary] = []
	for each in cases:
		for side in [-1.0, 1.0]:
			var t: float = each.age
			var out: Vector2 = Vector2.from_angle(each.angle).orthogonal() * -side
			var at: Vector2 = each.at + each.speed * t * 0.55 + out * (2.0 + 42.0 * t) + Vector2(0, 130.0 * t * t)
			halves.append({"at": at, "angle": each.angle + (PI if side > 0.0 else 0.0) + side * t * 7.0, "left": minf(1.0, 2.0 - 2.0 * t / CASE_TIME)})
	return halves


func _place(shape: Dictionary, at: Vector2, angle: float, size: float, alpha: float) -> void:
	var places: Array = shape.places
	var place: Array = places[int(Time.get_ticks_msec() / 35.0) % places.size()]
	var one: float = size / shapes.scale
	draw_set_transform(at, angle, Vector2.ONE * one)
	draw_texture_rect_region(picture, Rect2(-shape.point[0], -shape.point[1], place[2], place[3]), Rect2(place[0], place[1], place[2], place[3]), Color(1, 1, 1, alpha))
	draw_set_transform(Vector2.ZERO)
