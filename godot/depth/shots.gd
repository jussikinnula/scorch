class_name Shots
## The weapons in flight, made of code: each is the shape that it has in the web game (client/projectileShapes.ts), with
## the same measures and colours, made round. They point to the right. What has a nose has it at 0, 0, as its nose is what
## hits, and what is round has its middle there. y is up here, where it is down in the web game.

const STEEL := Color("aab2b8")
const WHITE := Color("e6e6e0")
const IRON := Color("565c62")
const COAL := Color("34383c")
const BLACK := Color("16181a")
const RED := Color("d0281c")
const YELLOW := Color("f2c21a")
const OLIVE := Color("6d7448")
const GREEN := Color("4c9a34")
const PINK := Color("f08fa8")
const BONE := Color("e9e0c6")
const RIOT := Color("a23c3c")
const DIRT := Color("8d5c3a")
const ORANGE := Color("e0791c")
const EMBER := Color("ff7a1a")
## The hues that the bombs of a Funky Bomb burn in (FUNKY_HUES in client/components/fireFilm.ts).
const HUES: Array[Color] = [Color("ffa824"), Color("963cff"), Color("ff2418"), Color("ff46af")]

## Into how many sides what is round is cut, and how long a step along it is at the most.
const SIDES := 32
const STEP := 0.45
## How fast a drill turns, in turns a second: four pictures of 35 ms in the web game.
const DRILL_SPEED := 1.0 / 0.14
## These have an upper side, and are not to fly on their backs to the left.
const UPRIGHT := ["leap-frog", "deaths-head", "baby-sandhog", "sandhog", "heavy-sandhog"]

## The shapes that have been made, by their names in shapes.json: each is made once, when it is first needed.
static var made := {}
static var _material: ShaderMaterial


## A shot for the field, by the name of its shape. What turns by itself, a drill, is a part of its own. The light that a
## shot throws around itself, as shapes.json tells it, is behind it, or it would wash out its colours.
static func make(name: String, light: Variant = null, glow: Texture2D = null) -> Node3D:
	if not made.has(name):
		made[name] = _meshes(name)
	var shot := Node3D.new()
	shot.set_meta("name", name)
	for mesh in made[name]:
		var piece := MeshInstance3D.new()
		piece.mesh = mesh
		piece.material_override = material()
		piece.name = "drill" if shot.get_child_count() > 0 else "body"
		shot.add_child(piece)
	if light != null:
		shot.add_child(_halo(light, glow))
	return shot


static func _halo(light: Dictionary, glow: Texture2D) -> MeshInstance3D:
	var halo := MeshInstance3D.new()
	halo.name = "halo"
	halo.mesh = QuadMesh.new()
	halo.mesh.size = Vector2.ONE * light.reach * 2.6 * Models.PIXEL
	halo.position = Vector3(light.x, 0, -8) * Models.PIXEL
	halo.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var paint := StandardMaterial3D.new()
	paint.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	paint.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	paint.disable_fog = true
	paint.albedo_texture = glow
	paint.albedo_color = Projectiles.hue_of(light)
	halo.material_override = paint
	return halo


## The name of a shape, as in shapes.json: that of a weapon, of a warhead of it, or of a bomb that a Funky Bomb threw.
static func name_of(weapon: String, part := -1, warhead := false) -> String:
	if part >= 0:
		return "part|%d" % (part % HUES.size())
	return weapon + ("|warhead" if warhead else "")


static func material() -> ShaderMaterial:
	if _material == null:
		_material = ShaderMaterial.new()
		_material.shader = load("res://depth/shot.gdshader")
		_material.next_pass = Models.dark_edge()
	return _material


## Turns a shot the way it goes, by the angle and the size of the flat field.
static func turn(shot: Node3D, angle: float, size: float, time: float) -> void:
	var way := Basis(Vector3.BACK, -angle)
	if shot.get_meta("name") in UPRIGHT:
		# It rolls over at the top of its way
		way *= Basis(Vector3.RIGHT, PI * smoothstep(-0.3, 0.3, -cos(angle)))
	if shot.get_meta("name") == "case":
		# So that it is seen to be hollow
		way *= Basis(Vector3.RIGHT, -0.6)
	shot.basis = way.scaled(Vector3.ONE * size)
	if shot.has_node("drill"):
		shot.get_node("drill").rotation.x = fposmod(time * DRILL_SPEED, 1.0) * TAU


