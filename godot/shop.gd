class_name Shop
extends PanelContainer
## The shop between two rounds, as client/components/Shop.tsx. The rules tell the rows: what is sold, for how much, and
## whether the player can buy or sell it.

signal wanted(message: Dictionary)

var pages: Array = []
var page := 0
var ready_now := false
var top := HBoxContainer.new()
var money := Look.label("", 30, Look.GOLD)
var clock := Look.label("", 24)
var told := Look.label("", 18, Look.SOFT)
var tabs := HBoxContainer.new()
var scroll := ScrollContainer.new()
var list := VBoxContainer.new()
## The rows that are shown, by the id of the item: they stay when only the numbers change, so that a click that began
## before a change is not lost.
var rows := {}
var done: Button
## What is told of an item, in place of the list, and which item it is.
var about := Entry.new("Back to the shop", false)
var told_of: String:
	get:
		return about.id


func _ready() -> void:
	theme = Look.theme()
	custom_minimum_size = Vector2(820, 640)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 10)
	told.size_flags_horizontal = SIZE_EXPAND_FILL
	told.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	top.add_theme_constant_override("separation", 24)
	for each in [money, clock, told]:
		top.add_child(each)
	scroll.size_flags_vertical = SIZE_EXPAND_FILL
	scroll.follow_focus = true
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	list.size_flags_horizontal = SIZE_EXPAND_FILL
	list.add_theme_constant_override("separation", 7)
	var inside := MarginContainer.new()
	for side in ["left", "right", "top", "bottom"]:
		inside.add_theme_constant_override("margin_" + side, 6)
	inside.size_flags_horizontal = SIZE_EXPAND_FILL
	inside.add_child(list)
	scroll.add_child(inside)
	done = Look.button("Ready", func(): wanted.emit({"type": "ready"}))
	done.add_theme_font_size_override("font_size", 24)
	about.left.connect(func(_id): show_list())
	for each in [top, tabs, scroll, done, about]:
		column.add_child(each)
	add_child(column)


func tell(now: Array) -> void:
	var opens := pages.is_empty()
	var before := _ids()
	var headings := pages.size()
	pages = now
	page = mini(page, pages.size() - 1)
	if _ids() == before and pages.size() == headings:
		_fill()
	else:
		_make()
	if opens:
		done.grab_focus()


func _ids() -> Array:
	return pages[page].rows.map(func(item): return item.id) if not pages.is_empty() else []


func forget() -> void:
	if told_of != "":
		show_list()
	pages = []
	rows = {}
	page = 0


## What is told of the player, and how long the shop is still open.
func show_player(me: Dictionary, room: Dictionary, seconds: int) -> void:
	money.text = Look.dollars(int(me.money))
	clock.text = str(seconds) if seconds > 0 else ""
	var left := int(room.settings.rounds - room.round)
	told.text = "%d %s left   Interest earned %s" % [left, "round" if left == 1 else "rounds", Look.dollars(int(me.interest))]
	ready_now = room.shop.ready.has(me.id)
	done.disabled = ready_now
	done.text = "Waiting for the others…" if ready_now else "Ready"


func _make() -> void:
	for each in tabs.get_children():
		tabs.remove_child(each)
		each.queue_free()
	for i in pages.size():
		var tab := Look.button(pages[i].heading, turn_to.bind(i), false)
		if i == page:
			tab.add_theme_stylebox_override("normal", theme.get_stylebox("pressed", "Button"))
			tab.add_theme_color_override("font_color", Look.GOLD)
		tabs.add_child(tab)
	tabs.add_child(Look.label("  Tab, or LB and RB, turn the page", 15, Look.SOFT))
	for each in list.get_children():
		list.remove_child(each)
		each.queue_free()
	rows = {}
	for item in pages[page].rows:
		_add_row(item.id, item.name)
	_fill()


