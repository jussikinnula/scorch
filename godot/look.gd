class_name Look
## How the menus, the bar of a round and the shop look, and the parts they are made of. They are used with the mouse, the
## keyboard and a controller alike: what has the focus is plain to see.

const TEXT := Color("e8e8f4")
const SOFT := Color("b4b4cc")
const BLUE := Color("a2a2ff")
const GOLD := Color("ffd35a")


static func theme() -> Theme:
	var made := Theme.new()
	made.default_font_size = 19
	made.set_stylebox("panel", "PanelContainer", box(Color(0.03, 0.04, 0.09, 0.88), Color(0.64, 0.64, 1.0, 0.45), 26, 12))
	for type in ["Button", "OptionButton"]:
		made.set_stylebox("normal", type, box(Color(0.13, 0.15, 0.26, 0.95), Color(0.4, 0.42, 0.66), 9, 6))
		made.set_stylebox("hover", type, box(Color(0.2, 0.22, 0.38, 0.98), BLUE, 9, 6))
		made.set_stylebox("pressed", type, box(Color(0.28, 0.24, 0.12), GOLD, 9, 6))
		made.set_stylebox("disabled", type, box(Color(0.08, 0.09, 0.15, 0.8), Color(0.2, 0.21, 0.32), 9, 6))
		var focus := box(Color.TRANSPARENT, GOLD, 9, 8)
		focus.set_border_width_all(3)
		focus.set_expand_margin_all(3)
		made.set_stylebox("focus", type, focus)
		made.set_color("font_color", type, TEXT)
		made.set_color("font_focus_color", type, Color.WHITE)
		made.set_color("font_disabled_color", type, Color(0.42, 0.43, 0.55))
	made.set_color("font_color", "Label", TEXT)
	made.set_stylebox("normal", "LineEdit", box(Color(0.02, 0.03, 0.07, 0.95), Color(0.4, 0.42, 0.66), 9, 6))
	made.set_stylebox("focus", "LineEdit", box(Color.TRANSPARENT, GOLD, 9, 6))
	made.set_color("font_color", "LineEdit", TEXT)
	made.set_color("font_placeholder_color", "LineEdit", Color(0.42, 0.43, 0.55))
	return made


## A dark colour that hides as much of what is under it as in the web game. The engine blends in linear light, where the
## little that is let through of something bright is seen much brighter: the 2 % of a white text would be a grey of 15 %.
static func cover(color: Color) -> Color:
	return Color(color, 1.0 - pow(1.0 - color.a, 2.2))


static func box(color: Color, border: Color, margin: float, corner: int) -> StyleBoxFlat:
	var made := StyleBoxFlat.new()
	made.bg_color = cover(color)
	made.border_color = border
	made.set_border_width_all(1)
	made.set_corner_radius_all(corner)
	made.set_content_margin_all(margin)
	return made


static func title_font() -> Font:
	var font := FontFile.new()
	return font if font.load_dynamic_font(Beside.path("fonts/black-ops-one.woff2")) == OK else ThemeDB.fallback_font


static func label(text: String, size := 19, color := TEXT) -> Label:
	var made := Label.new()
	made.text = text
	made.add_theme_font_size_override("font_size", size)
	made.add_theme_color_override("font_color", color)
	return made


static func button(text: String, does: Callable, focus := true) -> Button:
	var made := Button.new()
	made.text = text
	made.focus_mode = Control.FOCUS_ALL if focus else Control.FOCUS_NONE
	if does.is_valid():
		made.pressed.connect(does)
	return made


## A row with a name, and a value between two buttons that change it, as the settings of a game are in the web game.
static func stepper(text: String, value: String, less: Callable, more: Callable, can_less := true, can_more := true) -> HBoxContainer:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	var name_label := label(text)
	name_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(name_label)
	for each in [["−", less, can_less], ["", Callable(), false], ["+", more, can_more]]:
		if each[0] == "":
			var shown := label(value, 19, GOLD)
			shown.custom_minimum_size.x = 190
			shown.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			row.add_child(shown)
			continue
		var step := button(each[0], each[1])
		step.custom_minimum_size.x = 46
		step.name = "%s %s" % ["less" if each[0] == "−" else "more", text]
		step.disabled = not each[2]
		row.add_child(step)
	return row