static func _meshes(name: String) -> Array:
	var on := Form.new()
	var drill: Form = null
	match name:
		"baby-missile":
			_missile(on, 10.5, 1.55, WHITE, RED, RED, COAL)
		"missile":
			_missile(on, 16.0, 2.3, STEEL, RED, IRON, YELLOW)
		"baby-nuke":
			_nuke(on, 13.0, 3.7)
		"nuke":
			_nuke(on, 20.0, 5.8)
		"mirv":
			_carrier(on, 17.5, 3.6, OLIVE)
		"mirv|warhead":
			_warhead(on, 7.5, 1.75, Color("949da4"), RED)
		"deaths-head":
			_skull(on, 19.0, 4.2)
		"deaths-head|warhead":
			_warhead(on, 8.0, 2.0, Color("777d84"), BONE)
		"leap-frog":
			_frog(on, 14.0, 2.9)
		"funky-bomb":
			on.ball(5.0, _mirror)
		"part|0", "part|1", "part|2", "part|3":
			var hue := HUES[int(name.get_slice("|", 1))]
			on.ball(3.4, func(p: Vector3) -> Array:
				return [hue.lerp(Color.WHITE, 0.65) if absf(p.y) < 0.22 else hue if p.x * p.y < 0.0 else _dim(hue, 0.85), 1.2, 0.4])
		"napalm":
			_napalm(on, 15.0, 2.5, 0.75)
		"hot-napalm":
			_napalm(on, 17.0, 2.9, 1.25)
		"dirt-clod":
			_dirt(on, 11.0, 2.1, false)
		"dirt-ball":
			_dirt(on, 14.5, 2.9, false)
		"ton-of-dirt":
			_dirt(on, 18.0, 4.2, false)
		"liquid-dirt":
			_dirt(on, 14.0, 2.9, true)
		"riot-bomb":
			_grenade(on, 11.5, 2.9)
		"heavy-riot-bomb":
			_grenade(on, 14.5, 4.0)
		"baby-roller":
			on.ball(3.3, _spiral, 64)
		"roller":
			on.ball(4.5, _spiral, 64)
		"heavy-roller":
			on.ball(6.2, _spiral, 64)
		"baby-digger", "digger", "heavy-digger":
			var size := _size_of(name)
			drill = Form.new()
			_digger(on, drill, 15.0 * size, 2.6 * size)
		"baby-sandhog", "sandhog", "heavy-sandhog":
			var size := _size_of(name)
			drill = Form.new()
			_sandhog(on, drill, 14.5 * size, 3.0 * size)
		"earth-disrupter":
			_disrupter(on)
		"case":
			_case(on)
		_:
			# A tracer is a point of light, and the rest do not fly
			on.ball(2.0, func(_p: Vector3) -> Array: return [WHITE, 0.5, 1.0], 12)
	return [on.mesh()] if drill == null else [on.mesh(), drill.mesh()]


static func _size_of(name: String) -> float:
	return 0.78 if name.begins_with("baby") else 1.28 if name.begins_with("heavy") else 1.0


static func _dim(color: Color, by: float) -> Color:
	return Color(minf(1.0, color.r * by), minf(1.0, color.g * by), minf(1.0, color.b * by))


## The nose of a missile: rounded from its tip to its full radius.
static func _ogive(long: float, r: float, blunt := 0.5) -> Array:
	return range(9).map(func(i): return [long * i / 8.0, r * pow(1.0 - pow(1.0 - i / 8.0, 2.0), blunt)])


## Four fins around a tail, swept back.
static func _fins(on: Form, from: float, to: float, r: float, out: float, color: Color, swept := 1.2) -> void:
	var outline := PackedVector2Array([Vector2(-from, r * 0.7), Vector2(-to, r * 0.7), Vector2(-to - swept, out), Vector2(-from - (to - from) * 0.55, out)])
	for i in 4:
		on.plate(outline, 0.6, color, 0.35, Basis(Vector3.RIGHT, i * PI / 2.0))


