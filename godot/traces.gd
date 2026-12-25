class_name Traces
extends Node2D
## The traces of the shots: of a tracer always, of every shot with Trace Paths, and of the bombs a Funky Bomb throws, for
## as long as they fly. The rules and the looks are those of client/components/Field.tsx.

const PART_COLOR := Color("7979ff")
const PART_WAIT := 0.6
const ALPHA := 0.65

## Whether every shot leaves one (Trace Paths).
var all := false
## By the id of the shot: whose it is, whether it was thrown, and its lines, each a run of points without a gap.
var traces := {}
## Where the last Funky Bomb went off: the bombs it throws come from there.
var thrown_from := Vector2.INF
var waited := 0.0


func clear() -> void:
	traces.clear()
	thrown_from = Vector2.INF
	queue_redraw()


func follow(shots: Array, weapons: Dictionary) -> void:
	for shot in shots:
		var thrown: bool = shot.has("part")
		if shot.has("landed") or not (all or thrown or weapons.get(shot.weapon, {}).get("kind") == "tracer"):
			continue
		var at := Vector2(shot.x, shot.y)
		if not traces.has(shot.id):
			var first := PackedVector2Array([thrown_from] if thrown and thrown_from != Vector2.INF else [])
			traces[shot.id] = {"owner": int(shot.owner), "part": thrown, "lines": [first]}
		var lines: Array = traces[shot.id].lines
		var last: PackedVector2Array = lines.pop_back()
		# What went through a wall to the other side, or was cut by an explosion, goes on after a gap
		if last.size() > 0 and last[-1].distance_to(at) > 400.0:
			lines.append(last)
			last = PackedVector2Array()
		last.append(at)
		lines.append(last)
		if thrown:
			waited = 0.0
	queue_redraw()


## An explosion blows away what it covers. That of a thrown bomb leaves the traces of the others.
func erase(at: Vector2, radius: float, thrown: bool) -> void:
	for id in traces.keys():
		var trace: Dictionary = traces[id]
		if thrown and trace.part:
			continue
		var kept: Array = []
		for line in trace.lines:
			var run := PackedVector2Array()
			for i in line.size():
				var point: Vector2 = line[i]
				var crossed: bool = i > 0 and Geometry2D.get_closest_point_to_segment(at, line[i - 1], point).distance_to(at) < radius
				if crossed or point.distance_to(at) < radius:
					if run.size() > 0:
						kept.append(run)
					run = PackedVector2Array()
				if point.distance_to(at) >= radius:
					run.append(point)
			kept.append(run)
		trace.lines = kept
		if kept.all(func(line): return line.is_empty()):
			traces.erase(id)
	queue_redraw()


func _process(delta: float) -> void:
	waited += delta
	if waited < PART_WAIT or not traces.values().any(func(trace): return trace.part):
		return
	for id in traces.keys():
		if traces[id].part:
			traces.erase(id)
	queue_redraw()


func _draw() -> void:
	var newest := -1.0
	for id in traces:
		if not traces[id].part:
			newest = maxf(newest, id)
	for id in traces:
		var trace: Dictionary = traces[id]
		var color: Color = PART_COLOR if trace.part else Field.COLORS[trace.owner % Field.COLORS.size()]
		if not trace.part and id != newest:
			color.a = ALPHA
		for line in trace.lines:
			if line.size() > 1:
				draw_polyline(line, color, 1.8, true)
