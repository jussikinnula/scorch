class_name Marks
extends Node2D
## What is written over the field: the speech bubbles, the edge in the colour of the walls, and where a shot is that is
## outside the field. The rules and the sizes are those of client/components/Field.tsx.

const BUBBLE_TIME := 5.0
const BUBBLE_WIDTH := 200.0
const LINE := 18.0
const PADDING := 8.0
const TAIL := 8.0
const TEXT := 14
const WALLS := {"none": Color("cbcbcb"), "concrete": Color("ffffff"), "padded": Color("5dff5d"), "rubber": Color("ff5dff"),
	"spring": Color("5dffff"), "wraparound": Color("ffff5d")}

var walls := "none"
var bubbles := {}
var field: Field
## The point of the field that a guidance system steers to, or null.
var target = null
var box := StyleBoxFlat.new()


func _ready() -> void:
	# Not so bright that it glows
	box.bg_color = Color(0.92, 0.92, 0.95)
	box.set_corner_radius_all(8)
	box.anti_aliasing_size = 0.6


func say(id: int, text: String) -> void:
	bubbles[id] = {"text": text, "age": 0.0}


func _process(delta: float) -> void:
	for id in bubbles.keys():
		bubbles[id].age += delta
		if bubbles[id].age > BUBBLE_TIME:
			bubbles.erase(id)
	queue_redraw()


func _draw() -> void:
	var edges: Color = WALLS.get(walls, WALLS.none)
	# Where the window shows more than the field, open edges do not stand in the sky as if they were walls
	if walls == "none" and field.seen().get_area() > field.size.x * field.size.y * 1.001:
		edges.a = 0.35
	draw_rect(Rect2(Vector2.ZERO, field.size), edges, false, 2.0 if walls == "none" else 4.0)
	for shot in field.shots.values():
		_draw_outside(field.shot_at(shot))
	for tank in field.tanks:
		if bubbles.has(int(tank.id)):
			_draw_bubble(tank, bubbles[int(tank.id)].text)
	if target != null:
		draw_arc(target, 11.0, 0.0, TAU, 32, Color(1.6, 1.3, 0.5), 2.0, true)
		for way in [Vector2.LEFT, Vector2.RIGHT, Vector2.UP, Vector2.DOWN]:
			draw_line(target + way * 6.0, target + way * 17.0, Color(1.6, 1.3, 0.5), 2.0, true)


## An arrow at the edge, towards a shot that is outside.
func _draw_outside(at: Vector2) -> void:
	if at.x >= 0 and at.x <= field.size.x and at.y >= 0 or field.seen().has_point(at):
		return
	var edge := at.clamp(Vector2(4, 4), field.size - Vector2(4, 4))
	var way := (at - edge).normalized()
	var side := way.orthogonal() * 4.0
	draw_colored_polygon(PackedVector2Array([edge, edge - way * 9.0 + side, edge - way * 9.0 - side]), Color(2.4, 2.0, 1.2))


func _draw_bubble(tank: Dictionary, text: String) -> void:
	var font := ThemeDB.fallback_font
	var words := TextParagraph.new()
	words.width = BUBBLE_WIDTH
	words.break_flags = TextServer.BREAK_MANDATORY | TextServer.BREAK_WORD_BOUND | TextServer.BREAK_ADAPTIVE
	words.add_string(text, font, TEXT)
	var wide := 0.0
	for i in words.get_line_count():
		wide = maxf(wide, words.get_line_size(i).x)
	var bubble := Vector2(wide + 2 * PADDING, words.get_line_count() * LINE + 2 * PADDING)
	var tip := Vector2(tank.x, field.shown_at(tank).y - 56.0)
	var corner := Vector2(clampf(tip.x - bubble.x / 2, 4.0, field.size.x - bubble.x - 4.0), maxf(4.0, tip.y - TAIL - bubble.y))
	draw_style_box(box, Rect2(corner, bubble))
	draw_colored_polygon(PackedVector2Array([Vector2(tip.x - 6, corner.y + bubble.y - 1), tip, Vector2(tip.x + 6, corner.y + bubble.y - 1)]), box.bg_color)
	for i in words.get_line_count():
		words.draw_line(get_canvas_item(), corner + Vector2((bubble.x - words.get_line_size(i).x) / 2, PADDING + LINE * i), i, Color("08080c"))