static func _missile(on: Form, long: float, r: float, color: Color, nose: Color, fins: Color, band: Color) -> void:
	_fins(on, long * 0.7, long, r, r * 2.1, fins, long * 0.06)
	on.body(_ogive(long * 0.3, r) + [[long * 0.86, r], [long, r * 0.72]], func(back: float, _p: Vector3) -> Array:
		return [nose if back < long * 0.285 else band if absf(back - long * 0.62) < long * 0.035 else IRON if back > long * 0.93 else color, 0.7, 0.0])


## A fat bomb with a box around its tail, and the sign of radiation on both of its sides.
static func _nuke(on: Form, long: float, r: float) -> void:
	var collar := long * 0.36
	var box := r * 1.02
	var sign_r := r * 0.62
	on.body(_ogive(collar, r) + [[long * 0.56, r * 0.98], [long * 0.72, r * 0.72], [long * 0.86, r * 0.36]], func(back: float, p: Vector3) -> Array:
		var at := Vector2(long * 0.56 - back, p.y) / sign_r
		if at.length() < 1.0:
			var angle := fposmod(rad_to_deg(at.angle()) + 30.0, 120.0) - 60.0
			var d := at.length()
			return [BLACK if d < 0.18 or d > 0.3 and d < 0.86 and absf(angle) < 30.0 else YELLOW, 0.4, 0.12]
		return [RED, 0.9, 0.0] if back < collar * 0.86 else [STEEL, 1.0, 0.0] if back < collar * 1.06 else [COAL, 0.7, 0.0], 64, 0.25)
	var fin := PackedVector2Array([Vector2(-long * 0.7, r * 0.3), Vector2(-long, r * 0.1), Vector2(-long, box), Vector2(-long * 0.86, box)])
	for i in 4:
		var way := Basis(Vector3.RIGHT, i * PI / 2.0)
		on.plate(fin, 0.6, COAL, 0.35, way)
		# A side of the box, with an edge of steel
		for each in [[-long * 0.86, -long * 0.97, IRON], [-long * 0.97, -long - 0.2, STEEL], [-long * 0.84, -long * 0.86, STEEL]]:
			on.block(Vector3((each[0] + each[1]) / 2.0, box * 0.94, 0), Vector3(absf(each[0] - each[1]), box * 0.12, box * 2.0), each[2], 0.6, way)


static func _frog(on: Form, long: float, r: float) -> void:
	var belly := Color("cfe08a")
	_fins(on, long * 0.7, long, r, r * 1.9, _dim(GREEN, 0.75), 0.9)
	on.body(_ogive(long * 0.42, r, 0.45) + [[long * 0.75, r * 0.95], [long, r * 0.6]], func(back: float, p: Vector3) -> Array:
		# The mouth goes around the nose
		if back > long * 0.04 and back < long * 0.36 and p.y < -r * 0.2 and p.y > -r * 0.42:
			return [Color("2c5c1c"), 0.35, 0.0]
		return [belly if p.y < -r * 0.35 else _dim(GREEN, 0.65) if _noise(back * 0.9, p.y * 0.9 + p.z * 0.7 + 14.0) > 0.68 else GREEN, 0.8, 0.0])
	for side in [-1.0, 1.0]:
		_eye(on, Vector3(-long * 0.27, r * 0.82, side * r * 0.5), r * 0.52, Color("fff7b0"), side)


## An eye with a pupil that looks the way it flies, and out to its side.
static func _eye(on: Form, at: Vector3, r: float, white: Color, side: float) -> void:
	var looks := Vector3(0.45, 0.0, side * 0.9).normalized()
	on.ball(r, func(p: Vector3) -> Array:
		return [BLACK, 1.0, 0.0] if p.dot(looks) > 0.8 else [white, 0.6, 0.25], 20, at)


static func _mirror(p: Vector3) -> Array:
	var row := floori(asin(clampf(p.y, -1.0, 1.0)) / PI * 7.0 + 20.0)
	var column := floori(atan2(p.x, p.z) / PI * 7.0 + 20.0)
	var color := HUES[(row * 2 + column + floori(_chance(row, column) * 2.0)) % HUES.size()]
	var glint := _chance(column, row + 7) > 0.8
	return [color.lerp(Color.WHITE, 0.7) if glint else color, 1.2, 0.5 if glint else 0.22]


