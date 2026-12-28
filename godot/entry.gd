class_name Entry
extends VBoxContainer
## All that is told of one weapon or accessory, over the list it was chosen from: the shop, or the page Weapons of the
## menu. Tab, or LB and RB, go on to the next one of the list.

## It was left for the list.
signal left(of: String)

## The items of the list, the one that is told of, and whether its scene plays at once.
var ids := []
var id := ""
var plays := false
var scroll := ScrollContainer.new()
var back: Button


func _init(back_text: String, at_once: bool) -> void:
	plays = at_once
	visible = false
	size_flags_vertical = SIZE_EXPAND_FILL
	add_theme_constant_override("separation", 10)
	scroll.size_flags_vertical = SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	add_child(scroll)
	add_child(Look.label("Tab, or LB and RB, tell of the next one", 15, Look.SOFT))
	back = Look.button(back_text, func(): left.emit(id))
	back.name = back_text.to_lower()
	add_child(back)


func tell(of: String) -> void:
	id = of
	for each in scroll.get_children():
		scroll.remove_child(each)
		each.queue_free()
	var inside := MarginContainer.new()
	inside.add_theme_constant_override("margin_right", 14)
	inside.size_flags_horizontal = SIZE_EXPAND_FILL
	inside.add_child(Arsenal.entry(id, plays))
	scroll.add_child(inside)
	scroll.scroll_vertical = 0
	visible = true
	back.grab_focus()


func close() -> void:
	id = ""
	visible = false
	for each in scroll.get_children():
		scroll.remove_child(each)
		each.queue_free()


func _input(event: InputEvent) -> void:
	if id == "" or not is_visible_in_tree():
		return
	if event.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		left.emit(id)
		return
	# Up and down scroll the text, and left and right go between its scene and the way back
	for way in [["ui_up", -60], ["ui_down", 60]]:
		if event.is_action_pressed(way[0], true):
			get_viewport().set_input_as_handled()
			scroll.scroll_vertical += way[1]
			return
	var switch: Button = scroll.find_child("scene", true, false)
	if switch != null and (event.is_action_pressed("ui_left") or event.is_action_pressed("ui_right")):
		get_viewport().set_input_as_handled()
		(back if switch.has_focus() else switch).grab_focus()
		return
	var by := Look.page_by(event)
	if by != 0 and not ids.is_empty():
		get_viewport().set_input_as_handled()
		tell(ids[posmod(ids.find(id) + by, ids.size())])
