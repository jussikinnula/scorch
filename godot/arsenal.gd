class_name Arsenal
## The icons of the weapons and the accessories, and what the reference of the web game tells of each: arsenal.json is
## written by a test of it (client/arsenal/godotArsenal.test.ts).

## How many pixels the drawn icon has for each of the file: enough for the largest one on a screen in 4K.
const FINE := 9.0
## The size of an icon in the file.
const CELL := Vector2(17, 15)

static var items: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://arsenal.json"))
static var _icons := {}


static func icon(id: String) -> Texture2D:
	if not _icons.has(id):
		var image := Image.new()
		var made := items.has(id) and image.load_svg_from_string(items[id].icon, FINE) == OK
		if made:
			image.generate_mipmaps()
		_icons[id] = ImageTexture.create_from_image(image) if made else null
	return _icons[id]


## A picture of the icon in a row, as high as a line of its text.
static func picture(id: String, high := 24.0) -> TextureRect:
	var made := TextureRect.new()
	made.texture = icon(id)
	made.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	made.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	made.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	made.custom_minimum_size = Vector2(high * CELL.x / CELL.y, high)
	made.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	return made


## Puts the icon before the text of a button.
static func put(button: Button, id: String) -> void:
	button.icon = icon(id)
	button.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	button.add_theme_constant_override("icon_max_width", 26)
	button.add_theme_constant_override("h_separation", 9)


## All that is told of an item: what it is, a scene of it, its numbers and how to use it.
static func entry(id: String, plays := false) -> VBoxContainer:
	var item: Dictionary = items[id]
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 12)
	var head := HBoxContainer.new()
	head.add_theme_constant_override("separation", 16)
	head.add_child(picture(id, 54))
	var names := VBoxContainer.new()
	names.add_theme_constant_override("separation", 0)
	names.add_child(Look.label(item.name, 28))
	names.add_child(Look.label(item.group, 16, Look.BLUE))
	head.add_child(names)
	column.add_child(head)
	column.add_child(_words(item.summary, 20, Look.GOLD))
	if item.has("scene"):
		column.add_child(Demo.new(id, plays))
	for paragraph in item.use:
		column.add_child(_words(paragraph, 18))
	if item.has("compare"):
		column.add_child(_words("Compared: " + item.compare, 18, Look.SOFT))
	if item.reach > 0:
		var blast := Blast.new()
		blast.reach = item.reach
		column.add_child(blast)
	var facts := GridContainer.new()
	facts.columns = 2
	facts.add_theme_constant_override("h_separation", 22)
	facts.add_theme_constant_override("v_separation", 7)
	for fact in item.facts:
		var label := Look.label(fact.label, 18, Look.SOFT)
		label.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
		facts.add_child(label)
		var told := VBoxContainer.new()
		told.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		told.add_theme_constant_override("separation", -2)
		told.add_child(_words(fact.value, 18))
		if fact.has("note"):
			told.add_child(_words(fact.note, 15, Look.SOFT))
		facts.add_child(told)
	column.add_child(facts)
	return column


static func _words(text: String, size: int, color := Look.TEXT) -> Label:
	var made := Look.label(text, size, color)
	made.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	made.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return made


## How large the explosion is beside a tank, on the same scale for every weapon (client/components/BlastSize.tsx).
class Blast extends Control:
	## That of a Nuke, in pixels of the original, and how many pixels of the field one of them is.
	const LARGEST := 75.0
	const SCALE := 2.0

	var reach := 0.0:
		set(to):
			reach = to
			# As high as it is, and at least as a tank with its gun
			custom_minimum_size.y = maxf(minf(reach, LARGEST) * SCALE, 26) + 10

	func _draw() -> void:
		var foot := Vector2(size.x / 2, size.y - 6)
		var edge := PackedVector2Array()
		for i in 49:
			edge.append(foot + Vector2.from_angle(PI + PI * i / 48.0) * minf(reach, LARGEST) * SCALE)
		draw_colored_polygon(edge, Color(1.0, 0.67, 0.24, 0.35))
		draw_polyline(edge, Color(1.0, 0.78, 0.35, 0.9), 1.5, true)
		draw_rect(Rect2(foot.x - LARGEST * SCALE - 6, foot.y, LARGEST * SCALE * 2 + 12, 6), Color(0.63, 0.47, 0.27, 0.9))
		# A tank as large as on the field
		var half := Field.TANK_WIDTH / 2.0
		var body: Array = Field.TYPES.tank
		var color: Color = Field.COLORS[1]
		var turret := foot + Vector2(0, -body[1])
		draw_line(turret, turret + Vector2.from_angle(-PI / 3) * 16, color, 2.0, true)
		draw_circle(turret, half * body[3], color.lightened(0.15), true, -1.0, true)
		draw_colored_polygon(PackedVector2Array([foot + Vector2(-half, 0), foot + Vector2(-half, -body[0]), foot + Vector2(-half * body[2], -body[1]),
			foot + Vector2(half * body[2], -body[1]), foot + Vector2(half, -body[0]), foot + Vector2(half, 0)]), color)