## The spiral of the icon of the shop, on both sides of the ball: it is seen to roll.
static func _spiral(p: Vector3) -> Array:
	var d := Vector2(p.x, p.y).length()
	if d > 0.93:
		return [IRON, 0.6, 0.0]
	return [BLACK, 0.3, 0.0] if fposmod(atan2(-p.y, p.x) / TAU + 1.0 - d * 2.1, 1.0) < 0.4 else [STEEL, 1.0, 0.0]


## A canister of napalm: the fire in it glows through it, from dark metal through red to yellow.
static func _napalm(on: Form, long: float, r: float, heat: float) -> void:
	_fins(on, long * 0.74, long, r, r * 1.8, IRON, 0.8)
	on.body(_ogive(long * 0.3, r) + [[long * 0.84, r], [long, r * 0.65]], func(back: float, p: Vector3) -> Array:
		if [0.3, 0.56, 0.82].any(func(at): return absf(back / long - at) < 0.035):
			return [COAL, 0.8, 0.0]
		# Hottest at its sides, which face the viewer
		var around := absf(atan2(p.y, absf(p.z)))
		var t := clampf((1.0 - around / 2.2 + (_noise(back * 0.8 + 3.0, p.y * 0.9 + 8.0) - 0.5) * 0.5) * heat, 0.0, 1.0)
		var color := Color("5a1a10").lerp(Color("e0301a"), t / 0.35) if t < 0.35 else Color("e0301a").lerp(EMBER, (t - 0.35) / 0.35) if t < 0.7 else EMBER.lerp(Color("fff0a0"), (t - 0.7) / 0.3)
		return [color, 0.3, 0.35 + 0.65 * t])


static func _grenade(on: Form, long: float, r: float) -> void:
	_fins(on, long * 0.76, long, r * 0.75, r * 1.05, IRON, 0.2)
	on.body(_ogive(long * 0.28, r, 0.38) + [[long * 0.64, r], [long * 0.72, r * 0.62], [long, r * 0.5]], func(back: float, _p: Vector3) -> Array:
		var at := back / long
		return [IRON if at > 0.68 else YELLOW if absf(at - 0.36) < 0.045 or absf(at - 0.58) < 0.03 else RIOT, 0.45, 0.0])


## A cone with a thread that runs around it.
static func _drill(on: Form, long: float, r: float) -> void:
	on.body([[0.0, 0.05], [long, r]], func(back: float, p: Vector3) -> Array:
		return [_dim(IRON, 0.55), 0.2, 0.0] if fposmod(back / 1.7 + atan2(p.y, p.z) / TAU, 1.0) < 0.42 else [STEEL, 1.1, 0.0], SIDES, 0.25)


static func _digger(on: Form, drill: Form, long: float, r: float) -> void:
	var nose := long * 0.42
	_fins(on, long * 0.78, long, r, r * 1.5, _dim(ORANGE, 0.6), 0.4)
	on.body([[nose, r * 1.05], [nose + 1.0, r * 1.05], [nose + 1.01, r * 0.9], [long * 0.9, r * 0.9], [long, r * 0.6]], func(back: float, p: Vector3) -> Array:
		if back < nose + 1.0 or back > long * 0.92:
			return [IRON, 0.5, 0.0]
		# Black and yellow across, as on a machine that digs
		var stripe := fposmod((back - p.y) / r, 1.15) / 1.15
		return [BLACK if back > nose + 1.4 and back < long * 0.7 and stripe < 0.42 else YELLOW, 0.5, 0.0], SIDES, 0.25)
	_drill(drill, nose, r)


static func _sandhog(on: Form, drill: Form, long: float, r: float) -> void:
	var nose := long * 0.36
	_fins(on, long * 0.78, long, r, r * 1.4, _dim(PINK, 0.6), 0.3)
	on.body([[nose, r * 0.72], [nose + long * 0.1, r * 0.78], [nose + long * 0.18, r], [long * 0.8, r], [long, r * 0.5]], func(back: float, _p: Vector3) -> Array:
		return [_dim(PINK, 0.75) if back < nose + long * 0.07 else PINK, 0.45, 0.0])
	_drill(drill, nose, r * 0.7)
	var ear := PackedVector2Array([Vector2(-nose - long * 0.2, r * 0.6), Vector2(-nose - long * 0.46, r * 0.6), Vector2(-nose - long * 0.34, r * 1.75)])
	for side in [-1.0, 1.0]:
		on.plate(ear, 0.7, _dim(PINK, 0.8), 0.35, Basis(Vector3.RIGHT, side * 0.45))
		_eye(on, Vector3(-nose - long * 0.17, r * 0.36, side * r * 0.76), r * 0.28, Color("fffffa"), side)