## A row as in the original: how many the player has, the icon, the name, and the price of a bundle.
func _add_row(id: String, text: String) -> void:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 14)
	var parts := {"own": Look.label("", 20), "icon": Arsenal.picture(id), "name": Look.button(text, tell_of.bind(id)), "sells": Look.label("", 16, Look.SOFT),
		"trend": Look.label("", 16), "price": Look.label("", 20)}
	parts.trend.mouse_filter = MOUSE_FILTER_STOP
	parts.trend.custom_minimum_size.x = 16
	parts.own.custom_minimum_size.x = 44
	parts.own.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	# The name tells what the item does
	parts.name.name = "about " + id
	parts.name.tooltip_text = "What it does"
	parts.name.alignment = HORIZONTAL_ALIGNMENT_LEFT
	parts.name.add_theme_font_size_override("font_size", 20)
	parts.name.add_theme_stylebox_override("normal", Look.box(Color.TRANSPARENT, Color.TRANSPARENT, 6, 6))
	parts.name.size_flags_horizontal = SIZE_EXPAND_FILL
	for each in ["Sell", "Buy"]:
		var does: String = each.to_lower()
		parts[does] = Look.button(each, func(): wanted.emit({"type": does, "weapon": id}))
		parts[does].name = "%s %s" % [does, id]
		parts[does].custom_minimum_size.x = 76
	for each in parts.values():
		row.add_child(each)
	list.add_child(row)
	rows[id] = parts


func _fill() -> void:
	for item in pages[page].rows:
		var parts: Dictionary = rows[item.id]
		parts.own.text = str(int(item.owned))
		parts.own.add_theme_color_override("font_color", Look.GOLD if item.owned > 0 else Look.SOFT)
		parts.price.text = "$%d/%d" % [item.price, item.count]
		# With Free Market: where the price is against the list price, and what the shop pays for the item
		var market: Dictionary = item.get("market", {})
		var way := int(market.get("way", 0))
		parts.trend.text = {1: "▲", -1: "▼"}.get(way, "")
		parts.trend.tooltip_text = "List price " + Look.dollars(int(market["list"])) if way != 0 else ""
		parts.trend.add_theme_color_override("font_color", Color("ff9a8a") if way > 0 else Color("8fe08f"))
		parts.sells.text = "sells $%d/%d" % [item.paid, item.sold] if not market.is_empty() and item.owned > 0 else ""
		parts.sell.disabled = not item.sells
		parts.sell.tooltip_text = "%d for %s" % [item.sold, Look.dollars(int(item.paid))] if item.owned > 0 else ""
		parts.buy.disabled = not item.buys


func turn_to(to: int) -> void:
	page = posmod(to, pages.size())
	scroll.scroll_vertical = 0
	_make()
	# Something that can be bought or sold, or else the first name
	for parts in rows.values():
		for each in [parts.sell, parts.buy]:
			if not each.disabled:
				return Look.focus(each)
	Look.focus(list)


## What an item does, in place of the list. The money and the time that is left stay in sight.
func tell_of(id: String) -> void:
	about.ids = _ids()
	_show_list(false)
	about.tell(id)


func show_list() -> void:
	var was := told_of
	about.close()
	_show_list(true)
	if rows.has(was) and is_visible_in_tree():
		Look.focus(rows[was].name)


func _show_list(on: bool) -> void:
	for each in [tabs, scroll, done]:
		each.visible = on


## The keys are of a list that is open over the shop, and not of what is under it.
func listen(on: bool) -> void:
	set_process_input(on)
	about.set_process_input(on)
	if on and is_visible_in_tree() and get_viewport().gui_get_focus_owner() == null:
		(done if told_of == "" else about.back).grab_focus()


func _input(event: InputEvent) -> void:
	if not is_visible_in_tree() or pages.is_empty() or told_of != "":
		return
	var by := Look.page_by(event)
	if by != 0:
		get_viewport().set_input_as_handled()
		turn_to(page + by)
