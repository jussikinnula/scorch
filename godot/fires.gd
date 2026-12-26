class_name Fires
extends Node2D
## What burns on the field after an explosion: the flames of the wrecks and of the trees, their light and their smoke, as
## in client/components/wrecks.ts. Each frame the wrecks and the trees tell what of theirs burns. It is drawn over the
## flat field and over the field with depth alike, under the names of the players.

## How high the flames are, and in seconds how long they are at their full height, when they are out and until when it
## smokes, and how thick that is.
const WRECK := {"high": 15.0, "full": 4.0, "out": 11.0, "smokes": 22.0, "thick": 0.75}
const TREE := {"high": 11.0, "full": 3.0, "out": 8.0, "smokes": 15.0, "thick": 0.55}
const CAUGHT := {"high": 9.0, "full": 5.0, "out": 6.0, "smokes": 6.0, "thick": 0.5}
const PUFF_LIFE := 4.2
const PUFFS := 13
const RISES := 62.0
const LEANS := 46.0

var field: Node2D
var glow := GradientTexture2D.new()
var flames: Array[Dictionary] = []
var behind: Array[Dictionary] = []
var smokes: Array[Dictionary] = []
var shines: Array[Dictionary] = []
## The smoke is drawn first, then what is behind the wrecks, and the flames over them on top of the tanks.
var soot := Node2D.new()
var back := Node2D.new()
var front := Node2D.new()


func _ready() -> void:
	glow.gradient = Gradient.new()
	glow.gradient.offsets = PackedFloat32Array([0.0, 0.3, 0.65, 1.0])
	glow.gradient.colors = PackedColorArray([Color.WHITE, Color(1, 1, 1, 0.5), Color(1, 1, 1, 0.12), Color(1, 1, 1, 0)])
	glow.fill = GradientTexture2D.FILL_RADIAL
	glow.fill_from = Vector2(0.5, 0.5)
	glow.fill_to = Vector2(1.0, 0.5)
	for each in [[soot, "dust"], [back, "flame"], [front, "flame"]]:
		each[0].material = ShaderMaterial.new()
		each[0].material.shader = load("res://shaders/%s.gdshader" % each[1])
		each[0].material.set_shader_parameter("volume", field.volume)
		add_child(each[0])
	soot.draw.connect(_draw_soot)
	back.draw.connect(func(): _draw_flames(back, behind))
	front.draw.connect(func(): _draw_flames(front, flames))


func start(palette: Dictionary, sun: Vector2) -> void:
	soot.material.set_shader_parameter("sun_color", Color(palette.sun))
	soot.material.set_shader_parameter("sky_light", Color(palette.ambient))
	soot.material.set_shader_parameter("sun_side", 1.0 if sun.x > field.size.x / 2.0 else -1.0)


func clear() -> void:
	for each in [flames, behind, smokes, shines]:
		each.clear()


func redraw() -> void:
	for each in [self, soot, back, front]:
		each.queue_redraw()


## How much of its full height a fire has so many seconds after it began, from 0 to 1.
static func level(seconds: float, fire: Dictionary) -> float:
	if seconds < 0.0:
		return 0.0
	return smoothstep(0.0, 0.5, seconds) * pow(1.0 - clampf((seconds - fire.full) / (fire.out - fire.full), 0.0, 1.0), 0.8)


static func smoke_level(seconds: float, fire: Dictionary) -> float:
	if seconds < 0.2 or seconds >= fire.smokes:
		return 0.0
	return maxf(0.45 * (1.0 - smoothstep(fire.out, fire.smokes, seconds)), level(seconds, fire)) * fire.thick


## Tongues of fire on something so wide: each is where along it it stands, from -0.5 to 0.5, and how large it is.
func burn(tongues: Array, foot: Vector2, wide: float, high: float, id: int, under := false) -> void:
	if high < 1.0:
		return
	for i in tongues.size():
		var own := Land.chance(id, i, tongues.size(), 299)
		var tall: float = high * tongues[i][1] * 1.35
		(behind if under else flames).append({"foot": foot + Vector2(tongues[i][0] * wide * (0.9 + 0.2 * own), 0.0), "tall": tall,
			"half": minf(tall * 0.42, wide * 0.36), "number": (id * 7 + i * 3) % 97, "strong": 1.0})