## A brown missile that carries dirt: rough, or wet when the dirt is liquid.
static func _dirt(on: Form, long: float, r: float, wet: bool) -> void:
	_fins(on, long * 0.72, long, r, r * 1.7, _dim(DIRT, 0.6), 0.7)
	on.body(_ogive(long * 0.34, r, 0.4) + [[long * 0.86, r], [long, r * 0.7]], func(back: float, p: Vector3) -> Array:
		if absf(back / long - 0.46) < 0.04:
			return [Color("d8c39a"), 0.3, 0.0]
		var shade := 0.75 + 0.5 * _noise(back * 1.1 + 5.0, p.y * 1.1 + p.z * 0.8 + 19.0)
		return [_dim(DIRT, shade * (0.85 if back < long * 0.42 else 1.0)), 0.9 if wet else 0.15, 0.0])


static func _warhead(on: Form, long: float, r: float, color: Color, tip: Color) -> void:
	_fins(on, long * 0.72, long, r * 0.9, r * 1.35, _dim(color, 0.7), 0.1)
	on.body([[0.0, 0.15], [long * 0.25, r * 0.5], [long * 0.8, r], [long, r * 0.9]], func(back: float, _p: Vector3) -> Array:
		return [tip if back < long * 0.4 else color, 0.8, 0.0])


## A MIRV: its nose is of petals, which open, and the seams between them are seen.
static func _carrier(on: Form, long: float, r: float, color: Color) -> void:
	var nose := long * 0.4
	_fins(on, long * 0.74, long, r * 0.8, r * 1.6, _dim(color, 0.65), 0.6)
	on.body(_ogive(nose, r) + [[long * 0.66, r], [long * 0.72, r * 0.78], [long * 0.94, r * 0.78], [long, r * 0.6]], func(back: float, p: Vector3) -> Array:
		var seam := absf(fposmod(atan2(p.y, p.z) / (PI / 6.0) + 0.5, 1.0) - 0.5)
		if back < long * 0.6 and back > 1.0 and seam < 0.2:
			return [_dim(color, 0.35), 0.6, 0.0]
		return [RED if back < nose * 0.35 else YELLOW if absf(back - long * 0.64) < long * 0.03 else color, 0.6, 0.0], 48)


## Death's Head: a skull at its nose, looking where it flies.
static func _skull(on: Form, long: float, r: float) -> void:
	_fins(on, long * 0.74, long, r * 0.7, r * 1.5, RED, 0.6)
	on.body([[r, r * 0.5], [r * 1.6, r * 0.8], [long * 0.9, r * 0.66], [long, r * 0.5]], func(back: float, _p: Vector3) -> Array:
		return [RED if absf(back - long * 0.66) < 0.7 else COAL, 0.7, 0.0])
	on.ball(r * 1.05, func(p: Vector3) -> Array:
		# Seen from its side: the hole of an eye on each, and that of the nose in front
		var side := Vector2(p.x, p.y)
		if side.distance_to(Vector2(0.28, 0.1)) < 0.29 or side.distance_to(Vector2(0.85, -0.22)) < 0.15:
			return [BLACK, 0.4, 0.0]
		return [BONE, 0.4, 0.12], 40, Vector3(-r * 1.05, r * 0.1, 0))
	# The jaw, with the teeth as dark gaps
	var top := -r * 0.62
	on.block(Vector3(-r * 0.82, top - r * 0.27, 0), Vector3(r * 0.97, r * 0.54, r * 0.95), _dim(BONE, 0.92), 0.3, Basis(), 0.1)
	for i in 5:
		on.block(Vector3(-r * (1.2 - i * 0.2), top - r * 0.2, 0), Vector3(r * 0.06, r * 0.24, r * 0.98), BLACK, 0.3)


