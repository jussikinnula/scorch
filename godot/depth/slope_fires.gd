class_name SlopeFires
extends MultiMeshInstance3D
## What the fires on the slopes in front of the plane of play (growth.gd, streams.gd) give besides their flames: smoke, and
## light on the ground around them. There are too many of them for a lamp each, so how bright it is around them is told to
## dirt.gdshader as a coarse map of the slopes, seen from above. The smoke is that of the flat field (fires.gd), of puffs
## that are kept from no frame to the next, and smoke.gdshader lets it be seen only before the ground of the plane of play.

const PIXEL := 0.01
const MOST := 700
## How large a cell of the map is, in pixels of the field, and how far it goes on beside the field and in front of it.
const CELL := 32.0
const AROUND := 128.0
const FURTHEST := 352.0
## Paler than the smoke before the sky: that is black, and could not be seen before the ground.
const SMOKE := Color(0.72, 0.69, 0.67)

var size := Vector2.ZERO
var wind := 0.0
var across := 0
var along := roundi(FURTHEST / CELL) + 2
## How bright it is in each cell, and whether any of it is told to the shader now.
var cells := PackedFloat32Array()
var shines := false
var map: ImageTexture
var puffs := 0


func _init() -> void:
	multimesh = MultiMesh.new()
	multimesh.transform_format = MultiMesh.TRANSFORM_3D
	multimesh.use_colors = true
	multimesh.use_custom_data = true
	multimesh.mesh = QuadMesh.new()
	multimesh.instance_count = MOST
	multimesh.visible_instance_count = 0
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	# The puffs are moved all the time
	custom_aabb = AABB(Vector3(-20, -20, -5), Vector3(60, 60, 20))
	material_override = ShaderMaterial.new()
	material_override.shader = load("res://depth/smoke.gdshader")
	# Before the flames, which shine through it
	material_override.render_priority = -1


func start(field_size: Vector2, palette: Dictionary, side: float, ground: ShaderMaterial) -> void:
	size = field_size
	multimesh.visible_instance_count = 0
	across = ceili((size.x + 2.0 * AROUND) / CELL) + 1
	cells.resize(across * along)
	cells.fill(0.0)
	shines = false
	map = ImageTexture.create_from_image(_image())
	material_override.set_shader_parameter("sun_color", Color(palette.sun))
	material_override.set_shader_parameter("sky_light", Color(palette.ambient))
	material_override.set_shader_parameter("sun_side", side)
	material_override.set_shader_parameter("size", size)
	ground.set_shader_parameter("glow_map", map)
	ground.set_shader_parameter("glow_from", Vector2(-AROUND, -CELL))
	ground.set_shader_parameter("glow_cell", CELL)
	ground.set_shader_parameter("glow_shown", false)


func _image() -> Image:
	return Image.create_from_data(across, along, false, Image.FORMAT_RF, cells.to_byte_array())


## Before the fires of a frame tell of themselves.
func begin(blows: float) -> void:
	wind = clampf(blows, -200.0, 200.0)
	puffs = 0
	if shines:
		cells.fill(0.0)


## A small flame at a place on the slope (x, z), of which there are hundreds, lights the cell that it is in. The shader goes
## smoothly from cell to cell.
func shine(at: Vector2, strong: float) -> void:
	var cell := _cell_of(at)
	if cell >= 0:
		cells[cell] += strong


## A larger fire lights those around it too.
func shine_wide(at: Vector2, strong: float) -> void:
	var place := (at + Vector2(AROUND, CELL)) / CELL - Vector2(0.5, 0.5)
	for y in range(floori(place.y) - 1, floori(place.y) + 3):
		for x in range(floori(place.x) - 1, floori(place.x) + 3):
			if x >= 0 and x < across and y >= 0 and y < along:
				var near := maxf(0.0, 1.0 - absf(x - place.x) / 2.0) * maxf(0.0, 1.0 - absf(y - place.y) / 2.0)
				cells[y * across + x] += strong * near * near


## How bright it is at a place on the slope.
func bright_at(at: Vector2) -> float:
	var cell := _cell_of(at)
	return cells[cell] if cell >= 0 else 0.0


func _cell_of(at: Vector2) -> int:
	var x := floori((at.x + AROUND) / CELL)
	var y := floori((at.y + CELL) / CELL)
	return y * across + x if x >= 0 and x < across and y >= 0 and y < along else -1


## The smoke of a fire that began so many seconds ago, as in Fires._draw_soot. It rises from a place in pixels of the field.
func smoke(from: Vector3, fire: Dictionary, seconds: float, id: int, count: int) -> void:
	if seconds > fire.smokes + Fires.PUFF_LIFE:
		return
	for i in count:
		var round := seconds / Fires.PUFF_LIFE + float(i) / count
		var u := fposmod(round, 1.0)
		var alpha := Fires.smoke_level(seconds - u * Fires.PUFF_LIFE, fire) * minf(1.0, u * 9.0) * pow(1.0 - u, 1.2)
		if alpha <= 0.025 or puffs >= MOST:
			continue
		var of := floori(round) * count + i
		# All that is its own comes from one number, for there are hundreds of them in a frame
		var own := Land.chance(id + 1, of, 1, 991)
		var large := (3.2 + 10.0 * pow(u, 0.8)) * (0.8 + 0.4 * own)
		var x := Fires.LEANS * wind * pow(u, 1.4) / 100.0 + sin(u * 4.0 + own * 60.0) * 3.0 * u + (fposmod(own * 17.0, 1.0) - 0.5) * 4.0
		var up := Fires.RISES * (0.8 + 0.3 * fposmod(own * 41.0, 1.0)) * pow(u, 0.85)
		multimesh.set_instance_transform(puffs, Transform3D(Basis.from_scale(Vector3(large * 2.0 * PIXEL, large * 2.0 * PIXEL, 1.0)),
			Vector3(from.x + x, size.y - from.y + up, from.z) * PIXEL))
		# In 3D nothing makes a colour into light by itself, as it does in the flat field
		var hue := Color(SMOKE, minf(0.8, alpha * 1.4)) + Color(0.2, -0.1, -0.3, 0.0) * maxf(0.0, 1.0 - u * 7.0)
		multimesh.set_instance_color(puffs, hue.srgb_to_linear())
		multimesh.set_instance_custom_data(puffs, Color(of % 256, u * Fires.PUFF_LIFE, 0, 0))
		puffs += 1


## After them: what they told is shown.
func finish(ground: ShaderMaterial) -> void:
	multimesh.visible_instance_count = puffs
	var shone := shines
	shines = cells.count(0.0) < cells.size()
	if shines:
		map.update(_image())
	if shines != shone:
		ground.set_shader_parameter("glow_shown", shines)