## Fills the window, and goes on doing so.
static func fill(control: Control) -> void:
	control.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	control.add_child(Fit.new())


## The arrows go along a row, from each button to the one beside it. By itself the engine goes from a narrow button to a
## wide one of the row over it.
static func along(row: Container) -> void:
	var buttons := row.get_children().filter(func(each): return each is Button)
	for i in buttons.size():
		buttons[i].focus_neighbor_left = NodePath("../" + String(buttons[maxi(0, i - 1)].name))
		buttons[i].focus_neighbor_right = NodePath("../" + String(buttons[mini(i + 1, buttons.size() - 1)].name))


## A field to write in, which tells each change.
static func field(text: String, hint: String, most: int, changed: Callable) -> LineEdit:
	var made := LineEdit.new()
	made.text = text
	made.placeholder_text = hint
	made.max_length = most
	made.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	made.text_changed.connect(changed)
	return made


## Which way an event turns the pages: Tab and Shift with Tab, and RB and LB of a controller.
static func page_by(event: InputEvent) -> int:
	if event is InputEventKey and event.pressed and not event.echo and event.keycode in [KEY_TAB, KEY_BACKTAB]:
		return -1 if event.shift_pressed else 1
	if event is InputEventJoypadButton and event.pressed:
		return {JOY_BUTTON_LEFT_SHOULDER: -1, JOY_BUTTON_RIGHT_SHOULDER: 1}.get(event.button_index, 0)
	return 0


## Empties a list that is made again, and gives the focus back to the button of the same name.
static func remake(list: Container, fill: Callable) -> void:
	var viewport := list.get_viewport()
	var focused := viewport.gui_get_focus_owner() if viewport != null else null
	var was := String(focused.name) if focused != null and list.is_ancestor_of(focused) else ""
	for each in list.get_children():
		list.remove_child(each)
		each.queue_free()
	fill.call()
	var next: Control = list.find_child(was, true, false) if was != "" else null
	if next is Button and next.disabled:
		# What has just become impossible: the button beside it
		next = next.get_parent().get_children().filter(func(each): return each is Button and not each.disabled).pop_front()
	focus(next if next != null else list)


## Gives the focus to a button, or to the first one that can be pressed in a list.
static func focus(to: Control) -> void:
	if to is Button:
		to.grab_focus()
		return
	for each in to.find_children("*", "Button", true, false):
		if not each.disabled and each.focus_mode == Control.FOCUS_ALL and each.is_visible_in_tree():
			each.grab_focus()
			return


## Gives the focus to a button of a page that is being made, unless the page has been made again meanwhile.
static func focus_later(to: Control) -> void:
	# By its number: the button itself may be gone by then
	var id := to.get_instance_id()
	(func():
		var still := instance_from_id(id) as Control
		if still != null and still.is_inside_tree():
			still.grab_focus()).call_deferred()


static func dollars(sum: int) -> String:
	return Board._dollars(sum)


## A picture of what is on the screen. The engine draws in linear light, and only the window shows it in the right colors.
static func seen(of: Viewport) -> Image:
	var image := of.get_texture().get_image()
	if of.use_hdr_2d:
		image.linear_to_srgb()
	return image


## Keeps what it is in as large as the window. A text that is wrapped is for a moment as high as if it had one letter on a
## line. When the window changes at the same moment, the engine leaves what is around it that high, with the page far below.
class Fit extends Node:
	func _ready() -> void:
		get_parent().resized.connect(_fit)

	func _fit() -> void:
		var around: Control = get_parent()
		if not around.is_inside_tree() or around.size.is_equal_approx(around.get_parent_area_size()):
			return
		# When the texts have their places
		await get_tree().process_frame
		around.reset_size()
		around.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