static func _disrupter(on: Form) -> void:
	_fins(on, 10.0, 13.0, 2.4, 4.0, IRON, 0.4)
	on.body(_ogive(2.5, 3.2, 0.35) + [[6.0, 3.2], [6.2, 2.3], [7.4, 2.3], [7.6, 3.2], [9.4, 3.2], [9.6, 2.3], [13.0, 2.1]], func(back: float, p: Vector3) -> Array:
		return [(YELLOW if fposmod((back - p.y) / 1.5, 2.0) < 1.0 else BLACK) if back < 6.0 else Color("5c7f94"), 0.7, 0.0], SIDES, 0.25)


## Half of the case of a MIRV, which falls away when it opens: a shell, dark inside.
static func _case(on: Form) -> void:
	var profile := range(13).map(func(i): return [i / 12.0 * 9.2 - 4.6, 2.4 * sqrt(maxf(0.0, 1.0 - pow(i / 6.0 - 1.0, 2.0)))])
	on.body(profile, func(_back: float, _p: Vector3) -> Array: return [OLIVE, 0.5, 0.0], 16, 1.0, true)


## A number from 0 to 1 that only depends on two whole numbers.
static func _chance(a: int, b: int) -> float:
	return fposmod(sin(a * 127.1 + b * 311.7) * 43758.5453, 1.0)


## Smooth noise from 0 to 1.
static func _noise(x: float, y: float) -> float:
	var ix := floori(x)
	var iy := floori(y)
	var sx := smoothstep(0.0, 1.0, x - ix)
	var sy := smoothstep(0.0, 1.0, y - iy)
	return lerpf(lerpf(_chance(ix, iy), _chance(ix + 1, iy), sx), lerpf(_chance(ix, iy + 1), _chance(ix + 1, iy + 1), sx), sy)


