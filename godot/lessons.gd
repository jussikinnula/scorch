class_name Lessons
## The pages of the tutorial in the menu, and what is told of a mission over the field while it is played. The missions,
## how each stands and the words of that come from the rules (rules/host.ts), which have them from client/tutorial. The
## other words are those of client/views/Tutorial.tsx.

## With what a mission is played here. The web game has it in the buttons of its page.
const KEYS := {
	"first-shot": "← and → turn the turret, ↑ and ↓ set the power, and the space bar fires.",
	"over-the-hill": "Page Up and Page Down change the power in bigger steps. With Shift the arrows go in the smallest.",
	"wind": "The mouse turns the turret too, with a click on the field, and its wheel sets the power.",
	"shop": "In the round Tab changes the weapon, or click its name in the bar.",
	"fuel": "The fuel that is left is told in the bar and beside the field.",
	"shield": "E puts up a shield at once. T opens the inventory.",
	"battle": "F1 opens the menu, where the game can also be left."
}


## The mission with an id, or nothing.
static func mission(missions: Array, id: String) -> Dictionary:
	var at := missions.find_custom(func(each): return each.id == id)
	return missions[at] if at >= 0 else {}


## The mission after another, or nothing after the last one.
static func after(missions: Array, id: String) -> String:
	var at := missions.find_custom(func(each): return each.id == id) + 1
	return missions[at].id if at < missions.size() else ""


static func title(missions: Array, id: String) -> String:
	return "Mission %d: %s" % [missions.find_custom(func(each): return each.id == id) + 1, mission(missions, id).title]


## The missions done on this computer, of those there are.
static func done(missions: Array) -> Array:
	var kept: Array = Settings.kept("tutorial", [])
	return missions.map(func(each): return each.id).filter(func(id): return kept.has(id))


static func mark(id: String) -> void:
	var kept: Array = Settings.kept("tutorial", []).duplicate()
	if not kept.has(id):
		kept.append(id)
		Settings.keep_this("tutorial", kept)


## What the main menu tells of it.
static func about(missions: Array) -> String:
	var count := done(missions).size()
	if count == 0:
		return "Aim, fire and shop, one step at a time."
	return "Go on with the missions: %d of %d done." % [count, missions.size()] if count < missions.size() else "All %d missions done. Play them again." % count


## The list of the missions. show opens the page of one, and again makes the page anew.
static func fill(list: Container, missions: Array, show: Callable, again: Callable, back: Callable) -> void:
	list.add_child(Look.label("Learn to play", 30))
	list.add_child(_words("Each mission teaches one thing, and is done when you have done it on the field.", 18, Look.SOFT))
	var finished := done(missions)
	var table := GridContainer.new()
	table.columns = 3
	table.add_theme_constant_override("h_separation", 18)
	table.add_theme_constant_override("v_separation", 8)
	var next := ""
	for each in missions:
		if next == "" and not finished.has(each.id):
			next = each.id
		var play := Look.button(each.title, show.bind(each.id))
		play.name = "mission " + each.id
		play.custom_minimum_size.x = 200
		table.add_child(play)
		var words := Look.label(each.objective, 18, Look.SOFT)
		words.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		table.add_child(words)
		table.add_child(Look.label("Done" if finished.has(each.id) else "", 18, Look.GOLD))
	list.add_child(table)
	var below := _below(list)
	below.add_child(Look.button("Back", back))
	if not finished.is_empty():
		var over := Look.button("Start over", func(): Settings.keep_this("tutorial", []); again.call())
		over.name = "start over"
		below.add_child(over)
	if next != "":
		_main_button(below, "Start the tutorial" if finished.is_empty() else "Continue: " + mission(missions, next).title, show.bind(next))


## What a mission is about, before it is played.
static func brief(list: Container, missions: Array, id: String, play: Callable, back: Callable) -> void:
	var told := mission(missions, id)
	list.add_child(Look.label(title(missions, id), 30))
	for each in told.brief:
		list.add_child(_words(each, 19, Look.TEXT))
	list.add_child(_words(KEYS.get(id, ""), 19, Look.BLUE))
	list.add_child(_words(told.objective + (" You have %d shots." % told.shots if told.has("shots") else ""), 20, Look.GOLD))
	var below := _below(list)
	below.add_child(Look.button("All missions", back))
	_main_button(below, "Start the mission", play)


static func _words(text: String, size: int, color: Color) -> Label:
	var made := Look.label(text, size, color)
	made.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return made


static func _below(list: Container) -> HBoxContainer:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 14)
	list.add_child(row)
	return row


## The button that goes on has the focus, unless the page was made again under another.
static func _main_button(row: Container, text: String, does: Callable) -> void:
	var made := Look.button(text, does)
	made.name = "go on"
	made.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	made.add_theme_font_size_override("font_size", 24)
	row.add_child(made)
	if row.get_viewport().gui_get_focus_owner() == null:
		Look.focus_later(made)


## Over the field while a mission is played: what is to be done, how much is left to do it with, and what the last miss
## tells. It takes no clicks: the field under it is aimed at.
class Told extends PanelContainer:
	var rows := {}

	func _ready() -> void:
		theme = Look.theme()
		add_theme_stylebox_override("panel", Look.box(Color(0.03, 0.04, 0.09, 0.78), Color(0.64, 0.64, 1.0, 0.3), 12, 8))
		mouse_filter = MOUSE_FILTER_IGNORE
		set_anchors_and_offsets_preset(PRESET_TOP_RIGHT)
		grow_horizontal = GROW_DIRECTION_BEGIN
		offset_right = -14
		offset_top = 74
		var list := VBoxContainer.new()
		list.mouse_filter = MOUSE_FILTER_IGNORE
		list.add_theme_constant_override("separation", 4)
		for each in [["title", 16, Look.BLUE], ["objective", 18, Look.TEXT], ["progress", 18, Look.GOLD], ["feedback", 17, Look.SOFT]]:
			rows[each[0]] = Lessons._words("", each[1], each[2])
			rows[each[0]].custom_minimum_size.x = 330
			list.add_child(rows[each[0]])
		add_child(list)

	func tell(texts: Dictionary) -> void:
		for each in rows:
			var text: String = texts[each] if texts.get(each) != null else ""
			if rows[each].text == text:
				continue
			rows[each].text = text
			rows[each].visible = text != ""
			reset_size.call_deferred()