func smoke(at: Vector2, fire: Dictionary, seconds: float, id: int, share := 1.0) -> void:
	if seconds <= fire.smokes + PUFF_LIFE:
		smokes.append({"at": at, "fire": fire, "seconds": seconds, "id": id, "share": share})


## The light of a fire around it, and on the land.
func shine(at: Vector2, radius: float, strong: float) -> void:
	shines.append({"at": at, "radius": radius, "strong": strong * randf_range(0.85, 1.0)})


func lights() -> Array[Dictionary]:
	var made: Array[Dictionary] = []
	for each in shines:
		made.append({"at": Vector4(each.at.x, each.at.y, each.radius * 6.0, each.strong * 0.28), "color": Field.FIRE_LIGHT})
	return made


func _draw() -> void:
	for each in shines:
		var reach: Vector2 = Vector2.ONE * each.radius * 1.7
		draw_texture_rect(glow, Rect2(each.at - reach, reach * 2.0), false, Color(1.0, 0.36, 0.08, 0.34 * each.strong))


func _draw_flames(on: Node2D, all: Array[Dictionary]) -> void:
	# One that is not seen, so that the first fire does not wait for the shader
	on.draw_rect(Rect2(0, 0, 1, 1), Color(1, 1, 1, 0))
	for each in all:
		var number := Vector2(each.number * 2.0, 0.0)
		var corner := Vector2(each.half, each.tall)
		on.draw_polygon(PackedVector2Array([each.foot - corner, each.foot + Vector2(corner.x, -corner.y), each.foot + Vector2(corner.x, 0), each.foot - Vector2(corner.x, 0)]),
			PackedColorArray([Color(1, 1, 1, each.strong)]), PackedVector2Array([number, number + Vector2(1, 0), number + Vector2.ONE, number + Vector2(0, 1)]))


## Each puff is as thick as the fire was when it left: nothing is kept of them from a frame to the next.
func _draw_soot() -> void:
	var wind: float = clampf(field.weather.wind, -200.0, 200.0)
	for each in smokes:
		var count := maxi(2, roundi(PUFFS * each.share))
		for i in count:
			var round: float = each.seconds / PUFF_LIFE + float(i) / count
			var u := fposmod(round, 1.0)
			var thick := smoke_level(each.seconds - u * PUFF_LIFE, each.fire)
			var alpha := thick * minf(1.0, u * 9.0) * pow(1.0 - u, 1.2)
			if alpha <= 0.025:
				continue
			var of := floori(round) * count + i
			var large := (3.2 + 10.0 * pow(u, 0.8)) * (0.8 + 0.4 * Land.chance(each.id + 1, of, 1, 991))
			var at: Vector2 = each.at + Vector2(LEANS * wind * pow(u, 1.4) / 100.0 + sin(u * 4.0 + Land.chance(each.id + 1, of, 3, 991) * 6.0) * 3.0 * u
				+ (Land.chance(each.id + 1, of, 4, 991) - 0.5) * 4.0, -RISES * (0.8 + 0.3 * Land.chance(each.id + 1, of, 2, 991)) * pow(u, 0.85))
			var number := Vector2((of % 256) * 2, floorf(u * PUFF_LIFE * 10.0) * 2)
			var dark := Color(0.055, 0.048, 0.045, minf(0.92, alpha * 1.25)) + Color(0.3, 0.09, 0.02, 0.0) * maxf(0.0, 1.0 - u * 7.0)
			soot.draw_polygon(PackedVector2Array([at - Vector2.ONE * large, at + Vector2(large, -large), at + Vector2.ONE * large, at + Vector2(-large, large)]),
				PackedColorArray([dark]), PackedVector2Array([number, number + Vector2(1, 0), number + Vector2.ONE, number + Vector2(0, 1)]))
