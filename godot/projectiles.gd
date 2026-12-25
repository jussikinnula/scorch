class_name Projectiles
## What each weapon is in flight: a shape by its kind, in the colours of the web game (client/projectileShapes.ts).

const STEEL := Color("aab2b8")
const COAL := Color("34383c")
const DIRT := Color("8d5c3a")
const FUNKY := [Color(0.5, 4.0, 1.0), Color(0.4, 1.7, 4.8), Color(4.6, 0.4, 2.6), Color(4.4, 3.0, 0.3)]
## Of a missile: how long and how wide it is, the colour of its body and of its nose.
const MISSILES := {"baby-missile": [8.0, 1.7, "e6e6e0", "d0281c"], "missile": [11.0, 2.2, "e6e6e0", "d0281c"],
	"baby-nuke": [12.0, 3.2, "6d7448", "f2c21a"], "nuke": [15.0, 4.0, "6d7448", "f2c21a"], "mirv": [15.0, 3.2, "aab2b8", "d0281c"],
	"deaths-head": [16.0, 3.8, "16181a", "e9e0c6"], "riot-bomb": [10.0, 2.8, "a23c3c", "565c62"], "heavy-riot-bomb": [12.0, 3.6, "a23c3c", "565c62"],
	"napalm": [12.0, 3.0, "aab2b8", "e0791c"], "hot-napalm": [12.0, 3.0, "a23c3c", "ff7a1a"], "earth-disrupter": [12.0, 3.0, "565c62", "f2c21a"]}


static func draw(on: Node2D, at: Vector2, way: Vector2, shot: Dictionary, kind: String, icon: String, light: Color, time: float) -> void:
	if icon == "invisible":
		return
	var large := 0.6 if icon == "small" else 1.0
	if shot.part >= 0:
		on.draw_circle(at, 3.4 * large, FUNKY[shot.part % FUNKY.size()], true, -1.0, true)
		return
	if shot.landed and not kind in ["roller", "digger", "sandhog"]:
		on.draw_circle(at, 2.0 * large, Color(3.0, 1.4, 0.5), true, -1.0, true)
		return
	on.draw_set_transform(at, way.angle(), Vector2.ONE * large)
	match kind:
		"tracer":
			on.draw_circle(Vector2.ZERO, 1.7, Color(5.0, 5.0, 5.5), true, -1.0, true)
		"roller":
			var r := 3.4 if shot.weapon == "baby-roller" else 5.6 if shot.weapon == "heavy-roller" else 4.5
			on.draw_set_transform(at, time * 9.0 * signf(way.x), Vector2.ONE * large)
			on.draw_circle(Vector2.ZERO, r, COAL * light, true, -1.0, true)
			on.draw_arc(Vector2.ZERO, r - 1.0, 0.0, TAU * 0.4, 8, STEEL * light, 1.2, true)
			on.draw_circle(Vector2(r * 0.4, 0), 1.0, Color(5.0, 0.8, 0.4), true, -1.0, true)
		"dirt", "liquid":
			on.draw_set_transform(at, time * 3.0, Vector2.ONE * large)
			var lump := PackedVector2Array()
			var r := 3.4 if shot.weapon == "dirt-clod" else 6.4 if shot.weapon == "ton-of-dirt" else 4.8
			for i in 9:
				lump.append(Vector2.from_angle(TAU * i / 9.0) * r * (0.82 + 0.26 * absf(sin(i * 2.4))))
			on.draw_colored_polygon(lump, DIRT * light)
			on.draw_circle(Vector2(-r * 0.25, -r * 0.25), r * 0.45, DIRT.lightened(0.2) * light, true, -1.0, true)
		"digger", "sandhog":
			# A drill that turns
			on.draw_colored_polygon(PackedVector2Array([Vector2(2, 0), Vector2(-5, -3.2), Vector2(-5, 3.2)]), STEEL * light)
			for i in 3:
				var x := -5.0 + fposmod(i * 2.3 + time * 14.0, 7.0)
				var half := (2.0 - x) * 0.45
				on.draw_line(Vector2(x, -half), Vector2(x + 0.8, half), COAL * light, 0.9, true)
			on.draw_rect(Rect2(-10, -3.2, 5, 6.4), (Color("f2c21a") if kind == "digger" else Color("4c9a34")) * light)
		"funky", "leapfrog":
			var body := Color("f08fa8") if kind == "funky" else Color("4c9a34")
			on.draw_circle(Vector2(-4, 0), 4.6, body * light, true, -1.0, true)
			on.draw_circle(Vector2(-3, -1.4), 1.8, body.lightened(0.5) * light, true, -1.0, true)
		_:
			var look: Array = MISSILES.get(shot.weapon, MISSILES.missile)
			_missile(on, look[0], look[1], Color(look[2] as String), Color(look[3] as String), light)
	on.draw_set_transform(Vector2.ZERO)


## A missile with its nose at the point it is at, and the flame behind it.
static func _missile(on: Node2D, long: float, half: float, body: Color, nose: Color, light: Color) -> void:
	var flame := long * randf_range(0.7, 1.15)
	on.draw_polygon(PackedVector2Array([Vector2(-long, -half * 0.7), Vector2(-long - flame, 0), Vector2(-long, half * 0.7)]),
		PackedColorArray([Color(7.0, 3.4, 0.9), Color(4.0, 0.7, 0.1, 0.0), Color(7.0, 3.4, 0.9)]))
	var dark := body.darkened(0.45) * light
	on.draw_colored_polygon(PackedVector2Array([Vector2(-long * 0.72, 0), Vector2(-long - 1.5, -half * 2.1), Vector2(-long, 0), Vector2(-long - 1.5, half * 2.1)]), dark)
	var bright := body.lightened(0.15) * light
	on.draw_polygon(PackedVector2Array([Vector2(-long * 0.3, -half), Vector2(-long * 0.3, half), Vector2(-long, half * 0.8), Vector2(-long, -half * 0.8)]),
		PackedColorArray([bright, dark, dark, bright]))
	var tip := PackedVector2Array()
	for i in 7:
		var t := i / 6.0 * 2.0 - 1.0
		tip.append(Vector2(-long * 0.3 * t * t, half * t))
	on.draw_colored_polygon(tip, nose * light)