## What a shape is made of, collected into one mesh. A paint tells for a point its colour, its gleam and how much it
## shines by itself.
class Form:
	var points := PackedVector3Array()
	var normals := PackedVector3Array()
	var colors := PackedColorArray()
	var shines := PackedVector2Array()
	var corners := PackedInt32Array()

	func mesh() -> ArrayMesh:
		var arrays := []
		arrays.resize(Mesh.ARRAY_MAX)
		arrays[Mesh.ARRAY_VERTEX] = points
		arrays[Mesh.ARRAY_NORMAL] = normals
		arrays[Mesh.ARRAY_COLOR] = colors
		arrays[Mesh.ARRAY_TEX_UV] = shines
		arrays[Mesh.ARRAY_INDEX] = corners
		var all := ArrayMesh.new()
		all.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
		return all

	## Four corners in one colour, seen from the side that they face, whichever way they go around.
	func _four(places: Array, ways: Array, paint: Array) -> void:
		var from := points.size()
		for i in 4:
			points.append(places[i] * Models.PIXEL)
			normals.append(ways[i])
			colors.append(paint[0])
			shines.append(Vector2(paint[1], paint[2]))
		var over: Vector3 = (places[2] - places[0]).cross(places[3] - places[1])
		if over.dot(ways[0] + ways[2]) < 0.0:
			corners.append_array([from, from + 1, from + 2, from, from + 2, from + 3])
		else:
			corners.append_array([from, from + 2, from + 1, from, from + 3, from + 2])

	## A round body, turned around its length: pairs of how far behind the nose, and the radius there. Half of one is the
	## upper half, and is seen from inside too.
	func body(profile: Array, paint: Callable, sides := SIDES, step := STEP, half := false) -> void:
		var ways: Array[Vector3] = []
		for k in sides + 1:
			var angle := (PI if half else TAU) * k / sides
			ways.append(Vector3(0, sin(angle), cos(angle)))
		for i in profile.size() - 1:
			var b0: float = profile[i][0]
			var b1: float = profile[i + 1][0]
			var r0: float = profile[i][1]
			var r1: float = profile[i + 1][1]
			var lean := Vector2(r1 - r0, b1 - b0).normalized()
			var parts := maxi(1, ceili((b1 - b0) / step))
			for j in parts:
				var t0 := float(j) / parts
				var t1 := float(j + 1) / parts
				var x0 := lerpf(b0, b1, t0)
				var x1 := lerpf(b0, b1, t1)
				var y0 := lerpf(r0, r1, t0)
				var y1 := lerpf(r0, r1, t1)
				for k in sides:
					var a := ways[k]
					var b := ways[k + 1]
					var color: Array = paint.call((x0 + x1) / 2.0, (a + b) / 2.0 * (y0 + y1) / 2.0)
					var na := Vector3(lean.x, a.y * lean.y, a.z * lean.y)
					var nb := Vector3(lean.x, b.y * lean.y, b.z * lean.y)
					var front_a := Vector3(-x0, a.y * y0, a.z * y0)
					var front_b := Vector3(-x0, b.y * y0, b.z * y0)
					var back_a := Vector3(-x1, a.y * y1, a.z * y1)
					var back_b := Vector3(-x1, b.y * y1, b.z * y1)
					_four([front_a, front_b, back_b, back_a], [na, nb, nb, na], color)
					if half:
						_four([back_a, back_b, front_b, front_a], [-na, -nb, -nb, -na], [BLACK, 0.2, 0.0])
		if half:
			return
		# Its two ends are flat
		for each in [[profile[0], 1.0], [profile[-1], -1.0]]:
			var r: float = each[0][1]
			if r < 0.1:
				continue
			var way := Vector3(each[1], 0, 0)
			var middle := Vector3(-each[0][0], 0, 0)
			var color: Array = paint.call(each[0][0] + 0.01 * each[1], Vector3(0, r, 0))
			for k in sides:
				var a := middle + ways[k] * r
				var b := middle + ways[k + 1] * r
				if each[1] > 0.0:
					_four([middle, b, a, middle], [way, way, way, way], color)
				else:
					_four([middle, a, b, middle], [way, way, way, way], color)

	## A ball. Its paint is told where on a ball of the radius 1 a point is. Its poles are to the viewer and away.
	func ball(r: float, paint: Callable, sides := SIDES, at := Vector3.ZERO) -> void:
		var rows := sides / 2
		for i in rows:
			for k in sides:
				var ways := []
				for each in [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]]:
					var down: float = PI * each[0] / rows
					var around: float = TAU * each[1] / sides
					ways.append(Vector3(cos(around) * sin(down), sin(around) * sin(down), cos(down)))
				var middle: Vector3 = (ways[0] + ways[1] + ways[2] + ways[3]).normalized()
				_four(ways.map(func(way): return at + way * r), ways, paint.call(middle))

	## A flat plate with corners (x along, y out), as a fin.
	func plate(outline: PackedVector2Array, thick: float, color: Color, gloss: float, way := Basis()) -> void:
		var middle := Vector2.ZERO
		for each in outline:
			middle += each / outline.size()
		var paint := [color, gloss, 0.0]
		var out := way * Vector3(0, 0, thick / 2.0)
		var count := outline.size()
		for i in count:
			var a := outline[i]
			var b := outline[(i + 1) % count]
			# Whichever way the outline goes around
			if (a - middle).cross(b - middle) > 0.0:
				var kept := a
				a = b
				b = kept
			var pa := way * Vector3(a.x, a.y, 0)
			var pb := way * Vector3(b.x, b.y, 0)
			var pm := way * Vector3(middle.x, middle.y, 0)
			var front := out.normalized()
			var side := way * Vector3(-(b - a).y, (b - a).x, 0).normalized()
			_four([pm + out, pa + out, pb + out, pm + out], [front, front, front, front], paint)
			_four([pm - out, pb - out, pa - out, pm - out], [-front, -front, -front, -front], paint)
			_four([pa + out, pa - out, pb - out, pb + out], [side, side, side, side], paint)

	func block(at: Vector3, size: Vector3, color: Color, gloss: float, way := Basis(), glow := 0.0) -> void:
		for out: Vector3 in [Vector3.RIGHT, Vector3.LEFT, Vector3.UP, Vector3.DOWN, Vector3.BACK, Vector3.FORWARD]:
			var a := Vector3(out.y, out.z, out.x)
			var b := out.cross(a)
			var face := way * out
			_four([out - a - b, out - a + b, out + a + b, out + a - b].map(func(each): return way * (at + each * size / 2.0)), [face, face, face, face], [color, gloss, glow])
