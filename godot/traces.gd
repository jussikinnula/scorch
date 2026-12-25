class_name Traces
extends Node2D
## The traces of the shots: of a tracer always, of every shot with Trace Paths, and of the bombs a Funky Bomb throws, for
## as long as they fly. The rules and the looks are those of client/components/Field.tsx.

## #7979ff, brighter for what the tone of the picture takes from it.
const PART_COLOR := Color(0.62, 0.62, 1.7)
## How long the arcs of the thrown bombs stay when the last explosion of their Funky Bomb is not told.
const PART_WAIT := 3.0
const ALPHA := 0.65

## Whether every shot leaves one (Trace Paths).
var all := false
## By the id of the shot: whose it is, whether it was thrown, and its lines, each a run of points without a gap.
var traces := {}
## Where the last Funky Bomb went off: the bombs it throws come from there.
var thrown_from := Vector2.INF
var waited := 0.0
var field := {}


func start(told: Dictionary) -> void:
	field = told
	traces.clear()
	thrown_from = Vector2.INF
	queue_redraw()


func follow(shots: Array, weapons: Dictionary) -> void:
	for shot in shots:
		var thrown: bool = shot.has("part")
		if shot.has("landed") or not (all or thrown or weapons.get(shot.weapon, {}).get("kind") == "tracer"):
			continue
		var at := Vector2(shot.x, shot.y)
		if thrown:
			_throw(shot.id, int(shot.owner), at)
			continue
		if not traces.has(shot.id):
			traces[shot.id] = {"owner": int(shot.owner), "part": false, "lines": [PackedVector2Array()]}
		var lines: Array = traces[shot.id].lines
		var last: PackedVector2Array = lines.pop_back()
		# What went through a wall to the other side, or was cut by an explosion, goes on after a gap
		if last.size() > 0 and last[-1].distance_to(at) > 400.0:
			lines.append(last)
			last = PackedVector2Array()
		last.append(at)
		lines.append(last)
	queue_redraw()


## A thrown bomb is at a place: its trace is the arc through the few places it was told at (funky.gd).
func _throw(id, owner_id: int, at: Vector2) -> void:
	waited = 0.0
	if not traces.has(id):
		var from := thrown_from if thrown_from != Vector2.INF else at
		traces[id] = {"owner": owner_id, "part": true, "over": false, "told": PackedVector2Array([from]), "lines": []}
	var trace: Dictionary = traces[id]
	var told: PackedVector2Array = trace.told
	if told[-1] != at:
		told.append(at)
	trace.told = told
	var arc := Funky.arc(told, field)
	trace.lines = [arc if arc.size() > 1 else told]


## A thrown bomb went off: its arc ends there. One may go off before it was ever told.
func finish(at: Vector2) -> void:
	for id in traces:
		if traces[id].part and not traces[id].over:
			_throw(id, traces[id].owner, at)
			traces[id].over = true
			queue_redraw()
			return
	var id := "unseen %d" % traces.size()
	_throw(id, 0, at)
	traces[id].over = true
	queue_redraw()


func drop_thrown() -> void:
	for id in traces.keys():
		if traces[id].part:
			traces.erase(id)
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
	if waited > PART_WAIT and traces.values().any(func(trace): return trace.part):
		drop_thrown()


func _draw() -> void:
	var newest := -1.0
	for id in traces:
		if not traces[id].part:
			newest = maxf(newest, float(id))
	for id in traces:
		var trace: Dictionary = traces[id]
		var color: Color = PART_COLOR if trace.part else Field.COLORS[trace.owner % Field.COLORS.size()]
		if not trace.part and float(id) != newest:
			color.a = ALPHA
		for line in trace.lines:
			if line.size() > 1:
				draw_polyline(line, color, 1.8, true)
